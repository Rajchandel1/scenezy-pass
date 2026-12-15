export function customerReturnPath(value) {
  return typeof value === 'string' && /^\/events\/[0-9a-f-]{36}$/i.test(value) ? value : '/';
}
