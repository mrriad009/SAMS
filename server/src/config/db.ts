import './load-env.js';
import { drizzle } from 'drizzle-orm/neon-http';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import * as schema from '../models/schema.js';

// Development only: LOCAL_DB=<folder> runs against an embedded Postgres (PGlite) instead of Neon,
// so the app can be exercised without touching a real database.
async function connect(): Promise<NeonHttpDatabase<typeof schema>> {
  const local = process.env.LOCAL_DB;
  if (local && process.env.NODE_ENV !== 'production') {
    const [{ PGlite }, { drizzle: drizzleLocal }] = await Promise.all([
      import('@electric-sql/pglite'),
      import('drizzle-orm/pglite'),
    ]);
    return drizzleLocal(new PGlite(local), { schema }) as unknown as NeonHttpDatabase<typeof schema>;
  }
  return drizzle(neon(process.env.DATABASE_URL!), { schema });
}

export const db = await connect();

export type Database = typeof db;
