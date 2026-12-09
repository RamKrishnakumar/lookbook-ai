import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const payload = await request.json();
  const eventType = payload.type;

  switch (eventType) {
    case "user.created": {
      const { id, email_addresses, first_name, last_name } = payload.data;
      const email = email_addresses?.[0]?.email_address;
      const name = [first_name, last_name].filter(Boolean).join(" ");

      // In production, insert into DB:
      // await db.insert(schema.users).values({
      //   clerkId: id,
      //   email,
      //   name: name || null,
      //   tier: "free",
      //   generationsUsed: 0,
      //   generationsLimit: 3,
      // });

      console.log(`[webhook] user.created: ${email} (${id})`);
      break;
    }

    case "user.deleted": {
      const { id } = payload.data;
      // In production, soft delete or cascade
      console.log(`[webhook] user.deleted: ${id}`);
      break;
    }
  }

  return NextResponse.json({ received: true });
}
