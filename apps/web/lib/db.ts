import { createDb } from "@lookbook-ai/db";

let _db: ReturnType<typeof createDb> | null = null;

export const db = new Proxy({} as ReturnType<typeof createDb>, {
  get(_target, prop) {
    if (!_db) {
      const url = process.env.DATABASE_URL;
      if (!url) {
        throw new Error("DATABASE_URL environment variable is required");
      }
      _db = createDb(url);
    }
    return (_db as unknown as Record<string | symbol, unknown>)[prop];
  },
});
