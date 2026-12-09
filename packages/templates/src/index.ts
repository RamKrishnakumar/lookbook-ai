import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { TemplateConfig } from "@lookbook-ai/types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const TEMPLATES: Record<string, TemplateConfig> = {
  editorial: {
    id: "editorial",
    name: "Editorial",
    description:
      "Magazine-style layout with two-card design, blurred backgrounds, and serif typography",
    orientation: "portrait",
    productsPerPage: 2,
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
