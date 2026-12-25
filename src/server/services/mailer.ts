import {
  buildSetupHtml,
  buildSetupText,
  type EmailDeliveryResult,
  type SetupEmailContent,
} from './mailerTemplates.js';

export type { EmailDeliveryResult };

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

async function sendSetupEmail(
  to: string,
  setupUrl: string,
  content: SetupEmailContent
): Promise<EmailDeliveryResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  if (!apiKey || !from) return { sent: false, error: 'Email delivery is not configured' };

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        subject: content.subject,
        text: buildSetupText(content.intro, setupUrl),
        html: buildSetupHtml(content.intro, setupUrl),
      }),
    });
    if (!response.ok) return { sent: false, error: `Email provider responded with status ${response.status}` };
    return { sent: true };
  } catch {
    return { sent: false, error: 'Email delivery failed' };
  }
}

export function isMailerConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM?.trim());
}

export const sendInvitationEmail = (to: string, setupUrl: string) =>
  sendSetupEmail(to, setupUrl, {
    subject: 'Set up your Cleanbin account',
    intro: 'You have been invited to Cleanbin.',
  });

export const sendRegistrationVerificationEmail = (to: string, setupUrl: string) =>
  sendSetupEmail(to, setupUrl, {
    subject: 'Verify your Cleanbin account',
    intro: 'Confirm your email address to activate your Cleanbin account and configure 2FA.',
  });

export const sendPasswordResetEmail = (to: string, setupUrl: string) =>
  sendSetupEmail(to, setupUrl, {
    subject: 'Reset your Cleanbin password',
    intro: 'A password reset was requested for your Cleanbin account.',
  });
