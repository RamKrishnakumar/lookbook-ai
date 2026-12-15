import type { Job } from "bullmq";

export interface ExportCatalogJobData {
  catalogJobId: string;
  projectId: string;
  format: "pdf" | "pptx";
}

export async function processExportCatalog(
  job: Job<ExportCatalogJobData>,
): Promise<void> {
  const { catalogJobId, projectId, format } = job.data;
  console.log(
    `[export] Received export job: catalogJob=${catalogJobId} project=${projectId} format=${format}`,
  );
  // TODO: image optimization via sharp → R2 upload → Puppeteer PDF / pptxgenjs PPTX
}
