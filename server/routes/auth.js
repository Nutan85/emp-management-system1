import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { DEFAULT_ACCOUNTS, ensureAdminAccounts, ensureDefaultAccounts, isDemoSeedEnabled } from "../seed/seed.js";

const router = Router();

const PORTALS = ["admin", "manager", "employee"];
const PORTAL_LABEL = { admin: "Admin", manager: "Manager", employee: "Employee" };

const EMAIL_ALIASES = {
  "rohan.mehta@kpindustries.com": "employee@kpindustries.com",
};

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
    const emailRaw = String(req.body.email || "")
      .toLowerCase()
      .trim();
    const password = String(req.body.password || "");
    const requestedPortal = PORTALS.includes(req.body.portal) ? req.body.portal : null;
    const email = EMAIL_ALIASES[emailRaw] || emailRaw;

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    let user = await User.findOne({ email });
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
    if (!user)
      return res.status(401).json({ message: "Invalid email or password" });

    const matches = user.password
      ? await bcrypt.compare(password, user.password)
      : false;
    if (!matches)
      return res.status(401).json({ message: "Invalid email or password" });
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
