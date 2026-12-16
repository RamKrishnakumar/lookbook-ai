# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Conventional Commits](https://www.conventionalcommits.org/).

## [0.1.0] - 2026-12-16

### Features

- **bootstrap:** LookbookAI monorepo with full project structure (`1468541`)
- **api:** Wire all API routes to Supabase DB with real persistence (`3cf98e2`)
- **branding:** Add LookbookAI custom logo, replace Next.js favicon (`67b4417`)
- **theme:** Glass theme, portrait/landscape toggle on project page (`df93cde`)
- **template:** Complete editorial template redesign + in-page PDF preview (`4cc7f0d`)
- **crawler:** AI extraction, SPA handling, and DOM price detection (`7543485`)
- **db:** Catalog jobs tables, download limits, and productUrl column (`5a3e6ed`)
- **generator:** PPTX export, price/CTA toggles, and 4 new templates (`85ebf0a`)
- **types:** Switch billing from generations to downloads per month (`721f503`)
- **api:** Catalog crawl pipeline, temp file output, and download limits (`8510638`)
- **web:** Crawl UI, display toggles, PPTX export, and download tracking (`443f68b`)
- **infra:** SEO, GA4/AdSense slots, CI/CD pipeline, and updated branding (`e3ec240`)

### Fixes

- Image loading, price handling, brand info, cover/closing pages (`c326afb`)
- Glassmorphism product card, blank page, test image URLs (`5f9aecd`)
- Real frosted glass effect using filter:blur instead of backdrop-filter (`3f30b01`)
- Landscape orientation now works in PDF generation (`a3b2c53`)

### Chores

- Add .env.example with all required environment variables (`55d9a8e`)
