let scenezyTrigger=null,scenezyNavigating=false;
function rememberTrigger(event){scenezyTrigger=event.type==='submit'?(event.submitter||event.target.querySelector('button:not([type="button"])')):event.target.closest('button,a');const trigger=scenezyTrigger;setTimeout(()=>{if(scenezyTrigger===trigger)scenezyTrigger=null},0);}
document.addEventListener('click',rememberTrigger,true);document.addEventListener('submit',rememberTrigger,true);
const googleIcon='<svg class="sz-google-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.92A6 6 0 0 1 6.1 12c0-.67.11-1.32.31-1.92V7.49H3.07A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.51l3.34-2.59Z"/><path fill="#EA4335" d="M12 5.96c1.47 0 2.79.51 3.83 1.51l2.87-2.87A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z"/></svg>';
function decorateGoogleButtons(){document.querySelectorAll('button').forEach(button=>{const login=/google/i.test(button.textContent)||button.dataset.action==='signin'||(button.dataset.action==='editprofile'&&/sign in/i.test(button.textContent))||/SZ\.login/.test(button.getAttribute('onclick')||'');if(login&&!button.querySelector('.sz-google-icon')){button.insertAdjacentHTML('afterbegin',googleIcon);button.classList.add('sz-google-button');}});}
new MutationObserver(decorateGoogleButtons).observe(document.body,{childList:true,subtree:true,characterData:true});decorateGoogleButtons();
window.addEventListener('pageshow',event=>{if(!event.persisted)return;scenezyNavigating=false;document.querySelectorAll('.sz-button-loading').forEach(button=>{button.classList.remove('sz-button-loading');button.removeAttribute('aria-busy');button.disabled=false;});});
window.SZ={async api(path,body){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
  try{
    let res;
    try{res=await fetch('/api/'+path,{...(body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),signal:controller.signal})}
    catch(error){if(controller.signal.aborted)throw Error('This is taking longer than expected. Please try again.');throw Error('Could not connect to Scenezy. Check your connection and try again.')}
    let data;
    try{data=await res.json()}
    catch{
      if(controller.signal.aborted)throw Error('This is taking longer than expected. Please try again.');
      console.error('Scenezy API returned an unreadable response',{path,status:res.status});
      throw Object.assign(new Error(res.status>=500?'Scenezy is having trouble loading your data. Please try again.':'The server returned an unexpected response. Refresh the page and try again.'),{status:res.status});
    }
    if(!res.ok)throw Object.assign(new Error(data?.error||'Unable to complete this request. Please try again.'),{status:res.status});
    return data;
  }finally{clearTimeout(timeout)}
},async withLoading(fn){const button=scenezyTrigger,disabled=button?.disabled;if(button?.classList.contains("sz-button-loading"))return await fn();if(button){button.classList.add("sz-button-loading");button.setAttribute("aria-busy","true");if("disabled" in button)button.disabled=true;}try{return await fn()}finally{if(button&&!scenezyNavigating){button.classList.remove("sz-button-loading");button.removeAttribute("aria-busy");if("disabled" in button)button.disabled=disabled;}}},redirect(url){location.assign(url);scenezyNavigating=true;},ready(){document.body.classList.add('scenezy-ready')},async login(portal,next){return this.withLoading(async()=>this.redirect((await this.api('oauth',{portal,next})).url))}};

window.addEventListener("error",()=>{const loading=document.querySelector(".scenezy-loading");if(loading&&!document.body.classList.contains("scenezy-ready")){loading.querySelector(".sz-loader-message").textContent="Your scene could not load. Please try again.";loading.querySelector(".sz-loader-retry").hidden=false;};});
