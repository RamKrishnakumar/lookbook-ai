import { Queue, Worker, type Job } from "bullmq";
import type IORedis from "ioredis";
import type { GenerationRequest } from "@lookbook-ai/types";

export const QUEUE_NAME = "lookbook-generation";

export function createGenerationQueue(connection: IORedis) {
  return new Queue<GenerationRequest>(QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 50 },
    },
  });
}

export function createGenerationWorker(
  connection: IORedis,
  processor: (job: Job<GenerationRequest>) => Promise<void>,
  concurrency: number = 2,
) {
  return new Worker<GenerationRequest>(QUEUE_NAME, processor, {
    connection,
    concurrency,
  });
}
