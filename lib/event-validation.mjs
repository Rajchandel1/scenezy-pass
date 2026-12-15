const invalid = message => { throw Object.assign(new Error(message), {status:400}); };

export function validateEvent(input, now = Date.now()) {
  const event = {...input};
  for (const [key, label, max] of [['name','Event name',160],['city','City',100],['venue','Venue',200],['category','Category',80]]) {
    if (typeof event[key] !== 'string' || !event[key].trim() || [...event[key].trim()].length > max) {
      invalid(`${label} must contain 1–${max} characters.`);
    }
    event[key] = event[key].trim();
  }
  event.description ??= '';
  if (typeof event.description !== 'string' || [...event.description].length > 5000) invalid('Description must contain at most 5000 characters.');
  const date = typeof event.date === 'string' ? Date.parse(event.date) : NaN;
  if (!Number.isFinite(date)) invalid('Choose a valid event date and time.');
  if (date <= now) invalid('Event start time must be in the future. Choose a later date and time.');
  event.date = new Date(date).toISOString();
  if (!Array.isArray(event.tiers) || event.tiers.length < 1 || event.tiers.length > 20) invalid('Add between 1 and 20 ticket tiers.');
  const names = new Set();
  event.tiers = event.tiers.map((tier, index) => {
    const name = typeof tier?.name === 'string' ? tier.name.trim() : '';
    if (!name || [...name].length > 80) invalid(`Ticket tier ${index + 1} needs a name of 1–80 characters.`);
    if (names.has(name)) invalid('Each ticket tier needs a unique name.');
    names.add(name);
    if (!Number.isInteger(tier.price) || tier.price < 0 || tier.price > 100000000) invalid(`Ticket tier ${index + 1} needs a price between ₹0 and ₹10,00,000, in whole paise.`);
    if (!Number.isInteger(tier.capacity) || tier.capacity < 1 || tier.capacity > 100000) invalid(`Ticket tier ${index + 1} needs a capacity between 1 and 100000.`);
    return {name, price:tier.price, capacity:tier.capacity};
  });
  return event;
}
