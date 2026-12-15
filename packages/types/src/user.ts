import type { SubscriptionTier } from "./catalog";

export interface User {
  id: string;
  clerkId: string;
  email: string;
  name?: string;
  tier: SubscriptionTier;
  generationsUsed: number;
  generationsLimit: number;
  downloadsUsed: number;
  downloadsResetAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  templateId: string;
  theme: Record<string, string>;
  productCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export const TIER_LIMITS: Record<
  SubscriptionTier,
  { products: number; downloadsPerMonth: number; generationsPerMonth: number; formats: string[] }
> = {
  free: {
    products: 30,
    downloadsPerMonth: 5,
    generationsPerMonth: 100,
    formats: ["pdf"],
  },
  starter: {
    products: 100,
    downloadsPerMonth: 50,
    generationsPerMonth: 1000,
    formats: ["pdf", "pptx"],
  },
  pro: {
    products: 500,
    downloadsPerMonth: Infinity,
    generationsPerMonth: Infinity,
    formats: ["pdf", "pptx", "google-slides"],
  },
  agency: {
    products: Infinity,
    downloadsPerMonth: Infinity,
    generationsPerMonth: Infinity,
    formats: ["pdf", "pptx", "google-slides"],
  },
};
