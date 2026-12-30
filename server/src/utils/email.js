import nodemailer from 'nodemailer';

let transporter;

function getTransporter() {
  if (transporter) return transporter;

  if (process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  } else {
    // No mail server set. On staging nothing is sent and nothing is logged but the subject (a reset or invite link must
    // not end up in a log). In development the whole email is printed to the console.
    transporter = {
      sendMail: async (opts) => {
        if (process.env.STAGING === 'true') {
          console.log('EMAIL OFF (staging): not sent:', opts.subject);
          return;
        }
        console.log('--- EMAIL (dev stream) ---');
        console.log('To:', opts.to);
        console.log('Subject:', opts.subject);
        console.log(opts.text || opts.html);
        for (const a of opts.attachments || []) console.log('Attachment:', a.filename, `(${a.content?.length ?? 0} bytes)`);
        console.log('---------------------------');
      },
    };
  }

  return transporter;
}

export async function sendEmail({ to, subject, text, html, attachments }) {
  const t = getTransporter();
  await t.sendMail({ from: process.env.EMAIL_FROM, to, subject, text, html, attachments });
}

export async function sendAccountLockedEmail(ownerEmail, lockedUserEmail) {
  await sendEmail({
    to: ownerEmail,
    subject: 'Account locked due to repeated failed logins',
    text: `The account for ${lockedUserEmail} has been temporarily locked after too many failed login attempts.`,
  });
}

export async function sendPasswordResetEmail(toEmail, resetUrl) {
  await sendEmail({
    to: toEmail,
    subject: 'Reset your password',
    text: `Reset your password using this link (expires soon): ${resetUrl}`,
  });
}

export async function sendInviteEmail(toEmail, acceptUrl, role) {
  await sendEmail({
    to: toEmail,
    subject: 'You have been invited to join a company workspace',
    text: `You have been invited as ${role}. Accept your invite here: ${acceptUrl}`,
  });
}
