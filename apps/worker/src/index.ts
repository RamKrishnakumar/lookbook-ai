import IORedis from "ioredis";
import {
  createWorker,
  CRAWL_URL_QUEUE,
  FINALIZE_CATALOG_QUEUE,
  EXPORT_CATALOG_QUEUE,
  GENERATION_QUEUE,
} from "./queue";
import { processCrawlUrl } from "./jobs/crawl-url";
import { processFinalizeCatalog } from "./jobs/finalize-catalog";
import { processExportCatalog } from "./jobs/export-catalog";
import { processGenerationJob } from "./generate";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";
const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });

console.log(`[worker] connecting to Redis at ${REDIS_URL}`);

const crawlWorker = createWorker(CRAWL_URL_QUEUE, connection, processCrawlUrl, 3);
const finalizeWorker = createWorker(FINALIZE_CATALOG_QUEUE, connection, processFinalizeCatalog, 1);
const exportWorker = createWorker(EXPORT_CATALOG_QUEUE, connection, processExportCatalog, 1);
const generationWorker = createWorker(GENERATION_QUEUE, connection, processGenerationJob, 2);

const workers = {
  crawl: crawlWorker,
  finalize: finalizeWorker,
  export: exportWorker,
  generation: generationWorker,
};

for (const [name, worker] of Object.entries(workers)) {
  worker.on("completed", (job) =>
    console.log(`[${name}] job ${job.id} completed`),
  );
  worker.on("failed", (job, err) =>
    console.error(`[${name}] job ${job?.id} failed:`, err.message),
  );
  worker.on("error", (err) => console.error(`[${name}] error:`, err));
}

async function shutdown() {
  console.log("[worker] shutting down...");
  await Promise.all(Object.values(workers).map((w) => w.close()));
  await connection.quit();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

console.log("[worker] ready, waiting for jobs...");
