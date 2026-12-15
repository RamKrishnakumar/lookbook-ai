import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq } from "drizzle-orm";
import { TIER_LIMITS } from "@lookbook-ai/types";
import type { SubscriptionTier } from "@lookbook-ai/types";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tierLimits = TIER_LIMITS[user.tier as SubscriptionTier];
  let downloadsUsed = user.downloadsUsed ?? 0;

  const resetAt = user.downloadsResetAt ? new Date(user.downloadsResetAt) : new Date(0);
  const now = new Date();

  if (now.getTime() - resetAt.getTime() > THIRTY_DAYS_MS) {
    await db
      .update(schema.users)
      .set({ downloadsUsed: 0, downloadsResetAt: now })
      .where(eq(schema.users.id, user.id));
    downloadsUsed = 0;
  }

  return NextResponse.json({
    tier: user.tier,
    downloads: {
      used: downloadsUsed,
      limit: tierLimits.downloadsPerMonth,
      remaining: tierLimits.downloadsPerMonth === Infinity
        ? Infinity
        : Math.max(0, tierLimits.downloadsPerMonth - downloadsUsed),
    },
    products: {
      limit: tierLimits.products,
    },
    formats: tierLimits.formats,
  });
}
