import { Resend } from 'resend';
import { env } from '../config/env.js';

let resend: Resend | null = null;

function getResend(): Resend | null {
  if (!env.resend.apiKey) return null;
  if (!resend) resend = new Resend(env.resend.apiKey);
  return resend;
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string
): Promise<boolean> {
  const client = getResend();
  if (!client) {
    console.log(`[Email skipped] To: ${to}, Subject: ${subject}`);
    return false;
  }
  try {
    await client.emails.send({
      from: env.resend.fromEmail,
      to,
      subject,
      html,
    });
    return true;
  } catch (error) {
    console.error('Email send failed:', error);
    return false;
  }
}

const escape = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One branded, inline-styled email layout so every message from SAMS looks the same in any mail client. */
export function emailLayout(opts: { title: string; body: string[]; action?: { label: string; url: string }; note?: string }) {
  const paragraphs = opts.body.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2a3245">${escape(p)}</p>`).join('');
  const button = opts.action
    ? `<a href="${opts.action.url}" style="display:inline-block;margin:6px 0 18px;padding:12px 22px;border-radius:999px;background:#0b1020;color:#ffffff;font-weight:600;font-size:14px;text-decoration:none">${escape(opts.action.label)}</a>`
    : '';
  const note = opts.note ? `<p style="margin:0;font-size:12px;line-height:1.5;color:#5d6679">${escape(opts.note)}</p>` : '';
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#eef5ff;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td>
<p style="margin:0 0 20px;font-size:13px;font-weight:700;color:#2f6bff;letter-spacing:.04em">SAMS</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0b1020">${escape(opts.title)}</h1>
${paragraphs}${button}${note}
</td></tr></table>
<p style="margin:16px 0 0;font-size:11px;color:#5d6679">Student Attendance Management System</p>
</td></tr></table></body></html>`;
}

export async function sendPasswordResetEmail(
  email: string,
  resetToken: string
): Promise<boolean> {
  const resetUrl = `${env.clientUrl}/reset-password?token=${resetToken}`;
  if (!getResend()) {
    console.log(`[Password reset] ${resetUrl}`);
  }
  return sendEmail(
    email,
    'Reset your SAMS password',
    emailLayout({
      title: 'Reset your password',
      body: ['We received a request to reset the password for your account.'],
      action: { label: 'Choose a new password', url: resetUrl },
      note: 'This link expires in 1 hour. If you did not ask for a reset, you can ignore this email.',
    })
  );
}

export async function sendVerificationCodeEmail(email: string, code: string): Promise<boolean> {
  if (!getResend()) console.log(`[Email code] ${email}: ${code}`);
  return sendEmail(
    email,
    `${code} is your SAMS verification code`,
    emailLayout({
      title: 'Verify your email',
      body: [`Your verification code is ${code}.`, 'It expires in 10 minutes. If you did not ask for it, ignore this email.'],
    })
  );
}
