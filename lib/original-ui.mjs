import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const pages=new Set(['index','organizer','admin','event']);
export async function originalUI(name){if(!pages.has(name))return new Response('Not found',{status:404});const html=await readFile(join(process.cwd(),'ui-documents',name+'.html'),'utf8');return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}});}
