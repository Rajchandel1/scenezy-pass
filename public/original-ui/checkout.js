window.ScenezyCheckout=(()=>{
 let sdk;
 async function load(){
  if(typeof window.Cashfree==='function')return;
  if(!sdk)sdk=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='https://sdk.cashfree.com/js/v3/cashfree.js';script.async=true;
   const timer=setTimeout(()=>{script.remove();sdk=null;reject(new Error('Checkout timed out. Please retry.'));},15000);
   script.onload=()=>{clearTimeout(timer);if(typeof window.Cashfree==='function')resolve();else{sdk=null;reject(new Error('Checkout could not load.'));}};
   script.onerror=()=>{clearTimeout(timer);script.remove();sdk=null;reject(new Error('Checkout could not load.'));};
   document.head.append(script);
  });
  return sdk;
 }
 async function pay(booking,phone,accepted){
  await load();
  const order=await SZ.api('checkout',{id:booking.id,phone,accepted});
  if(order.paid){location.assign('/payment/return?order_id='+encodeURIComponent(order.orderId));return;}
  const cashfree=window.Cashfree({mode:order.mode});
  const result=await cashfree.checkout({paymentSessionId:order.paymentSessionId,redirectTarget:'_self'});
  if(result?.error)throw new Error(result.error.message||'Unable to open checkout.');
 }
 function fields(){return '<div class="sz-checkout-fields"><label for="checkoutPhone">Mobile number</label><input id="checkoutPhone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit mobile number"><label class="sz-checkout-consent"><input type="checkbox" id="checkoutConsent"><span>I agree to the <a href="/terms-and-conditions" target="_blank" rel="noopener">Terms & Conditions</a> and <a href="/refund-policy" target="_blank" rel="noopener">Refund Policy</a>, and acknowledge the <a href="/privacy-policy" target="_blank" rel="noopener">Privacy Policy</a>.</span></label><p class="sz-checkout-note">Pay on Cashfree hosted checkout. Your card details and UPI PIN are not collected by Scenezy.</p></div>';}
 function details(){
  const phone=document.getElementById('checkoutPhone')?.value.trim()||'';
  const accepted=document.getElementById('checkoutConsent')?.checked===true;
  if(!/^[6-9][0-9]{9}$/.test(phone))throw new Error('Enter a valid 10-digit mobile number.');
  if(!accepted)throw new Error('Please accept the booking policies.');
  return {phone,accepted};
 }
 return {pay,fields,details,availability:()=>SZ.api('payments/availability')};
})();
