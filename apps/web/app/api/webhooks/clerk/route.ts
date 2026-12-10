import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq } from "drizzle-orm";

export async function POST(request: Request) {
  const payload = await request.json();
  const eventType = payload.type;

  switch (eventType) {
    case "user.created": {
      const { id, email_addresses, first_name, last_name } = payload.data;
      const email = email_addresses?.[0]?.email_address || "unknown@placeholder.com";
      const name = [first_name, last_name].filter(Boolean).join(" ") || null;

      await db
        .insert(schema.users)
        .values({
          clerkId: id,
          email,
          name,
          tier: "free",
          generationsUsed: 0,
          generationsLimit: 3,
        })
        .onConflictDoNothing();

      break;
    }

    case "user.updated": {
      const { id, email_addresses, first_name, last_name } = payload.data;
      const email = email_addresses?.[0]?.email_address;
      const name = [first_name, last_name].filter(Boolean).join(" ") || null;

      if (email) {
        await db
          .update(schema.users)
          .set({ email, name, updatedAt: new Date() })
          .where(eq(schema.users.clerkId, id));
      }
      break;
    }

    case "user.deleted": {
      const { id } = payload.data;
      await db.delete(schema.users).where(eq(schema.users.clerkId, id));
      break;
    }
  }

  return NextResponse.json({ received: true });
}
