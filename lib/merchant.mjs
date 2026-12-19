export const merchant = Object.freeze({
  brand: 'Scenezy Pass',
  name: process.env.MERCHANT_LEGAL_NAME || '',
  email: process.env.MERCHANT_SUPPORT_EMAIL || '',
  phone: process.env.MERCHANT_SUPPORT_PHONE || '',
  address: process.env.MERCHANT_REGISTERED_ADDRESS || '',
  approved: process.env.MERCHANT_POLICIES_APPROVED === 'true',
  policyVersion: '2026-12-15'
});

export const merchantReady = () => Boolean(merchant.approved && merchant.name.trim() && merchant.address.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(merchant.email) && /^\+?[0-9 -]{10,16}$/.test(merchant.phone));
