import { config } from 'dotenv';
import postgres from 'postgres';
import {fileURLToPath} from 'node:url';
config({path: fileURLToPath(new URL('../.env.local',import.meta.url))});
export function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Set DATABASE_URL in .env.local (Supabase session pooler or direct connection).');
  const parsed = new URL(url);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || parsed.port === '6543') throw new Error('Use a direct or session pooler PostgreSQL connection, not transaction pooler.');
  return postgres(url, {max:1, ssl:'require', prepare:false, connect_timeout:15});
}
