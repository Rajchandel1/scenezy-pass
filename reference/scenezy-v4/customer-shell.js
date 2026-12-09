document.body.classList.add('dashboard-shell');
const originalCustomerGo=go;
const customerShell=installDashboardShell('customer',{
 defaultTab:'home',activeTab:()=>page,validTab:p=>nav.some(n=>n[0]===p),
 show:p=>{originalCustomerGo(p)},hide:()=>document.querySelectorAll('.main > .page').forEach(el=>el.classList.remove('active'))
});
go=function(p){customerShell.leave(p)};
openFeature=function(p,extra={}){close();let source=page;if(p==='My passes')source='tickets';else if(['Support','Privacy & account','Rewards','Weekend planner','Squad booking','Profile'].includes(p))source='profile';customerShell.open(p,extra,source);};
detail=function(id){syncCustomer();let e=events.find(x=>x.id===id);if(e?.available)openFeature('Discover',{event:e.sharedId});else toast('Event unavailable');};
customerShell.mount();
