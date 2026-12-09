import { createDb } from "@lookbook-ai/db";

function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL environment variable is required");
  }
  return createDb(url);
}

export const db = getDb();
