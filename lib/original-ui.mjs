import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {legalFooter} from './policies.mjs';
const pages=new Set(['index','organizer','admin','event']);
export async function originalUI(name){if(!pages.has(name))return new Response('Not found',{status:404});let html=await readFile(join(process.cwd(),'ui-documents',name+'.html'),'utf8');if(name==='index'||name==='event')html=html.replace('</body>',legalFooter()+'</body>');return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}});}
