import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { GenerationRequest } from "@lookbook-ai/types";

const QUEUE_NAME = "lookbook-generation";

let connection: IORedis | null = null;
let queue: Queue<GenerationRequest> | null = null;

function getConnection() {
  if (!connection) {
    const url = process.env.REDIS_URL;
    if (!url) return null;
    connection = new IORedis(url, {
      maxRetriesPerRequest: null,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 1000, 5000);
      },
      lazyConnect: true,
    });
    connection.on("error", () => {});
  }
  return connection;
}

export function getGenerationQueue() {
  if (!queue) {
    const conn = getConnection();
    if (!conn) return null;
    queue = new Queue<GenerationRequest>(QUEUE_NAME, { connection: conn });
  }
  return queue;
}
