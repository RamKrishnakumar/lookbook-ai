export interface Product {
  id: string;
  name: string;
  price: number;
  currency: string;
  description: string;
  imageUrl: string;
  sku?: string;
  category?: string;
  collection?: string;
  productUrl?: string;
  variants?: ProductVariant[];
  metadata?: Record<string, string>;
}

export interface ProductVariant {
  id: string;
  name: string;
  price?: number;
  imageUrl?: string;
  attributes: Record<string, string>;
}

export interface Collection {
  id: string;
  name: string;
  description?: string;
  products: Product[];
}

export interface Catalog {
  id: string;
  name: string;
  brand?: string;
  collections: Collection[];
  products: Product[];
}

export type TemplateId = "editorial" | "sable" | "stillhouse" | "formindex" | "fieldnotes";

export type OutputFormat = "pdf" | "pptx" | "google-slides";

export type Orientation = "portrait" | "landscape";

export interface ThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  text: string;
  cardBackground: string;
}

export interface TemplateConfig {
  id: TemplateId;
  name: string;
  description: string;
  orientation: Orientation;
  productsPerPage: number;
  thumbnail?: string;
  tierRequired: SubscriptionTier;
}

export type SubscriptionTier = "free" | "starter" | "pro" | "agency";

export const THEME_PRESETS: Record<string, ThemeColors> = {
  warm: {
    primary: "#8B4513",
    secondary: "#D2691E",
    accent: "#DAA520",
    background: "#FFF8F0",
    text: "#2C1810",
    cardBackground: "#FFF5E6",
  },
  cool: {
    primary: "#2C3E50",
    secondary: "#34495E",
    accent: "#3498DB",
    background: "#F0F4F8",
    text: "#1A202C",
    cardBackground: "#FFFFFF",
  },
  minimal: {
    primary: "#1A1A1A",
    secondary: "#4A4A4A",
    accent: "#888888",
    background: "#FFFFFF",
    text: "#1A1A1A",
    cardBackground: "#F5F5F5",
  },
  luxury: {
    primary: "#1C1C1C",
    secondary: "#C9A96E",
    accent: "#DAA520",
    background: "#0A0A0A",
    text: "#F5F5F5",
    cardBackground: "#1C1C1C",
  },
  glass: {
    primary: "#FFFFFF",
    secondary: "#E0E0E0",
    accent: "#B8A9FF",
    background: "#1A1A2E",
    text: "#FFFFFF",
    cardBackground: "glass",
  },
};
