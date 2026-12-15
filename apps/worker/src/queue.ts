import { Queue, Worker, type Job } from "bullmq";
import type IORedis from "ioredis";

export const GENERATION_QUEUE = "lookbook-generation";
export const CRAWL_URL_QUEUE = "crawl-url";
export const FINALIZE_CATALOG_QUEUE = "finalize-catalog";
export const EXPORT_CATALOG_QUEUE = "export-catalog";

export function createQueue<T>(name: string, connection: IORedis) {
  return new Queue<T>(name, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 50 },
    },
  });
}

export function createWorker<T>(
  name: string,
  connection: IORedis,
  processor: (job: Job<T>) => Promise<void>,
  concurrency: number = 2,
) {
  return new Worker<T>(name, processor, { connection, concurrency });
}
