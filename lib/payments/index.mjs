export class PaymentsDisabled extends Error {constructor(){super('Online payments are not configured. No money has been collected.');this.status=503;}}
export const paymentProvider=Object.freeze({async createCheckout(){throw new PaymentsDisabled();},async verifyWebhook(){throw new PaymentsDisabled();},async refund(){throw new PaymentsDisabled();}});
