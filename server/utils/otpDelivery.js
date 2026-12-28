// OTP delivery for the forgot-password flow — SMS to any valid registered
// phone AND email to any valid registered email.
//
// SMS providers (OTP_PROVIDER or auto-detected):
//   msg91      — MSG91_AUTH_KEY (+ MSG91_SENDER_ID, optional MSG91_TEMPLATE_ID for DLT)
//   fast2sms   — FAST2SMS_API_KEY (+ optional FAST2SMS_SENDER_ID, FAST2SMS_PE_ID)
//   2factor    — TWOFACTOR_API_KEY
//   twilio     — TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM
//
// Email providers (EMAIL_PROVIDER or auto-detected):
//   resend     — RESEND_API_KEY, RESEND_FROM (verified sender, e.g. otp@yourdomain.com)
//   sendgrid   — SENDGRID_API_KEY, SENDGRID_FROM
//   smtp       — EMAIL_SMTP_HOST, EMAIL_SMTP_PORT (587), EMAIL_SMTP_USER, EMAIL_SMTP_PASS, EMAIL_SMTP_FROM
//
// Dev fallback: the OTP is returned in the API response ONLY when
// devOtpAllowed() is true — never by default on production.

const isProd = () => process.env.NODE_ENV === 'production';

export function devOtpAllowed() {
  if (isProd()) {
    // Production requires BOTH explicit flags — dev OTP is never a default.
    return process.env.ALLOW_DEV_OTP_UI === 'true' && process.env.OTP_DEV_IN_PROD === 'true';
  }
  return process.env.ALLOW_DEV_OTP_UI !== 'false';
}

// Normalize an Indian mobile number to 91XXXXXXXXXX (no +). Returns null
// for placeholders, wrong lengths, or invalid prefixes.
export function normalizeOtpPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits)) return null;
  const national = digits.replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(national) ? `91${national}` : null;
}

export function normalizeEmail(raw) {
  const value = String(raw || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}

const PROVIDER_REQUIREMENTS = {
  msg91: ['MSG91_AUTH_KEY'],
  fast2sms: ['FAST2SMS_API_KEY'],
  '2factor': ['TWOFACTOR_API_KEY'],
  twofactor: ['TWOFACTOR_API_KEY'],
  twilio: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'],
};

function detectProvider() {
  const explicit = String(process.env.OTP_PROVIDER || '').trim().toLowerCase();
  if (explicit) return explicit;
  if (process.env.MSG91_AUTH_KEY) return 'msg91';
  if (process.env.FAST2SMS_API_KEY) return 'fast2sms';
  if (process.env.TWOFACTOR_API_KEY) return '2factor';
  if (process.env.TWOFACTOR_API_KEY) return '2factor';
  if (process.env.TWILIO_ACCOUNT_SID) return 'twilio';
  return '';
}

// Diagnostics for admins: which provider is selected and which env vars are
// missing. Never includes secret values — names only.
export function smsProviderStatus() {
  const provider = detectProvider();
  if (!provider || !PROVIDERS[provider]) {
    return {
      configured: false,
      provider: provider || null,
      missing: provider
        ? [`credentials for OTP_PROVIDER=${provider}`]
        : ['OTP_PROVIDER or provider credentials (MSG91_AUTH_KEY / FAST2SMS_API_KEY / TWOFACTOR_API_KEY / TWILIO_*)'],
    };
  }
  const missing = (PROVIDER_REQUIREMENTS[provider] || []).filter((key) => !process.env[key]);
  return { configured: missing.length === 0, provider, missing };
}

function otpMessage(otp) {
  return `Your KP Industries password reset OTP is ${otp}. Valid for 10 minutes. Do not share it with anyone.`;
}

async function msg91Send(phone, otp) {
  const authKey = process.env.MSG91_AUTH_KEY;
  const sender = process.env.MSG91_SENDER_ID || '';
  const templateId = process.env.MSG91_TEMPLATE_ID || '';
  if (templateId) {
    // DLT transactional template flow — OTP passed as a template variable.
    const response = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authkey: authKey },
      body: JSON.stringify({
        template_id: templateId,
        sender,
        mobiles: phone,
        OTP: otp,
        otp,
      }),
    });
    const body = await response.text();
    if (!response.ok || /"type"\s*:\s*"?error/i.test(body)) {
      throw new Error(`MSG91 failed (${response.status}): ${body.slice(0, 200)}`);
    }
    return;
  }
  const params = new URLSearchParams({
    authkey: authKey,
    mobiles: phone,
    message: otpMessage(otp),
    sender,
    route: '4',
  });
  const response = await fetch(`https://api.msg91.com/api/v2/sendsms?${params}`);
  const body = await response.text();
  if (!response.ok || /error|fail/i.test(body) && !/success/i.test(body)) {
    throw new Error(`MSG91 failed (${response.status}): ${body.slice(0, 200)}`);
  }
}

async function fast2smsSend(phone, otp) {
  const params = new URLSearchParams({
    authorization: process.env.FAST2SMS_API_KEY,
    route: 'dlt',
    sender_id: process.env.FAST2SMS_SENDER_ID || '',
    message: otpMessage(otp),
    numbers: phone.replace(/^91/, ''),
  });
  if (process.env.FAST2SMS_PE_ID) params.set('DLT_TE_ID', process.env.FAST2SMS_PE_ID);
  const response = await fetch(`https://www.fast2sms.com/dev/bulkV2?${params}`);
  const body = await response.text();
  if (!response.ok || /error|fail/i.test(body)) {
    throw new Error(`Fast2SMS failed (${response.status}): ${body.slice(0, 200)}`);
  }
}

async function twoFactorSend(phone, otp) {
  const response = await fetch(
    `https://2factor.in/API/V1/${process.env.TWOFACTOR_API_KEY}/SMS/${phone}/${encodeURIComponent(otpMessage(otp))}`,
  );
  const body = await response.text();
  if (!response.ok || !/OK/i.test(body)) {
    throw new Error(`2Factor failed (${response.status}): ${body.slice(0, 200)}`);
  }
}

async function twilioSend(phone, otp) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  const params = new URLSearchParams({ To: `+${phone}`, From: from, Body: otpMessage(otp) });
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Twilio failed (${response.status}): ${body.slice(0, 200)}`);
  }
}

const PROVIDERS = {
  msg91: msg91Send,
  fast2sms: fast2smsSend,
  '2factor': twoFactorSend,
  twofactor: twoFactorSend,
  twilio: twilioSend,
};

// Sends the OTP SMS. Throws a descriptive Error when the provider is
// unconfigured or the gateway rejects the request.
export async function sendOtpSms(phone, otp) {
  const provider = detectProvider();
  const send = PROVIDERS[provider];
  if (!send) {
    throw new Error(
      'SMS provider not configured — set OTP_PROVIDER plus the provider credentials (MSG91_AUTH_KEY / FAST2SMS_API_KEY / TWOFACTOR_API_KEY / TWILIO_*)',
    );
  }
  await send(phone, otp);
  return { provider };
}

// ---- Email OTP ----

function emailMessage(otp) {
  return {
    subject: 'Your KP Industries password reset OTP',
    text: `Your KP Industries password reset OTP is ${otp}. Valid for 10 minutes. Do not share it with anyone.`,
    html: `<p>Your KP Industries password reset OTP is <strong>${otp}</strong>.</p><p>Valid for 10 minutes. Do not share it with anyone.</p>`,
  };
}

const EMAIL_PROVIDER_REQUIREMENTS = {
  resend: ['RESEND_API_KEY', 'RESEND_FROM'],
  sendgrid: ['SENDGRID_API_KEY', 'SENDGRID_FROM'],
  smtp: ['EMAIL_SMTP_HOST', 'EMAIL_SMTP_FROM'],
};

function detectEmailProvider() {
  const explicit = String(process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  if (explicit) return explicit;
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.SENDGRID_API_KEY) return 'sendgrid';
  if (process.env.EMAIL_SMTP_HOST) return 'smtp';
  return '';
}

export function emailProviderStatus() {
  const provider = detectEmailProvider();
  if (!provider || !EMAIL_PROVIDERS[provider]) {
    return {
      configured: false,
      provider: provider || null,
      missing: provider
        ? [`credentials for EMAIL_PROVIDER=${provider}`]
        : ['EMAIL_PROVIDER or provider credentials (RESEND_API_KEY+RESEND_FROM / SENDGRID_API_KEY+SENDGRID_FROM / EMAIL_SMTP_HOST+EMAIL_SMTP_FROM)'],
    };
  }
  const missing = (EMAIL_PROVIDER_REQUIREMENTS[provider] || []).filter((key) => !process.env[key]);
  return { configured: missing.length === 0, provider, missing };
}

async function resendSend(email, otp) {
  const from = process.env.RESEND_FROM;
  if (!from) throw new Error('RESEND_FROM is not configured (use a verified sender like otp@yourdomain.com)');
  const { subject, text, html } = emailMessage(otp);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: email, subject, text, html }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Resend failed (${response.status}): ${body.slice(0, 200)}`);
}

async function sendgridSend(email, otp) {
  const from = process.env.SENDGRID_FROM;
  if (!from) throw new Error('SENDGRID_FROM is not configured');
  const { subject, text, html } = emailMessage(otp);
  const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email }] }],
      from: { email: from },
      subject,
      content: [
        { type: 'text/plain', value: text },
        { type: 'text/html', value: html },
      ],
    }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`SendGrid failed (${response.status}): ${body.slice(0, 200)}`);
}

async function smtpSend(email, otp) {
  const { default: nodemailer } = await import('nodemailer');
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_SMTP_HOST,
    port: Number(process.env.EMAIL_SMTP_PORT || 587),
    secure: Number(process.env.EMAIL_SMTP_PORT || 587) === 465,
    auth: process.env.EMAIL_SMTP_USER
      ? { user: process.env.EMAIL_SMTP_USER, pass: process.env.EMAIL_SMTP_PASS }
      : undefined,
  });
  const from = process.env.EMAIL_SMTP_FROM;
  if (!from) throw new Error('EMAIL_SMTP_FROM is not configured');
  const { subject, text, html } = emailMessage(otp);
  await transporter.sendMail({ from, to: email, subject, text, html });
}

const EMAIL_PROVIDERS = { resend: resendSend, sendgrid: sendgridSend, smtp: smtpSend };

// Sends the OTP email. Throws a descriptive Error when the provider is
// unconfigured or the gateway rejects the request.
export async function sendOtpEmail(email, otp) {
  const provider = detectEmailProvider();
  const send = EMAIL_PROVIDERS[provider];
  if (!send) {
    throw new Error(
      'Email provider not configured — set EMAIL_PROVIDER plus credentials (RESEND_API_KEY + RESEND_FROM / SENDGRID_API_KEY + SENDGRID_FROM / EMAIL_SMTP_HOST + EMAIL_SMTP_FROM)',
    );
  }
  await send(email, otp);
  return { provider };
}
