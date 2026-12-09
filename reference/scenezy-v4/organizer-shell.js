document.body.classList.add('dashboard-shell');
const originalOrganizerGo=go;
let organizerTab='overview';
const organizerShell=installDashboardShell('organizer',{
 defaultTab:'overview',activeTab:()=>organizerTab,validTab:p=>navs.some(n=>n[0]===p),
 show:p=>{organizerTab=p;originalOrganizerGo(p)},hide:()=>document.querySelectorAll('.main > .view').forEach(el=>el.hidden=true)
});
go=function(p){if(gate&&p!=='scan')return;organizerShell.leave(p)};
openFeature=function(p,extra={}){if(gate)return;closeSheet();const source=({Events:'events',Attendees:'sales',Finance:'sales',Team:'team',Onboarding:'team'})[p]||organizerTab;organizerShell.open(p,{org:owner,...extra},source)};
manage=function(i){let e=events[i];if(e)window.open(organizerShell.url('Events',{org:owner,event:e.id},'events'),'_blank','noopener');};
const requestedOrg=new URLSearchParams(location.search).get('org');if(requestedOrg&&Scenezy.read().organizers.some(o=>o.id===requestedOrg)){owner=requestedOrg;ownerSelect.value=owner;renderEvents();renderMembers();}
organizerShell.mount();
