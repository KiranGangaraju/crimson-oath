export interface MailContent {
  subject: string;
  text: string;
  html: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

function layout(heading: string, paragraphs: string[], action?: { label: string; url: string }, footnote?: string): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.6">${escapeHtml(p)}</p>`).join('');
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#16302b;color:#f6f3ec;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>`
    : '';
  const foot = footnote ? `<p style="margin:24px 0 0;color:#6b6a63;font-size:13px">${escapeHtml(footnote)}</p>` : '';
  return `<!doctype html><html><body style="margin:0;background:#f6f3ec;font-family:-apple-system,Segoe UI,sans-serif;color:#1c1b18">
<div style="max-width:520px;margin:40px auto;background:#fff;border:1px solid #e4e0d5;border-radius:12px;padding:32px">
<p style="margin:0 0 24px;font-family:Georgia,serif;font-size:20px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#b0001b">Crimson Oath</p>
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(heading)}</h1>${body}${button}${foot}</div></body></html>`;
}

export const mailTemplates = {
  verifyEmail(name: string, url: string): MailContent {
    const intro = `Hi ${name}, confirm your email address to finish setting up your Crimson Oath account.`;
    return {
      subject: 'Confirm your email address',
      text: `${intro}\n\nOpen this link within 24 hours:\n${url}\n\nIf you did not create an account, you can ignore this email.`,
      html: layout('Confirm your email', [intro], { label: 'Confirm email', url }, 'The link expires in 24 hours. If you did not sign up, ignore this email.'),
    };
  },
  accountExists(name: string, loginUrl: string, resetUrl: string): MailContent {
    const intro = `Hi ${name}, someone tried to create a Crimson Oath account with this email address, but you already have one.`;
    return {
      subject: 'You already have a Crimson Oath account',
      text: `${intro}\n\nSign in: ${loginUrl}\nForgot your password? ${resetUrl}\n\nIf this wasn't you, no action is needed.`,
      html: layout('You already have an account', [intro, "If this wasn't you, no action is needed."], { label: 'Sign in', url: loginUrl }),
    };
  },
  resetPassword(name: string, url: string): MailContent {
    const intro = `Hi ${name}, we received a request to reset your Crimson Oath password.`;
    return {
      subject: 'Reset your password',
      text: `${intro}\n\nOpen this link within 30 minutes:\n${url}\n\nIf you did not request this, you can ignore this email — your password won't change.`,
      html: layout('Reset your password', [intro], { label: 'Choose a new password', url }, "The link expires in 30 minutes. If you didn't ask for this, ignore this email."),
    };
  },
  invitation(name: string, inviter: string, url: string): MailContent {
    const intro = `Hi ${name}, ${inviter} invited you to join their Crimson Oath workspace.`;
    return {
      subject: `${inviter} invited you to Crimson Oath`,
      text: `${intro}\n\nSet your password within 72 hours:\n${url}`,
      html: layout("You're invited", [intro], { label: 'Accept invitation', url }, 'The invitation expires in 72 hours.'),
    };
  },
  passwordChanged(name: string): MailContent {
    const intro = `Hi ${name}, the password for your Crimson Oath account was just changed and other sessions were signed out.`;
    return {
      subject: 'Your password was changed',
      text: `${intro}\n\nIf you did not do this, reset your password immediately and contact your administrator.`,
      html: layout('Password changed', [intro, 'If you did not do this, reset your password immediately and contact your administrator.']),
    };
  },
  notification(name: string, title: string, body: string | null, url: string | null): MailContent {
    const intro = `Hi ${name}, ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
    const paragraphs = body ? [intro, body] : [intro];
    return {
      subject: title,
      text: `${paragraphs.join('\n\n')}${url ? `\n\nOpen in Crimson Oath: ${url}` : ''}\n\nYou can change which emails you get under Notifications → Preferences.`,
      html: layout(title, paragraphs, url ? { label: 'Open in Crimson Oath', url } : undefined, 'You can change which emails you get under Notifications → Preferences.'),
    };
  },
};
