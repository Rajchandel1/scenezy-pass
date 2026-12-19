(()=>{
 const profile=document.querySelector('#profile .profile-wrap');
 if(profile){const links=document.createElement('section');links.className='sz-profile-legal';links.innerHTML='<h3>Legal & customer information</h3><a href="/privacy-policy">Privacy Policy <span>↗</span></a><a href="/terms-and-conditions">Terms & Conditions <span>↗</span></a><a href="/refund-policy">Cancellation & Refunds <span>↗</span></a><a href="/shipping-policy">Ticket Delivery <span>↗</span></a><a href="/contact-us">Contact & support <span>↗</span></a>';profile.append(links);}
 const previousAction=action;
 function openCheckout(booking){
  if(!booking)return;
  sheet('Review your booking','<div class="sz-checkout-fields"><p>'+Number(booking.qty)+' ticket(s)</p><h2>₹'+(Number(booking.amount)/100).toLocaleString('en-IN',{minimumFractionDigits:2})+'</h2>'+ScenezyCheckout.fields()+'<p id="reservationPaymentStatus" role="status">Checking payment availability…</p><button id="reservationPayButton" class="primary" type="button" disabled>Pay with Cashfree</button><p><a href="/payment/return?order_id='+encodeURIComponent(booking.id)+'">Check existing payment status</a></p></div>');
  const button=document.getElementById('reservationPayButton');const status=document.getElementById('reservationPaymentStatus');
  ScenezyCheckout.availability().then(value=>{button.disabled=!value.available;status.textContent=!value.available?'Online payments are awaiting activation.':value.mode==='sandbox'?'Sandbox test checkout. No real money will be collected.':'Review your details before continuing.';}).catch(()=>{status.textContent='Could not check payment availability.';});
  button.addEventListener('click',async()=>{try{const details=ScenezyCheckout.details();button.disabled=true;status.textContent='Opening checkout…';await ScenezyCheckout.pay(booking,details.phone,details.accepted);}catch(error){status.textContent=error.message;button.disabled=false;}});
 }
 action=function(value){
  if(value==='pay-live'){openCheckout(hold);return;}
  if(value.startsWith('pay-reservation-')){openCheckout(bookingRows[Number(value.split('-').at(-1))]);return;}
  if(value==='privacy'){location.assign('/privacy-policy');return;}
  if(value==='support'){location.assign('/contact-us');return;}
  return previousAction(value);
 };
})();
