import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq, desc } from "drizzle-orm";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const projects = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.userId, user.id))
    .orderBy(desc(schema.projects.createdAt));

  return NextResponse.json(projects);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { name, brandName, websiteUrl, catalogUrl, contactEmail, contactPhone, currency, orientation } = body;

  if (!name || typeof name !== "string") {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const [project] = await db
    .insert(schema.projects)
    .values({
      userId: user.id,
      name,
      brandName: brandName || null,
      websiteUrl: websiteUrl || null,
      catalogUrl: catalogUrl || null,
      contactEmail: contactEmail || null,
      contactPhone: contactPhone || null,
      currency: currency || "USD",
      templateId: "editorial",
      orientation: orientation || "portrait",
      theme: {},
    })
    .returning();

  return NextResponse.json(project);
}
