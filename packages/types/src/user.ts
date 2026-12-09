import type { SubscriptionTier } from "./catalog.js";

export interface User {
  id: string;
  clerkId: string;
  email: string;
  name?: string;
  tier: SubscriptionTier;
  generationsUsed: number;
  generationsLimit: number;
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
  { products: number; generationsPerMonth: number; formats: string[] }
> = {
  free: {
    products: 5,
    generationsPerMonth: 3,
    formats: ["pdf"],
  },
  starter: {
    products: 50,
    generationsPerMonth: 20,
    formats: ["pdf", "pptx"],
  },
  pro: {
    products: 200,
    generationsPerMonth: 100,
    formats: ["pdf", "pptx", "google-slides"],
  },
  agency: {
    products: Infinity,
    generationsPerMonth: 500,
    formats: ["pdf", "pptx", "google-slides"],
  },
};
