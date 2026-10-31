import { defineConfig } from 'drizzle-kit';
import './src/config/load-env.js';

// LOCAL_DB=<folder> pushes the schema into the embedded dev database instead of Neon.
export default defineConfig(
  process.env.LOCAL_DB
    ? {
        schema: './src/models/schema.ts',
        out: './drizzle',
        dialect: 'postgresql',
        driver: 'pglite',
        dbCredentials: { url: process.env.LOCAL_DB },
      }
    : {
        schema: './src/models/schema.ts',
        out: './drizzle',
        dialect: 'postgresql',
        dbCredentials: { url: process.env.DATABASE_URL! },
      }
);
