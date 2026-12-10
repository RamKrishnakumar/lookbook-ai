import { auth } from "@clerk/nextjs/server";
import { db } from "./db";
import { schema } from "@lookbook-ai/db";
import { eq } from "drizzle-orm";

export async function getCurrentUser() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return null;
  }

  const existing = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.clerkId, clerkId))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  const inserted = await db
    .insert(schema.users)
    .values({
      clerkId,
      email: "unknown@placeholder.com",
      tier: "free",
      generationsUsed: 0,
      generationsLimit: 3,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length > 0) {
    return inserted[0];
  }

  const refetch = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.clerkId, clerkId))
    .limit(1);

  return refetch[0] ?? null;
}
