import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/original-ui/gate-scanner.js',import.meta.url),'utf8');
function scanner(options={}){
  let stopped=0;const listeners={};
  const node=()=>({hidden:false,disabled:false,readyState:2,value:'',textContent:'',classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},insertAdjacentHTML(){},closest:()=>node(),pause(){},play:async()=>{},focus(){},scrollIntoView(){}});
  const elements={};const get=id=>elements[id]??=(node());
  const window={isSecureContext:options.secure!==false,addEventListener:(name,fn)=>listeners[name]=fn};
  const Detector=class {static async getSupportedFormats(){return ['qr_code'];}async detect(){return [{rawValue:'test-ticket'}];}};
  if(!options.unsupported)window.BarcodeDetector=Detector;
  let tick;
  const context=vm.createContext({window,BarcodeDetector:Detector,navigator:{mediaDevices:{getUserMedia:async()=>{
    if(options.denied)throw Object.assign(Error('Denied'),{name:'NotAllowedError'});
    return {getTracks:()=>[{stop:()=>stopped++}]};
  }}},document:{getElementById:id=>id==='spGateCamera'&&!options.mounted?null:get(id),querySelector:()=>node(),querySelectorAll:()=>[],addEventListener:(name,fn)=>listeners[name]=fn},
    requestAnimationFrame:fn=>{tick=fn;return 1;},cancelAnimationFrame:()=>{tick=null;}
  });
  vm.runInContext(source,context);const api=window.ScenezyGate;
  api.mount({getEvent:()=>options.noEvent?null:'event',verify:async code=>{options.captured?.push(code);return true;}});
  return {api,elements,get,listeners,tick:()=>tick?.(),stopped:()=>stopped};
}
test('scanner requires an event selection',async()=>{const s=scanner({noEvent:true});await s.api.start();assert.match(s.get('spCameraStatus').textContent,/Select an event/);});
test('scanner requires secure browser context',async()=>{const s=scanner({secure:false});await s.api.start();assert.match(s.get('spCameraStatus').textContent,/HTTPS/);});
test('unsupported scanner provides manual-entry fallback',async()=>{const s=scanner({unsupported:true});await s.api.start();assert.match(s.get('spCameraStatus').textContent,/not supported/);});
test('denied camera permission gives actionable fallback',async()=>{const s=scanner({denied:true});await s.api.start();assert.match(s.get('spCameraStatus').textContent,/permission denied/);});
test('scanner verifies a detected code and releases camera stream',async()=>{
  const captured=[];const s=scanner({captured,mounted:true});await s.api.start();await s.tick();
  assert.deepEqual(captured,['test-ticket']);assert.equal(s.get('ticketInput').value,'test-ticket');assert.equal(s.stopped(),1);assert.match(s.get('spCameraStatus').textContent,/Entry approved/);
});
test('leaving scanner page releases camera stream',async()=>{const s=scanner({mounted:true});await s.api.start();assert.match(s.get('spCameraStatus').textContent,/Camera active/);assert.equal(s.stopped(),0);s.listeners.pagehide();assert.equal(s.stopped(),1);});
