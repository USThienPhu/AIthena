// Gửi email mã OTP qua SMTP (Brevo SMTP relay). Xem docs/auth-spec.md mục 5.
// Route gọi qua object này (mailer.sendOtpEmail(...)) để test thay được hàm gửi mà không gửi email thật.

const nodemailer = require('nodemailer');
const env = require('../config/env');

const SUBJECTS = {
  register: 'Mã xác nhận đăng ký AegisAI',
  login: 'Mã đăng nhập AegisAI',
};

const INTROS = {
  register: 'Bạn vừa đăng ký tài khoản AegisAI bằng email này. Mã xác nhận của bạn là:',
  login: 'Có người vừa đăng nhập tài khoản AegisAI của bạn bằng đúng mật khẩu. Mã đăng nhập của bạn là:',
};

let transporter = null;

function isConfigured() {
  return Boolean(env.SMTP_USER && env.SMTP_PASS && env.MAIL_FROM_EMAIL);
}

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465, // 587 và 2525 dùng STARTTLS
      requireTLS: env.SMTP_PORT !== 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transporter;
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

function layout(username, paragraphs) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 12px">${p}</p>`).join('');
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#F8FAFC;font-family:Arial,sans-serif;color:#0F172A">
<div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;padding:24px">
<p style="margin:0 0 16px;font-size:20px;font-weight:bold;color:#D82D8B">AegisAI</p>
<p style="margin:0 0 12px">Xin chào ${escapeHtml(username)},</p>${body}
</div></body></html>`;
}

async function deliver({ to, subject, text, html, devLog }) {
  if (!isConfigured()) {
    // Chạy local chưa cấu hình SMTP: in ra console để vẫn test được luồng OTP.
    console.log(`[mail:dev] Chưa cấu hình SMTP, không gửi email. Tới ${to}: ${devLog}`);
    return;
  }
  await getTransporter().sendMail({
    from: { name: env.MAIL_FROM_NAME, address: env.MAIL_FROM_EMAIL },
    to,
    subject,
    text,
    html,
  });
}

/** Gửi mã OTP 6 số. purpose: 'register' | 'login'. */
async function sendOtpEmail({ to, username, otp, purpose, expiresInMinutes }) {
  const warning =
    'Không chia sẻ mã này với bất kỳ ai, kể cả người tự xưng là nhân viên AegisAI, MoMo hay ngân hàng.';
  const ignore =
    purpose === 'login'
      ? 'Nếu không phải bạn, hãy đổi mật khẩu ngay vì mật khẩu của bạn có thể đã bị lộ.'
      : 'Nếu bạn không đăng ký, hãy bỏ qua email này.';

  await deliver({
    to,
    subject: SUBJECTS[purpose],
    text: [
      `Xin chào ${username},`,
      `${INTROS[purpose]} ${otp}`,
      `Mã có hiệu lực trong ${expiresInMinutes} phút.`,
      warning,
      ignore,
    ].join('\n\n'),
    html: layout(username, [
      escapeHtml(INTROS[purpose]),
      `<span style="display:inline-block;padding:12px 20px;border-radius:12px;background:#FDF2F8;border:1px solid #FBCFE8;font-size:28px;font-weight:bold;letter-spacing:6px;color:#B91C72">${otp}</span>`,
      `Mã có hiệu lực trong ${expiresInMinutes} phút.`,
      `<strong>${escapeHtml(warning)}</strong>`,
      escapeHtml(ignore),
    ]),
    devLog: `mã ${purpose} = ${otp}`,
  });
}

/** Có người đăng ký bằng email đã có tài khoản: báo cho chủ email thay vì gửi mã. */
async function sendAccountExistsEmail({ to, username }) {
  const lines = [
    'Có người vừa dùng email này để đăng ký tài khoản AegisAI mới, nhưng email này đã có tài khoản.',
    'Nếu đó là bạn, hãy đăng nhập bằng email và mật khẩu hiện có. Nếu không phải bạn, hãy bỏ qua email này.',
  ];
  await deliver({
    to,
    subject: 'Email này đã có tài khoản AegisAI',
    text: [`Xin chào ${username},`, ...lines].join('\n\n'),
    html: layout(username, lines.map(escapeHtml)),
    devLog: 'email đã có tài khoản, không gửi mã',
  });
}

module.exports = { sendOtpEmail, sendAccountExistsEmail, isConfigured, escapeHtml };
