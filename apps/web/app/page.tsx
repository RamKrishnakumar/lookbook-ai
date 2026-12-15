import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LandingNav, LandingCta } from "@/components/landing-nav";
import {
  Globe,
  Upload,
  Palette,
  Zap,
  FileText,
  Download,
  CheckCircle,
} from "lucide-react";

const features = [
  {
    icon: Upload,
    title: "Upload Your Catalog",
    description: "JSON, CSV, or paste product data directly. Import from any source.",
  },
  {
    icon: Globe,
    title: "Crawl Any Website",
    description: "Paste a product URL. We extract images, names, prices automatically.",
  },
  {
    icon: Palette,
    title: "Pick Your Theme",
    description: "Warm, cool, minimal, luxury — or customize with your brand colors.",
  },
  {
    icon: Zap,
    title: "Generate in Seconds",
    description: "Professional magazine-style lookbook PDF in under 30 seconds.",
  },
  {
    icon: FileText,
    title: "Editable PPTX",
    description: "Download as PowerPoint. Edit text, swap images, make it yours.",
  },
  {
    icon: Download,
    title: "Multiple Formats",
    description: "PDF, PPTX, and Google Slides. Share anywhere.",
  },
];

const tiers = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    features: ["30 products", "All templates", "PDF only", "5 downloads/month", "Watermark"],
    cta: "Get Started Free",
    highlighted: false,
  },
  {
    name: "Starter",
    price: "$9",
    period: "/month",
    features: [
      "100 products",
      "All templates",
      "PDF + PPTX",
      "50 downloads/month",
      "No watermark",
    ],
    cta: "Start Free Trial",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$29",
    period: "/month",
    features: [
      "500 products",
      "All formats",
      "Google Slides",
      "Unlimited downloads",
      "API access",
      "Priority queue",
    ],
    cta: "Go Pro",
    highlighted: true,
  },
  {
    name: "Agency",
    price: "$79",
    period: "/month",
    features: [
      "Unlimited products",
      "White-label",
      "Bulk API",
      "Unlimited downloads",
      "Dedicated support",
    ],
    cta: "Contact Sales",
    highlighted: false,
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "LookbookAI",
  applicationCategory: "DesignApplication",
  operatingSystem: "Web",
  description:
    "Convert product catalogs into professional lookbook PDFs and presentations",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <Image src="/logo-icon.svg" alt="LookbookAI" width={28} height={28} />
            <span className="text-xl font-bold">LookbookAI</span>
          </div>
          <nav className="flex items-center gap-4">
            <Link href="#features" className="text-sm text-muted-foreground hover:text-foreground">
              Features
            </Link>
            <Link href="#pricing" className="text-sm text-muted-foreground hover:text-foreground">
              Pricing
            </Link>
            <LandingNav />
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-4 py-24 text-center">
        <Badge variant="secondary" className="mb-4">
          Turn any catalog into a magazine
        </Badge>
        <h1 className="mb-6 text-5xl font-bold tracking-tight">
          Professional Lookbooks
          <br />
          <span className="text-muted-foreground">in 30 Seconds</span>
        </h1>
        <p className="mx-auto mb-8 max-w-2xl text-lg text-muted-foreground">
          Upload your product catalog, pick a theme, and get a stunning
          magazine-style lookbook PDF. No design skills needed.
          Editable PPTX included.
        </p>
        <div className="flex justify-center gap-4">
          <LandingCta />
          <Link href="#features">
            <Button variant="outline" size="lg">See How It Works</Button>
          </Link>
        </div>
      </section>

      <section id="features" className="border-t border-border bg-muted/30 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="mb-12 text-center text-3xl font-bold">
            Everything you need
          </h2>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <Card key={feature.title} className="border-0 shadow-none bg-transparent">
                <CardHeader>
                  <feature.icon className="mb-2 h-8 w-8 text-primary" />
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="mb-4 text-center text-3xl font-bold">
            Simple Pricing
          </h2>
          <p className="mb-12 text-center text-muted-foreground">
            Start free. Upgrade when you need more.
          </p>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {tiers.map((tier) => (
              <Card
                key={tier.name}
                className={tier.highlighted ? "border-primary shadow-lg" : ""}
              >
                <CardHeader>
                  {tier.highlighted && (
                    <Badge className="mb-2 w-fit">Most Popular</Badge>
                  )}
                  <CardTitle>{tier.name}</CardTitle>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold">{tier.price}</span>
                    <span className="text-sm text-muted-foreground">
                      {tier.period}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2">
                    {tier.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-2 text-sm">
                        <CheckCircle className="h-4 w-4 text-green-500" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Link href="/sign-up" className="block">
                    <Button
                      className="w-full"
                      variant={tier.highlighted ? "default" : "outline"}
                    >
                      {tier.cta}
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border py-8">
        <div className="mx-auto max-w-6xl px-4 text-center text-sm text-muted-foreground">
          &copy; {new Date().getFullYear()} LookbookAI. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
