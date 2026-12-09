import type {
  OutputFormat,
  TemplateId,
  ThemeColors,
  Orientation,
} from "./catalog";

export type JobStatus =
  | "pending"
  | "processing"
  | "optimizing-images"
  | "rendering"
  | "completed"
  | "failed";

export interface GenerationJob {
  id: string;
  projectId: string;
  userId: string;
  templateId: TemplateId;
  format: OutputFormat;
  orientation: Orientation;
  theme: ThemeColors;
  watermark: boolean;
  status: JobStatus;
  progress: number;
  outputUrl?: string;
  fileSize?: number;
  pageCount?: number;
  errorMessage?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

export interface GenerationRequest {
  projectId: string;
  userId: string;
  templateId: TemplateId;
  format: OutputFormat;
  orientation: Orientation;
  theme: ThemeColors;
  watermark: boolean;
}

export interface GenerationResult {
  jobId: string;
  outputUrl: string;
  fileSize: number;
  pageCount: number;
  duration: number;
}
