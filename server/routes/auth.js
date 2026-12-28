import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { DEFAULT_ACCOUNTS, ensureAdminAccounts, ensureDefaultAccounts, isDemoSeedEnabled } from "../seed/seed.js";
import { devOtpAllowed, emailProviderStatus, normalizeEmail, normalizeOtpPhone, sendOtpEmail, sendOtpSms, smsProviderStatus } from "../utils/otpDelivery.js";

const router = Router();

const PORTALS = ["admin", "manager", "employee"];
const PORTAL_LABEL = { admin: "Admin", manager: "Manager", employee: "Employee" };

const EMAIL_ALIASES = {
  "rohan.mehta@kpindustries.com": "employee@kpindustries.com",
};

// Helpers and welders onboarded with only name + phone may sign in with
// their phone number alone (no password set during quick onboarding).
const FIELD_WORKER = /helper|welder/i;

function phoneCandidates(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return [];
  const set = new Set([digits, String(raw).trim()]);
  const national = digits.replace(/^91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");
  if (national !== digits) set.add(national);
  if (digits.length === 10) set.add(`91${digits}`);
  if (national.length === 10) set.add(`91${national}`);
  // Placeholder phones (all zeros, too short) must never match real accounts.
  return [...set].filter((value) => value && !/^0+$/.test(value) && value.replace(/\D/g, "").length >= 10);
}

// Public self-registration is intentionally disabled. Admins create all accounts.
router.post("/signup", (_req, res) => {
  res.status(403).json({
    message: "Self-registration is disabled. Contact your administrator for an account.",
    code: "SIGNUP_DISABLED",
  });
});

async function changePassword(req, res, next) {
  try {
    const currentPassword = String(req.body.currentPassword || "");
    const newPassword = String(req.body.newPassword || "");
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Current and new passwords are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: "New password must be at least 6 characters" });
    }
    const user = await User.findById(req.user.id);
    if (!user) return res.status(401).json({ message: "Account no longer exists" });
    if (!(await bcrypt.compare(currentPassword, user.password))) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }
    if (await bcrypt.compare(newPassword, user.password)) {
      return res.status(400).json({ message: "New password must be different from the current password" });
    }
    user.password = await bcrypt.hash(newPassword, 10);
    user.mustChangePassword = false;
    await user.save();
    res.json({ message: "Password updated successfully", user });
  } catch (error) {
    next(error);
  }
}

router.post("/change-password", requireAuth, changePassword);
router.patch("/change-password", requireAuth, changePassword);

router.post("/login", async (req, res, next) => {
  try {
    const identifier = String(req.body.email || "")
      .toLowerCase()
      .trim();
    const password = String(req.body.password || "");
    const requestedPortal = PORTALS.includes(req.body.portal) ? req.body.portal : null;
    const isPhone = !identifier.includes("@");
    const email = isPhone ? identifier : EMAIL_ALIASES[identifier] || identifier;

    if (!identifier) {
      return res
        .status(400)
        .json({ message: "Email or phone number is required" });
    }

    let user = null;
    if (isPhone) {
      const candidates = phoneCandidates(identifier);
      user = await User.findOne({
        $or: [
          { phone: { $in: candidates } },
          { altPhone: { $in: candidates } },
        ],
      });
    } else {
      user = await User.findOne({ email });
      if (
        !user &&
        DEFAULT_ACCOUNTS.some((account) => account.email === email)
      ) {
        // Demo portals are only resurrected when demo seeding is enabled;
        // otherwise only the admin account is guaranteed to exist.
        if (isDemoSeedEnabled()) await ensureDefaultAccounts();
        else await ensureAdminAccounts();
        user = await User.findOne({ email });
      }
    }
    if (!user)
      return res.status(401).json({ message: "Invalid email, phone number or password" });

    // Passwordless sign-in is allowed only for Helper/Welder accounts that
    // were quick-onboarded with a phone number and no password.
    const passwordless =
      !user.password && isPhone && FIELD_WORKER.test(String(user.designation || ""));
    const matches = user.password
      ? await bcrypt.compare(password, user.password)
      : passwordless;
    if (!matches)
      return res.status(401).json({ message: "Invalid email, phone number or password" });
    if (requestedPortal && user.role !== requestedPortal) {
      const label = PORTAL_LABEL[user.role] || "Employee";
      return res.status(403).json({
        message: `This account uses the ${label} Portal. Open the ${label} Portal to sign in.`,
      });
    }
    if (user.status === "Inactive") {
      return res
        .status(403)
        .json({ message: "This account is inactive. Contact HR." });
    }
    if (user.status === "Pending" && user.role !== "admin") {
      return res
        .status(403)
        .json({ message: "This account is still pending activation." });
    }

    const token = jwt.sign(
      { id: user._id.toString(), role: user.role },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      },
    );
    res.json({ token, user });
  } catch (error) {
    next(error);
  }
});

// ---- Forgot password via OTP ----
// The OTP is generated server-side, stored hashed with a 10-minute expiry,
// and delivered by SMS to the user's registered phone via the configured
// provider (OTP_PROVIDER + credentials). The code is only returned in the
// response when devOtpAllowed() — never by default on production.

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

// In-memory OTP request throttle (per serverless instance): max 3 requests per
// identifier and 10 per IP inside the OTP validity window.
const otpRequestLog = new Map();
function otpRequestAllowed(key, max) {
  const now = Date.now();
  const hits = (otpRequestLog.get(key) || []).filter((time) => now - time < OTP_TTL_MS);
  if (hits.length >= max) {
    otpRequestLog.set(key, hits);
    return false;
  }
  hits.push(now);
  otpRequestLog.set(key, hits);
  if (otpRequestLog.size > 5000) {
    for (const [k, v] of otpRequestLog) {
      if (!v.some((time) => now - time < OTP_TTL_MS)) otpRequestLog.delete(k);
    }
  }
  return true;
}

async function findUserByIdentifier(identifier) {
  const value = String(identifier || "").trim();
  if (!value) return null;
  if (!value.includes("@")) {
    const candidates = phoneCandidates(value);
    return User.findOne({
      $or: [{ phone: { $in: candidates } }, { altPhone: { $in: candidates } }],
    }).select("+otpHash");
  }
  return User.findOne({ email: value.toLowerCase() }).select("+otpHash");
}

router.post("/forgot-password", async (req, res, next) => {
  try {
    const identifier = String(req.body.identifier || req.body.email || "").trim();
    if (!identifier) {
      return res.status(400).json({ message: "Email or phone number is required" });
    }
    const clientIp =
      String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
      req.ip ||
      "unknown";
    if (
      !otpRequestAllowed(`id:${identifier.toLowerCase()}`, 3) ||
      !otpRequestAllowed(`ip:${clientIp}`, 10)
    ) {
      return res.status(429).json({
        message: "Too many OTP requests. Please wait a few minutes and try again.",
      });
    }
    const user = await findUserByIdentifier(identifier);
    // Always respond the same way so the endpoint can't be used to enumerate accounts.
    const generic = {
      message: "If this account exists, a 6-digit OTP has been sent to the registered phone or email.",
    };
    if (!user || user.status === "Inactive") return res.json(generic);

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    user.otpHash = await bcrypt.hash(otp, 10);
    user.otpExpires = new Date(Date.now() + OTP_TTL_MS);
    user.otpAttempts = 0;
    await user.save();

    // Deliver via the channel matching the identifier first (email→email,
    // phone→SMS), then fall back to the user's other registered channel.
    const email = normalizeEmail(user.email);
    const phone = [user.phone, user.altPhone].map(normalizeOtpPhone).find(Boolean) || null;
    const byEmail = identifier.includes("@");
    const attempts = byEmail
      ? [
          ["email", email],
          ["sms", phone],
        ]
      : [
          ["sms", phone],
          ["email", email],
        ];
    const deliveryErrors = [];
    for (const [channel, target] of attempts) {
      if (!target) continue;
      try {
        const { provider } =
          channel === "sms" ? await sendOtpSms(target, otp) : await sendOtpEmail(target, otp);
        return res.json({
          ...generic,
          channel,
          provider,
          expiresInSeconds: OTP_TTL_MS / 1000,
        });
      } catch (error) {
        deliveryErrors.push(`${channel}: ${error.message}`);
        console.error(`OTP ${channel} delivery failed:`, error.message);
      }
    }
    const deliveryError = deliveryErrors.join(" | ") || "no reachable contact channel";

    // Dev fallback: return the code on-screen only outside production
    // (or with the explicit double opt-in flags on production).
    if (devOtpAllowed()) {
      return res.json({
        ...generic,
        channel: "dev",
        otp,
        expiresInSeconds: OTP_TTL_MS / 1000,
        ...(deliveryError ? { devWarning: `OTP delivery failed: ${deliveryError}` } : {}),
      });
    }

    if (!phone && !email) {
      return res.status(400).json({
        message: "No valid phone number or email is registered for OTP delivery. Contact your administrator.",
      });
    }

    // Diagnostics: if no provider is configured at all, tell admins exactly
    // which env vars are missing (names only — never secret values).
    const smsStatus = smsProviderStatus();
    const emailStatus = emailProviderStatus();
    if (!smsStatus.configured && !emailStatus.configured) {
      const missing = [...smsStatus.missing, ...emailStatus.missing];
      console.error("OTP delivery not configured — missing env vars:", missing.join(", "));
      return res.status(503).json({
        message:
          "OTP delivery is not configured on this server. An administrator must set the SMS provider (OTP_PROVIDER + MSG91_*/FAST2SMS_*/TWOFACTOR_*/TWILIO_* ) and/or email provider (EMAIL_PROVIDER + RESEND_*/SENDGRID_* ) environment variables.",
        code: "OTP_NOT_CONFIGURED",
      });
    }
    console.error("OTP delivery failed:", deliveryError);
    return res.status(502).json({
      message: "The OTP could not be delivered right now. Please try again or contact your administrator.",
    });
  } catch (error) {
    next(error);
  }
});

router.post("/reset-password", async (req, res, next) => {
  try {
    const identifier = String(req.body.identifier || req.body.email || "").trim();
    const otp = String(req.body.otp || "").trim();
    const newPassword = String(req.body.newPassword || req.body.password || "");
    if (!identifier || !otp) {
      return res.status(400).json({ message: "Identifier and OTP are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: "New password must be at least 6 characters" });
    }
    const user = await findUserByIdentifier(identifier);
    if (!user) return res.status(400).json({ message: "Invalid or expired OTP" });
    if (!user.otpHash || !user.otpExpires || user.otpExpires < new Date()) {
      return res.status(400).json({ message: "OTP has expired. Request a new one." });
    }
    if ((user.otpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({ message: "Too many attempts. Request a new OTP." });
    }
    if (!(await bcrypt.compare(otp, user.otpHash))) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({ message: "Invalid OTP" });
    }
    user.password = await bcrypt.hash(newPassword, 10);
    user.mustChangePassword = false;
    user.otpHash = '';
    user.otpExpires = null;
    user.otpAttempts = 0;
    await user.save();
    res.json({ message: "Password updated. You can now sign in." });
  } catch (error) {
    next(error);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user)
      return res.status(401).json({ message: "Account no longer exists" });
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

export default router;
