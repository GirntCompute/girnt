import { createWorkerApp } from "./app";
import { ComputeOrchestrator } from "./compute/orchestrator";
import { getRepository } from "./services/repository";
import type { QueueMessageBody, WorkerEnv } from "./types";

const app = createWorkerApp();

export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

export interface MessageBatchLike<T> {
  messages: Array<{
    id: string;
    body: T;
    ack(): void;
    retry(): void;
  }>;
}

export async function processComputeQueueBatch(
  batch: MessageBatchLike<QueueMessageBody>,
  env: WorkerEnv
): Promise<void> {
  const repo = getRepository(env);
  const orchestrator = new ComputeOrchestrator(env, repo);

  for (const msg of batch.messages) {
    try {
      if (msg.body?.jobId) {
        await orchestrator.processQueuedJob(msg.body.jobId);
      }
      msg.ack();
    } catch {
      /* Do not blindly retry ambiguous external GPU jobs; ack after recording state */
      msg.ack();
    }
  }
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContextLike
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return app.fetch(request, env, ctx as never);
    }

    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404) {
        return assetRes;
      }
      const hasExtension = /\.[a-z0-9]{1,8}$/i.test(url.pathname);
      if (!hasExtension && (request.method === "GET" || request.method === "HEAD")) {
        return env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
      }
      return assetRes;
    }

    return new Response("Girnt Edge Worker Active", { status: 200 });
  },

  async queue(batch: MessageBatchLike<QueueMessageBody>, env: WorkerEnv): Promise<void> {
    await processComputeQueueBatch(batch, env);
  },

  async scheduled(_event: unknown, env: WorkerEnv): Promise<void> {
    const repo = getRepository(env);
    await repo.expireStaleQuotes();
  },
};
