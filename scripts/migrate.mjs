import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import {syncAdmins} from './sync-admins.mjs';
import { connect } from './db-connection.mjs';
let client;
try {
  client = connect();
  await client`select pg_advisory_lock(736421905)`;
  const [state] = await client`select to_regclass('public.profiles') is not null as existing, to_regclass('drizzle.__drizzle_migrations') is not null as journal`;
  if (state.existing) {
    if (!state.journal) throw new Error('Existing V6 schema detected. Stop: do not replay initial migration. Use a new project or arrange a verified baseline.');
    const [row] = await client`select count(*)::int as n from drizzle.__drizzle_migrations`;
    if (!row.n) throw new Error('Existing schema without recorded migrations. Manual baseline review required.');
  }
  await migrate(drizzle(client), { migrationsFolder: './drizzle', migrationsSchema:'drizzle', migrationsTable:'__drizzle_migrations' });
  await syncAdmins(client);
  console.log('Database migrations completed.');
} catch (error) { console.error('Migration failed:', error.message); process.exitCode=1; }
finally { if (client) await client.end({timeout:5}); }
