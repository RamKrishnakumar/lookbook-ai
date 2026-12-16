# LookbookAI

> Turn any product catalog into a professional lookbook — in 30 seconds.

LookbookAI is a SaaS application that converts product catalogs into stunning magazine-style lookbook PDFs and presentations. Built for D2C brands, boutiques, and agencies who need professional product showcases without design skills.

![LookbookAI](apps/web/public/og-image.png)

## Features

- **AI-Powered Crawling** — Paste any catalog URL. AI extracts product names, images, prices, and descriptions automatically.
- **5 Premium Templates** — Editorial, Sable, Still House, Form Index, and Fieldnotes — each with unique typography and layout.
- **Multiple Export Formats** — Generate PDF (portrait/landscape) or PPTX (Google Slides compatible).
- **Display Controls** — Toggle price visibility and product detail CTA buttons per lookbook.
- **Theme System** — Warm, cool, minimal, luxury, midnight, glass (frosted) — or customize with brand colors.
- **Brand Customization** — Add brand name, logo, contact details, and website links.
- **Download Limits** — Tiered billing based on downloads, not generations. Preview unlimited, pay for downloads.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | Next.js 16 (App Router, Turbopack) |
| **Auth** | Clerk v7 |
| **Database** | Supabase PostgreSQL + Drizzle ORM |
| **PDF Generation** | Puppeteer (headless Chrome) |
| **PPTX Generation** | pptxgenjs |
| **AI Extraction** | Google Gemini Flash (gemini-2.0-flash) |
| **Styling** | Tailwind CSS v4 |
| **Monorepo** | Turborepo + npm workspaces |
| **CI/CD** | GitHub Actions + Vercel |

## Project Structure

```
lookbook-ai/
├── apps/
│   ├── web/          # Next.js frontend + API routes
│   └── worker/       # Background job processor (BullMQ)
├── packages/
│   ├── types/        # Shared TypeScript types
│   ├── db/           # Drizzle ORM schema + migrations
│   ├── crawler/      # AI-powered product extraction
│   ├── generator/    # PDF + PPTX generation engine
│   └── templates/    # 5 HTML lookbook templates
└── .github/
    └── workflows/    # CI + deploy pipelines
```

## Getting Started

### Prerequisites

- Node.js >= 20
- npm >= 11
- A Supabase project (PostgreSQL)
- Clerk account (authentication)
- Google Gemini API key (for AI crawling)

### Setup

```bash
# Clone and install
git clone https://github.com/RamKrishnakumar/lookbook-ai.git
cd lookbook-ai
npm install

# Configure environment
cp apps/web/.env.example apps/web/.env.local
# Edit .env.local with your keys

# Run database migrations
# Execute SQL files in packages/db/migrations/ in order via Supabase SQL editor

# Start development
npm run dev
```

### Environment Variables

See [apps/web/.env.example](apps/web/.env.example) for all required variables:

- `DATABASE_URL` — Supabase PostgreSQL connection string
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` — Clerk auth
- `GEMINI_API_KEY` — Google Gemini for AI extraction
- `NEXT_PUBLIC_GA_ID` — Google Analytics 4 (optional)
- `NEXT_PUBLIC_ADSENSE_ID` — Google AdSense (optional)

## Tier Limits

| Tier | Products | Downloads/month | Formats | Watermark |
|------|----------|----------------|---------|-----------|
| Free | 30 | 5 | PDF | Yes |
| Starter | 100 | 50 | PDF, PPTX | No |
| Pro | 500 | Unlimited | All | No |
| Agency | Unlimited | Unlimited | All | No |

## Templates

| Template | Style |
|----------|-------|
| **Editorial** | Split layout, brand header, elegant serif typography |
| **Sable** | Luxury feel, thin rules, decorative page numbers |
| **Still House** | Clean editorial, italic accents, minimal borders |
| **Form Index** | Bold dark backgrounds, sans-serif, gold price highlights |
| **Fieldnotes** | Full-bleed hero images, floating info card overlay |

## CI/CD Pipeline

| Workflow | Trigger | Action |
|----------|---------|--------|
| `ci.yml` | Push + PR | Lint, type-check, build, security audit |
| `deploy-web.yml` | Push to main/staging | Vercel deploy (prod or staging) |
| `deploy-worker.yml` | Push to main/staging | Worker deploy (Railway) |
| `pr-preview.yml` | PR open/update | Vercel preview + PR comment |

## Development

```bash
# Type check all packages
npm run type-check

# Lint
npm run lint

# Build all
npm run build

# Dev server (web + worker)
npm run dev
```

## License

Private — All rights reserved.
