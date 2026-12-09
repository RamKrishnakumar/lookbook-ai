import IORedis from "ioredis";
import { createGenerationWorker } from "./queue.js";
import { processGenerationJob } from "./generate.js";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";
const CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY || "2", 10);

const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });

console.log(`[worker] connecting to Redis at ${REDIS_URL}`);
console.log(`[worker] concurrency: ${CONCURRENCY}`);

const worker = createGenerationWorker(connection, processGenerationJob, CONCURRENCY);

worker.on("completed", (job) => {
  console.log(`[worker] job ${job.id} completed`);
});

worker.on("failed", (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err.message);
});

worker.on("error", (err) => {
  console.error("[worker] error:", err);
});

process.on("SIGTERM", async () => {
  console.log("[worker] shutting down...");
  await worker.close();
  await connection.quit();
  process.exit(0);
});

process.on("SIGINT", async () => {
  console.log("[worker] shutting down...");
  await worker.close();
  await connection.quit();
  process.exit(0);
});

console.log("[worker] ready, waiting for jobs...");
