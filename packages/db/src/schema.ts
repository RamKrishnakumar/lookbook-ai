import {
  pgTable,
  text,
  timestamp,
  integer,
  jsonb,
  uuid,
  varchar,
  bigint,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";

export const tierEnum = pgEnum("tier", [
  "free",
  "starter",
  "pro",
  "agency",
]);

export const jobStatusEnum = pgEnum("job_status", [
  "pending",
  "processing",
  "optimizing-images",
  "rendering",
  "completed",
  "failed",
]);

export const outputFormatEnum = pgEnum("output_format", [
  "pdf",
  "pptx",
  "google-slides",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkId: varchar("clerk_id", { length: 255 }).notNull().unique(),
  email: varchar("email", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }),
  tier: tierEnum("tier").notNull().default("free"),
  generationsUsed: integer("generations_used").notNull().default(0),
  generationsLimit: integer("generations_limit").notNull().default(3),
  downloadsUsed: integer("downloads_used").notNull().default(0),
  downloadsResetAt: timestamp("downloads_reset_at").notNull().defaultNow(),
  stripeCustomerId: varchar("stripe_customer_id", { length: 255 }),
  stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  brandName: varchar("brand_name", { length: 255 }),
  websiteUrl: varchar("website_url", { length: 500 }),
  catalogUrl: varchar("catalog_url", { length: 500 }),
  contactEmail: varchar("contact_email", { length: 255 }),
  contactPhone: varchar("contact_phone", { length: 50 }),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  templateId: varchar("template_id", { length: 50 }).notNull().default("editorial"),
  orientation: varchar("orientation", { length: 20 }).notNull().default("portrait"),
  theme: jsonb("theme").notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 500 }).notNull(),
  price: integer("price").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull(),
  sku: varchar("sku", { length: 100 }),
  category: varchar("category", { length: 255 }),
  collection: varchar("collection", { length: 255 }),
  productUrl: text("product_url"),
  metadata: jsonb("metadata").default({}),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const generations = pgTable("generations", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  format: outputFormatEnum("format").notNull(),
  status: jobStatusEnum("status").notNull().default("pending"),
  progress: integer("progress").notNull().default(0),
  outputUrl: text("output_url"),
  fileSize: bigint("file_size", { mode: "number" }),
  pageCount: integer("page_count"),
  watermark: boolean("watermark").notNull().default(true),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
});

export const templates = pgTable("templates", {
  id: varchar("id", { length: 50 }).primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description").notNull(),
  thumbnail: text("thumbnail"),
  tierRequired: tierEnum("tier_required").notNull().default("free"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---- Catalog crawl job tables ----

export const catalogJobStatusEnum = pgEnum("catalog_job_status", [
  "pending",
  "crawling",
  "finalizing",
  "exporting",
  "completed",
  "failed",
]);

export const urlStatusEnum = pgEnum("url_status", [
  "queued",
  "crawling",
  "completed",
  "failed",
]);

export const catalogJobs = pgTable("catalog_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  status: catalogJobStatusEnum("status").notNull().default("pending"),
  totalUrls: integer("total_urls").notNull().default(0),
  completedUrls: integer("completed_urls").notNull().default(0),
  failedUrls: integer("failed_urls").notNull().default(0),
  totalProducts: integer("total_products").notNull().default(0),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
});

export const catalogJobUrls = pgTable("catalog_job_urls", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id")
    .notNull()
    .references(() => catalogJobs.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  categoryLabel: varchar("category_label", { length: 255 }),
  status: urlStatusEnum("status").notNull().default("queued"),
  extractionMethod: varchar("extraction_method", { length: 50 }),
  productsFound: integer("products_found").notNull().default(0),
  retryCount: integer("retry_count").notNull().default(0),
  maxRetries: integer("max_retries").notNull().default(3),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
});

export const catalogProducts = pgTable("catalog_products", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id")
    .notNull()
    .references(() => catalogJobs.id, { onDelete: "cascade" }),
  jobUrlId: uuid("job_url_id").references(() => catalogJobUrls.id, {
    onDelete: "set null",
  }),
  dedupKey: varchar("dedup_key", { length: 500 }).notNull(),
  name: varchar("name", { length: 500 }).notNull(),
  price: integer("price"),
  currency: varchar("currency", { length: 3 }).default("USD"),
  description: text("description").default(""),
  imageUrl: text("image_url"),
  optimizedImageUrl: text("optimized_image_url"),
  sku: varchar("sku", { length: 100 }),
  category: varchar("category", { length: 255 }),
  subcategory: varchar("subcategory", { length: 255 }),
  collection: varchar("collection", { length: 255 }),
  productUrl: text("product_url"),
  metadata: jsonb("metadata").default({}),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // Dedup enforced in application layer via ON CONFLICT (job_id, dedup_key)
});
