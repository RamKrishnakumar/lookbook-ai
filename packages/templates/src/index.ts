import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { TemplateConfig } from "@lookbook-ai/types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const TEMPLATES: Record<string, TemplateConfig> = {
  editorial: {
    id: "editorial",
    name: "Editorial",
    description: "Magazine-style split layout with serif typography and brand header",
    orientation: "portrait",
    productsPerPage: 1,
    tierRequired: "free",
  },
  sable: {
    id: "sable",
    name: "Sable",
    description: "Luxury lookbook with thin rules, decorative numbers, and product details CTA",
    orientation: "portrait",
    productsPerPage: 1,
    tierRequired: "free",
  },
  stillhouse: {
    id: "stillhouse",
    name: "Still House",
    description: "Clean editorial with large imagery, italic accents, and material specs footer",
    orientation: "portrait",
    productsPerPage: 1,
    tierRequired: "free",
  },
  formindex: {
    id: "formindex",
    name: "Form Index",
    description: "Dark bold layout with heavy sans-serif type and gold accent pricing",
    orientation: "portrait",
    productsPerPage: 1,
    tierRequired: "free",
  },
  fieldnotes: {
    id: "fieldnotes",
    name: "Fieldnotes",
    description: "Full-bleed hero image with floating info card and pill badges",
    orientation: "portrait",
    productsPerPage: 1,
    tierRequired: "free",
  },
};

export async function loadTemplate(templateId: string): Promise<string> {
  const templateDir = path.resolve(__dirname, "..", templateId);
  const templatePath = path.join(templateDir, "template.html");
  return readFile(templatePath, "utf-8");
}

export function getTemplateConfig(
  templateId: string,
): TemplateConfig | undefined {
  return TEMPLATES[templateId];
}

export function listTemplates(): TemplateConfig[] {
  return Object.values(TEMPLATES);
}
