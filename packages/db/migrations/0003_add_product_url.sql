-- Add product_url column to products table for linking back to source product page
ALTER TABLE products ADD COLUMN IF NOT EXISTS product_url TEXT;
