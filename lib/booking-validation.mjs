const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUUID = value => typeof value === 'string' && uuid.test(value);
export function validateBooking(body) {
  if (!isUUID(body.tier) || !isUUID(body.request) || !Number.isInteger(body.qty) || body.qty < 1 || body.qty > 10) {
    throw Object.assign(new Error('Choose a ticket tier and a quantity between 1 and 10.'), {status:400});
  }
  return {p_tier:body.tier,p_qty:body.qty,p_request:body.request};
}
