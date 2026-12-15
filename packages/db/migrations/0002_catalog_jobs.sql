-- Catalog job enums
DO $$ BEGIN
  CREATE TYPE catalog_job_status AS ENUM ('pending','crawling','finalizing','exporting','completed','failed');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE url_status AS ENUM ('queued','crawling','completed','failed');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Catalog jobs table
CREATE TABLE IF NOT EXISTS catalog_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status catalog_job_status NOT NULL DEFAULT 'pending',
  total_urls INTEGER NOT NULL DEFAULT 0,
  completed_urls INTEGER NOT NULL DEFAULT 0,
  failed_urls INTEGER NOT NULL DEFAULT 0,
  total_products INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Per-URL tracking
CREATE TABLE IF NOT EXISTS catalog_job_urls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES catalog_jobs(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  category_label VARCHAR(255),
  status url_status NOT NULL DEFAULT 'queued',
  extraction_method VARCHAR(50),
  products_found INTEGER NOT NULL DEFAULT 0,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Extracted products with dedup
CREATE TABLE IF NOT EXISTS catalog_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES catalog_jobs(id) ON DELETE CASCADE,
  job_url_id UUID REFERENCES catalog_job_urls(id) ON DELETE SET NULL,
  dedup_key VARCHAR(500) NOT NULL,
  name VARCHAR(500) NOT NULL,
  price INTEGER,
  currency VARCHAR(3) DEFAULT 'USD',
  description TEXT DEFAULT '',
  image_url TEXT,
  optimized_image_url TEXT,
  sku VARCHAR(100),
  category VARCHAR(255),
  subcategory VARCHAR(255),
  collection VARCHAR(255),
  product_url TEXT,
  metadata JSONB DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(job_id, dedup_key)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_catalog_jobs_project ON catalog_jobs(project_id);
CREATE INDEX IF NOT EXISTS idx_catalog_jobs_user ON catalog_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_catalog_job_urls_job ON catalog_job_urls(job_id);
CREATE INDEX IF NOT EXISTS idx_catalog_products_job ON catalog_products(job_id);
