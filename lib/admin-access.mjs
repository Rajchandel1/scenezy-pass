export function adminEmails(value = process.env.ADMIN_EMAILS || '') {
  return [...new Set(value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean))];
}

export function isAdminEmail(user, value) {
  const allowed = adminEmails(value);
  const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
  const verified = Boolean(user?.email_confirmed_at);
  const matched = Boolean(email && allowed.includes(email));
  const authorized = verified && matched;

  if (!authorized) {
    console.warn('[Scenezy Admin Auth]', {
      environmentConfigured: allowed.length > 0,
      whitelistCount: allowed.length,
      userEmailPresent: Boolean(email),
      emailVerified: verified,
      whitelistMatched: matched,
      authorized
    });
  }

  return authorized;
}
