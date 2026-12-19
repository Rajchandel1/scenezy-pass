const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const symbols = {
  arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',back:'<path d="M19 12H5m5-5-5 5 5 5"/>',
  heart:'<path d="M20.5 8.5C20.5 13 12 20 12 20S3.5 13 3.5 8.5a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
  pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  share:'<path d="M12 15V3m-4 4 4-4 4 4M5 11v9h14v-9"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">'+symbols[name]+'</svg>';
const money = paise => Number(paise) === 0 ? 'Free' : new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:Number(paise)%100?2:0}).format(Number(paise)/100);
const eventId = location.pathname.split('/').filter(Boolean)[1];
let eventData=null, user=null, selectedTier='', quantity=1, booking=false, bookingError='', toastTimer, confirmedBooking=null,bookingObserver=null;
let paymentAvailability={available:false},checkoutPhone='',checkoutAccepted=false;
let storage; try {storage=localStorage;} catch {}
const favorites = new ScenezySavedStore({storage,api:(...args)=>SZ.api(...args),onError:message=>toast(message)});
favorites.subscribe(updateSavedButton);

function toast(message) {$('eventToast').textContent=message; $('eventToast').hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('eventToast').hidden=true,3500);}
function selected() {return eventData?.tiers.find(tier=>tier.id===selectedTier);}
function limit() {return Math.max(0,Math.min(10,Number(selected()?.remaining ?? 0)));}
function selectionKey() {return 'scenezy.selection:'+eventId;}
function bookingKey() {return 'scenezy.booking:'+user?.id+':'+eventId;}
function readSession(key) {try {return JSON.parse(sessionStorage.getItem(key)||'null');} catch {return null;}}
function writeSession(key,value) {try {sessionStorage.setItem(key,JSON.stringify(value));} catch {}}
function saveSelection() {writeSession(selectionKey(),{tier:selectedTier,quantity});}
function updateSavedButton() {
  const button=$('saveEventButton'); if(!button)return;
  const saved=favorites.has(eventId);
  button.setAttribute('aria-pressed',String(saved)); button.innerHTML=icon('heart')+(saved?'Saved':'Save event');
}
function renderPage() {
  document.title=eventData.name+' · Scenezy';
  const date=new Date(eventData.starts_at);
  $('eventContent').innerHTML=`
    <div class="detail-breadcrumb"><a href="/">${icon('back')} All events</a><span>/</span><span>${escapeHTML(eventData.city)}</span></div>
    <div class="detail-columns"><section class="event-information">
      <div class="event-cover"><div class="cover-top"><span class="cover-tag">${escapeHTML(eventData.category)}</span><span class="cover-edition">THE EXPERIENCE EDITION</span></div><div class="cover-title">${escapeHTML(eventData.name.toUpperCase())}</div><div class="cover-bottom"><span class="eyebrow">${escapeHTML(date.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'}))} / ${escapeHTML(eventData.city)}</span><img class="cover-logo" src="/v4-assets/logo.webp" alt="" width="55" height="55"></div><span class="cover-symbol" aria-hidden="true">S</span></div>
      <div class="event-heading"><div><h1>${escapeHTML(eventData.name)}</h1><p class="event-host">Hosted by <b>${escapeHTML(eventData.organizer||'Scenezy organizer')}</b></p></div><div class="event-tools"><button id="saveEventButton" class="detail-save" data-action="save" aria-pressed="false">Save event</button><button class="detail-share" data-action="share" aria-label="Share event">${icon('share')}</button></div></div>
      <div class="event-facts"><div class="event-fact">${icon('calendar')}<div><b>${escapeHTML(date.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'short'}))}</b><p>${escapeHTML(date.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZoneName:'short'}))}</p></div></div><div class="event-fact">${icon('pin')}<div><b>${escapeHTML(eventData.venue)}</b><p>${escapeHTML(eventData.city)}</p></div></div></div>
      <section class="event-about"><h2>A little about this scene.</h2><p>${escapeHTML(eventData.description||'Choose your ticket tier, bring your people, and make it a scene. Your event details and entry pass will be saved with your booking.')}</p></section>
      <div class="event-note">${icon('shield')}<p>Every confirmed ticket has its own unique QR code. Keep it private and show it to the organizer at the entrance. Each code admits one person and can only be checked in once.</p></div>
    </section><aside class="booking-card" aria-label="Book event tickets"><div class="booking-head"><div class="eyebrow">YOUR NEXT GOOD PLAN</div><h2>Make it your scene.</h2></div><div class="booking-body" id="bookingPanel"></div></aside></div><div id="mobileBookingBar" class="detail-mobile-booking"></div>`;
  updateSavedButton();renderBooking();
  bookingObserver?.disconnect();
  if('IntersectionObserver' in window){bookingObserver=new IntersectionObserver(entries=>{$('mobileBookingBar').hidden=entries[0].isIntersecting||Boolean(confirmedBooking);},{threshold:0.1});bookingObserver.observe(document.querySelector('.booking-card'));}
}
function renderBooking() {
  const tier=selected(), max=limit(), total=Number(tier?.price||0)*quantity;
  $('mobileBookingBar').innerHTML='<div><small>'+quantity+' TICKET'+(quantity===1?'':'S')+'</small><b>'+money(total)+'</b></div><button data-action="choose-tickets">Choose tickets '+icon('arrow')+'</button>';
  if(confirmedBooking){
    $('bookingPanel').innerHTML=`<div class="booking-message" role="status"><b>You're going!</b><p>Your booking is confirmed. Each attendee has an individual QR ticket in My Passes.</p></div><a class="book-button" href="/?page=tickets&booking=${encodeURIComponent(confirmedBooking)}">View my tickets ${icon('arrow')}</a><button class="account-button" style="width:100%;margin-top:13px" data-action="book-more">Book more tickets</button>`;return;
  }
  const previousFocus=document.activeElement?.id;
  const disabled=booking?' disabled':'';
  $('bookingPanel').innerHTML=`
    <fieldset class="ticket-tiers"${disabled}><legend>01 / Choose your ticket</legend>${eventData.tiers.map(t=>`<label class="tier-option ${Number(t.remaining)<=0?'sold-out':''}"><input type="radio" name="ticketTier" value="${escapeHTML(t.id)}" ${t.id===selectedTier?'checked':''} ${Number(t.remaining)<=0?'disabled':''}><span class="tier-copy"><b>${escapeHTML(t.name)}</b><small>${Number(t.remaining)<=0?'Sold out':Number(t.remaining)<=10?Number(t.remaining)+' available':'Individual entry pass'}</small></span><span class="tier-price">${money(t.price)}</span></label>`).join('')||'<p class="booking-message">No ticket tiers are available.</p>'}</fieldset>
    <div class="quantity-row"><div><div class="quantity-label">02 / Bring your people</div><div class="quantity-hint">Up to ${max||10} tickets per booking</div></div><div class="quantity-stepper"><button id="quantityMinus" data-action="minus" aria-label="Remove one ticket" ${booking||quantity<=1?'disabled':''}>−</button><input id="ticketQuantity" aria-label="Ticket quantity" inputmode="numeric" type="number" min="1" max="${max||1}" value="${quantity}" ${booking||!max?'disabled':''}><button id="quantityPlus" data-action="plus" aria-label="Add one ticket" ${booking||quantity>=max?'disabled':''}>+</button></div></div>
    <hr class="booking-rule"><div class="summary-row"><span>${escapeHTML(tier?.name||'Tickets')} × ${quantity}</span><b>${money(total)}</b></div><div class="summary-row"><span>Booking fee</span><b>${money(0)}</b></div><div class="summary-row summary-total"><span>Total</span><b>${money(total)}</b></div>
    ${bookingError?'<p class="booking-message booking-error" role="alert">'+escapeHTML(bookingError)+'</p>':''}
    ${total>0?ScenezyCheckout.fields():''}
    ${total>0&&!paymentAvailability.available?'<p class="booking-message">Online payments are awaiting activation. You can review ticket prices and booking policies. No money will be collected until payment services are enabled.</p>':''}
    ${total>0&&paymentAvailability.mode==='sandbox'?'<p class="booking-message">Sandbox checkout: test payments only. No valid entry ticket will be issued.</p>':''}
    <button id="bookTicketsButton" class="book-button ${booking?'sz-button-loading':''}" data-action="book" ${booking||!max||(total>0&&!paymentAvailability.available&&user)?'disabled':''} ${booking?'aria-busy="true"':''}>${booking?'Processing booking…':!max?'Tickets unavailable':!user?'Sign in with Google to book':total>0?paymentAvailability.available?'Pay '+money(total):'Payments awaiting activation':'Book '+quantity+' ticket'+(quantity===1?'':'s')} ${!booking&&max?icon('arrow'):''}</button>
    <div class="booking-trust">${icon('shield')} Unique QR code for every confirmed ticket</div><nav class="sz-booking-policy-links" aria-label="Booking information"><a href="/refund-policy">Cancellation & refunds</a><a href="/shipping-policy">Ticket delivery</a><a href="/contact-us">Booking support</a></nav>`;
  if($('checkoutPhone'))$('checkoutPhone').value=checkoutPhone;
  if($('checkoutConsent'))$('checkoutConsent').checked=checkoutAccepted;
  if(previousFocus&&$(previousFocus)&&!$(previousFocus).disabled)$(previousFocus).focus({preventScroll:true});
}
async function loadEvent() {
  const [details,session,payments]=await Promise.allSettled([SZ.api('events/'+encodeURIComponent(eventId)),SZ.api('me'),ScenezyCheckout.availability()]);
  if(details.status!=='fulfilled')throw details.reason;
  eventData=details.value;user=session.status==='fulfilled'?session.value:null;
  paymentAvailability=payments.status==='fulfilled'?payments.value:{available:false};
  favorites.reconcile(user?.id);
  const selection=readSession(selectionKey());
  selectedTier=eventData.tiers.find(t=>t.id===selection?.tier&&Number(t.remaining)>0)?.id||eventData.tiers.find(t=>Number(t.remaining)>0)?.id||eventData.tiers[0]?.id||'';
  quantity=Math.max(1,Math.min(limit()||1,Number(selection?.quantity)||1));
  const pending=readSession(bookingKey());confirmedBooking=pending?.status==='confirmed'?pending.booking:null;
  
  renderPage();
  if(user){const revision=favorites.revision;SZ.api('saved').then(rows=>favorites.reconcile(user.id,rows.map(row=>row.event_id),revision)).catch(()=>{});}
}
async function login() {saveSelection();await SZ.login('customer',location.pathname);}
async function book() {
  if(booking||!limit())return;
  if(!user){await SZ.withLoading(login);return;}
  const paid=Number(selected()?.price)>0;
  let checkoutDetails;
  if(paid){
    if(!paymentAvailability.available){bookingError='Payments are not enabled yet.';renderBooking();return;}
    try{checkoutDetails=ScenezyCheckout.details();}catch(error){bookingError=error.message;renderBooking();return;}
    checkoutPhone=checkoutDetails.phone;checkoutAccepted=checkoutDetails.accepted;
  }
  booking=true;bookingError='';renderBooking();
  let request=readSession(bookingKey());
  if(!request||request.tier!==selectedTier||request.quantity!==quantity||request.status==='confirmed'){
    request={tier:selectedTier,quantity,request:crypto.randomUUID(),status:'pending'};writeSession(bookingKey(),request);
  }
  try {
    if(paid){
      const hold=await SZ.api('reserve',{tier:selectedTier,qty:quantity,request:request.request});
      writeSession(bookingKey(),{...request,booking:hold.id,status:'pending'});
      await ScenezyCheckout.pay(hold,checkoutDetails.phone,checkoutDetails.accepted);
      return;
    }
    const result=await SZ.api('book',{tier:selectedTier,qty:quantity,request:request.request});
    confirmedBooking=result.booking_id;
    writeSession(bookingKey(),{...request,status:'confirmed',booking:confirmedBooking});
    renderBooking();
    SZ.redirect('/?page=tickets&booking='+encodeURIComponent(confirmedBooking));
  } catch(error) {
    bookingError=error.message;
    if(error.status===401)user=null;
    if(error.status===409){
      if(/expired|cancelled|conflict/i.test(error.message))writeSession(bookingKey(),null);
      try{eventData=await SZ.api('events/'+encodeURIComponent(eventId));quantity=Math.max(1,Math.min(limit()||1,quantity));}catch{}
    }
  } finally {booking=false;renderBooking();}
}
$('accountButton')?.addEventListener('click',()=>user?location.assign('/?page=profile'):SZ.withLoading(login).catch(error=>toast(error.message)));
$('eventContent').addEventListener('input',event=>{if(event.target.id==='checkoutPhone')checkoutPhone=event.target.value;});
$('eventContent').addEventListener('change',event=>{
  if(event.target.id==='checkoutConsent'){checkoutAccepted=event.target.checked;return;}
  if(event.target.name==='ticketTier'){selectedTier=event.target.value;quantity=Math.max(1,Math.min(limit()||1,quantity));}
  else if(event.target.id==='ticketQuantity')quantity=Math.max(1,Math.min(limit()||1,Math.trunc(Number(event.target.value))||1));
  else return;
  bookingError='';saveSelection();renderBooking();
});
$('eventContent').addEventListener('click',async event=>{
  const action=event.target.closest('[data-action]')?.dataset.action;
  if(!action)return;
  if(action==='save'){const saved=favorites.toggle(eventId);toast(saved?'Saved to your shortlist':'Removed from saved');return;}
  if(action==='minus'||action==='plus'){quantity=Math.max(1,Math.min(limit()||1,quantity+(action==='plus'?1:-1)));saveSelection();renderBooking();return;}
  if(action==='book'){try{await book();}catch(error){toast(error.message)}return;}
  if(action==='choose-tickets'){document.querySelector('.booking-card').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});return;}
  if(action==='book-more'){await SZ.withLoading(async()=>{try{eventData=await SZ.api('events/'+encodeURIComponent(eventId));confirmedBooking=null;writeSession(bookingKey(),null);selectedTier=eventData.tiers.find(t=>t.id===selectedTier&&Number(t.remaining)>0)?.id||eventData.tiers.find(t=>Number(t.remaining)>0)?.id||'';quantity=Math.max(1,Math.min(limit()||1,quantity));renderPage();}catch(error){toast(error.message)}});return;}
  if(action==='retry'){await SZ.withLoading(start);return;}
  if(action==='share'){try{if(navigator.share)await navigator.share({title:eventData.name,url:location.href});else{await navigator.clipboard.writeText(location.href);toast('Event link copied');}}catch(error){if(error.name!=='AbortError')toast('Copy this page address to share the event.');}}
});
window.addEventListener('online',()=>favorites.flush());
window.addEventListener('focus',()=>favorites.flush());
async function start(){
  try{await loadEvent();if(new URLSearchParams(location.search).has('auth'))toast('Sign-in did not finish. Please try again.');}
  catch(error){$('eventContent').innerHTML='<section class="event-state"><div><img src="/v4-assets/logo.webp" alt=""><h1>This scene could not load.</h1><p>'+escapeHTML(error.message)+'</p><button data-action="retry">Try again</button><a href="/">Explore other events</a></div></section>';}
  finally{$('eventContent').setAttribute('aria-busy','false');SZ.ready()}
}
start();
