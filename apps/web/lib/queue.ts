import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { GenerationRequest } from "@lookbook-ai/types";

const QUEUE_NAME = "lookbook-generation";

let connection: IORedis | null = null;
let queue: Queue<GenerationRequest> | null = null;

function getConnection() {
  if (!connection) {
    const url = process.env.REDIS_URL || "redis://localhost:6379";
    connection = new IORedis(url, { maxRetriesPerRequest: null });
  }
  return connection;
}

export function getGenerationQueue() {
  if (!queue) {
    queue = new Queue<GenerationRequest>(QUEUE_NAME, {
      connection: getConnection(),
    });
  }
  return queue;
}
