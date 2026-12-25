export interface EmailDeliveryResult {
  sent: boolean;
  error?: string;
}

export interface SetupEmailContent {
  subject: string;
  intro: string;
}

export function escapeEmailHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildSetupText(intro: string, setupUrl: string): string {
  return [
    intro,
    '',
    'Open the link below to choose your password and enable two-factor authentication:',
    setupUrl,
    '',
    'This link expires in 48 hours and can only be used once.',
  ].join('\n');
}

export function buildSetupHtml(intro: string, setupUrl: string): string {
  const safeIntro = escapeEmailHtml(intro);
  const safeUrl = escapeEmailHtml(setupUrl);
  return [
    `<p>${safeIntro}</p>`,
    '<p>Open the link below to choose your password and enable two-factor authentication:</p>',
    `<p><a href="${safeUrl}">${safeUrl}</a></p>`,
    '<p>This link expires in 48 hours and can only be used once.</p>',
  ].join('');
}
