export function adminEmails(value = process.env.ADMIN_EMAILS || '') {return [...new Set(value.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean))];}
export function isAdminEmail(user, value) {return Boolean(user?.email_confirmed_at && user.email && adminEmails(value).includes(user.email.trim().toLowerCase()));}
