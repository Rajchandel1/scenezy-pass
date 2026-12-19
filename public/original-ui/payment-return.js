(()=>{
 const id=new URLSearchParams(location.search).get('order_id');
 const heading=document.getElementById('paymentHeading');
 const message=document.getElementById('paymentMessage');
 const reference=document.getElementById('paymentReference');
 const button=document.getElementById('paymentRefresh');
 if(!id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){heading.textContent='Booking reference missing';message.textContent='Open My Passes to review your bookings.';button.hidden=true;return;}
 reference.textContent='Booking reference: '+id;
 const states={confirmed:['Payment successful','Your tickets are confirmed and available in My Passes.'],sandbox_paid:['Test payment successful','This was a sandbox transaction. No real payment or valid admission ticket was issued.'],pending:['Payment pending','Your payment has not been confirmed yet. Do not pay again if your account was debited.'],not_paid:['Payment not confirmed','No successful payment was verified. Contact support if your account was debited.'],refund_required:['Refund required','Payment was received but the booking could not be fulfilled. Contact support with your booking reference.'],refund_pending:['Refund processing','Your refund is being processed through the original payment method.'],refunded:['Refund completed','The payment provider has confirmed the refund. Your bank may need additional processing time.']};
 async function check(){
  if(button.disabled)return;
  button.disabled=true;button.textContent='Checking…';
  try{
   const response=await fetch('/api/payment-status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),signal:AbortSignal.timeout(20000)});
   if(response.status===401){heading.textContent='Sign in required';message.textContent='Sign in using the account that made this booking, then return to this page.';return;}
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||'Payment verification unavailable');
   const result=states[data.state]||['Payment under review','Please contact support or check again.'];
   heading.textContent=result[0];message.textContent=result[1];
  }catch(error){heading.textContent='Unable to verify payment';message.textContent=error.message+' Do not make a duplicate payment.';}
  finally{button.disabled=false;button.textContent='Check payment status';}
 }
 button.addEventListener('click',check);check();
})();
