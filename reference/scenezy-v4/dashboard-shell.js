/* Shared center-page routing: the dashboard owns its original navigation. */
function installDashboardShell(role, hooks) {
  const main=document.querySelector('.main'), header=main.querySelector('.top');
  const bottom=document.getElementById(role==='admin'?'bottom':'bottomNav');
  const section=document.createElement('section');
  section.id='dashboardFeature'; section.hidden=true; main.append(section);
  const frame=document.createElement('iframe'); frame.title='Scenezy page'; frame.className='dashboard-feature-frame'; section.append(frame);
  let active=false, current='', previous=hooks.defaultTab;
  const parentPath=location.pathname;
  function url(feature, extra={}, source=hooks.activeTab()||hooks.defaultTab){return parentPath+'?'+new URLSearchParams({feature,source,...extra});}
  function size(){if(!active)return; const top=section.getBoundingClientRect().top;const height=window.visualViewport?.height||window.innerHeight;const bottomHeight=bottom.getBoundingClientRect().height;frame.style.height=Math.max(120,Math.floor(height-top-bottomHeight-8))+'px';}
  function mount(){const p=new URLSearchParams(location.search), feature=p.get('feature');if(!feature){const was=active;active=false;current='';section.hidden=true;frame.removeAttribute('src');document.body.classList.remove('dashboard-feature-active');if(was)hooks.show(previous);return;}
    previous=hooks.validTab(p.get('source'))?p.get('source'):hooks.defaultTab;
    hooks.show(previous); hooks.hide(); active=true;document.body.classList.add('dashboard-feature-active');section.hidden=false;
    const q=new URLSearchParams(p);q.delete('feature');q.delete('source');q.set('role',role);q.set('page',feature);q.set('embedded','1');
    const next='features.html?'+q.toString();frame.title=feature; if(next!==current){current=next;frame.src=next;}window.scrollTo(0,0);requestAnimationFrame(size);
  }
  function open(feature, extra={}, source){history.pushState(null,'',url(feature,extra,source));mount();}
  function leave(tab=previous){if(active||new URLSearchParams(location.search).has('feature'))history.pushState(null,'',parentPath);active=false;current='';section.hidden=true;frame.removeAttribute('src');document.body.classList.remove('dashboard-feature-active');hooks.show(tab);}
  window.addEventListener('popstate',mount);window.addEventListener('resize',size);window.visualViewport?.addEventListener('resize',size);new ResizeObserver(size).observe(header);new ResizeObserver(size).observe(bottom);
  window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow||!e.data)return;if(e.data.type==='scenezy-close-page')leave();if(e.data.type==='scenezy-booking-complete'&&role==='customer')leave('tickets');});
  return {open,leave,url,mount,isActive:()=>active};
}
