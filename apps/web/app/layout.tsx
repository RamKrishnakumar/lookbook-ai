import type { Metadata } from "next";
import Script from "next/script";
import { ClerkProvider } from "@clerk/nextjs";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://lookbookai.com"),
  title: {
    default: "LookbookAI — Professional Lookbooks in Seconds",
    template: "%s | LookbookAI",
  },
  description:
    "Convert product catalogs into stunning magazine-style lookbook PDFs and presentations. AI-powered extraction, 5 premium templates, instant generation. Perfect for D2C brands, boutiques, and agencies.",
  keywords: [
    "lookbook generator",
    "product catalog PDF",
    "lookbook maker",
    "D2C catalog",
    "product presentation",
    "PPTX lookbook",
    "AI catalog",
    "brand lookbook",
    "fashion lookbook",
    "product lookbook",
  ],
  authors: [{ name: "LookbookAI" }],
  creator: "LookbookAI",
  openGraph: {
    title: "LookbookAI — Professional Lookbooks in Seconds",
    description:
      "Convert product catalogs into stunning lookbook PDFs and presentations. AI-powered, 5 templates, instant generation.",
    siteName: "LookbookAI",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "LookbookAI - Professional Lookbooks in Seconds",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "LookbookAI — Professional Lookbooks in Seconds",
    description:
      "Convert product catalogs into stunning lookbook PDFs and presentations. AI-powered, instant generation.",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const hasClerk = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_");
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  const adsenseId = process.env.NEXT_PUBLIC_ADSENSE_ID;

  const content = (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {gaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gaId}');`}
            </Script>
          </>
        )}
        {adsenseId && (
          <Script
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseId}`}
            strategy="afterInteractive"
            crossOrigin="anonymous"
          />
        )}
        {children}
      </body>
    </html>
  );

  if (hasClerk) {
    return <ClerkProvider>{content}</ClerkProvider>;
  }

  return content;
}
