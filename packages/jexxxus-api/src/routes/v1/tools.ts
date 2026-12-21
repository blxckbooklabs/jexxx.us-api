import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { loadCliModule } from "../../lib/cli-loader.js";
import type { AccountSessionResult } from "../../lib/account-session.js";
import { requireAccountSession } from "../../lib/require-account-session.js";

type BlxckchatTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  requiresConfirmation: boolean;
  execute(args: Record<string, unknown>): Promise<string>;
};

/** Tools that require local filesystem, operator shell, or are unsafe on the API host. */
const BLOCKED_TOOLS = new Set([
  "run_shell",
  "read_local_file",
  "write_local_file",
  "edit_local_file",
  "run_doctor",
  "send_notification",
  "import_contacts",
  "export_vault",
  "sync_export_file",
]);

const executeSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.unknown()).default({}),
  confirm: z.boolean().optional(),
});

/**
 * Explicit allowlist of read-only tools — everything else is treated as
 * mutating (deny-by-default) and subject to per-user write rate limiting,
 * even if the registry doesn't flag it as requiring confirmation.
 */
const READ_ONLY_TOOLS = new Set([
  "bible_query",
  "veil_query",
  "tv_query",
  "law_query",
  "music_query",
  "docs_query",
  "account_query",
  "list_notifications",
  "get_relationship_status",
  "get_point_ledger",
  "get_contact_message_history",
  "get_vault_asset_details",
  "list_feed_posts",
]);

async function loadApiToolRegistry(): Promise<BlxckchatTool[]> {
  const registryMod = await loadCliModule<{
    buildToolRegistry: (options?: {
      allowShell?: boolean;
      includeAccountQuery?: boolean;
    }) => BlxckchatTool[];
  }>("lib/blxckchat/tools/registry.js");

  return registryMod.buildToolRegistry({
    includeAccountQuery: true,
    allowShell: false,
  });
}

export async function getToolsSchemaPayload() {
  const tools = await loadApiToolRegistry();
  const allowed = tools.filter((t) => !BLOCKED_TOOLS.has(t.name));

  return {
    service: "JEXXXUS | API — Tool Proxy",
    version: "1.0.0",
    auth: "Clerk session JWT via Authorization: Bearer <token>",
    cli_auth: {
      login: "jexxxus auth login",
      token: "jexxxus auth token -q",
      writes: "Pass confirm: true for destructive tools (add_contact, delete_contact, etc.)",
    },
    description:
      "Authenticated proxy to the BLXCKCHAT / CLI tool registry — Bible, TV, VEIL, Music, Law, Docs, " +
      "vault reads, and vault writes with the same Clerk + RLS session as BLXCKCHAT.",
    endpoints: {
      "GET /api/v1/tools/schema": "This machine-readable tool catalog (public, no auth)",
      "POST /api/v1/tools/execute": "Execute one tool by name (auth required)",
    },
    blocked_tools: [...BLOCKED_TOOLS].sort(),
    tools: allowed.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
      requires_confirmation: t.requiresConfirmation,
    })),
  };
}

const WRITE_WINDOW_MS = 60_000;
const WRITE_MAX_PER_USER = 25;
const WRITE_BUCKET_PRUNE_THRESHOLD = 500;
const userWriteBuckets = new Map<string, number[]>();

function pruneStaleWriteBuckets(cutoff: number): void {
  for (const [key, timestamps] of userWriteBuckets) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      userWriteBuckets.delete(key);
    } else if (active.length !== timestamps.length) {
      userWriteBuckets.set(key, active);
    }
  }
}

function checkUserWriteRateLimit(userId: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - WRITE_WINDOW_MS;
  if (userWriteBuckets.size > WRITE_BUCKET_PRUNE_THRESHOLD) {
    pruneStaleWriteBuckets(cutoff);
  }
  const recent = (userWriteBuckets.get(userId) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= WRITE_MAX_PER_USER) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WRITE_WINDOW_MS - now) / 1000));
    userWriteBuckets.set(userId, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  userWriteBuckets.set(userId, recent);
  return { allowed: true, retryAfterSec: 0 };
}

export const toolsRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  fastify.post("/execute", async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await requireAccountSession(request, reply);
    if (!session) return;

    const parsed = executeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "validation", details: parsed.error.flatten() });
    }

    const { tool, args, confirm } = parsed.data;
    const normalized = tool.trim();

    if (BLOCKED_TOOLS.has(normalized)) {
      return reply.status(403).send({
        error: "forbidden",
        message: `Tool "${normalized}" is not available on JEXXXUS | API.`,
      });
    }

    const registry = await loadApiToolRegistry();
    const entry = registry.find((t) => t.name === normalized);
    if (!entry) {
      return reply.status(404).send({
        error: "not_found",
        message: `Unknown tool "${normalized}". See GET /api/v1/tools/schema.`,
      });
    }

    if (entry.requiresConfirmation && confirm !== true) {
      return reply.status(428).send({
        error: "confirmation_required",
        message: `Tool "${normalized}" requires confirm: true in the request body.`,
        tool: normalized,
      });
    }

    const userId = session.creds.userId;

    // Per-Clerk-user write rate limiting — applied to every tool that is not
    // on the explicit read-only allowlist (deny-by-default), regardless of
    // the registry's confirmation flag.
    if (!READ_ONLY_TOOLS.has(normalized)) {
      const rl = checkUserWriteRateLimit(userId);
      if (!rl.allowed) {
        (reply as any).header?.("Retry-After", String(rl.retryAfterSec));
        (request as any).log?.warn?.(
          { audit: true, userId, tool: normalized, rateLimited: true, retryAfterSec: rl.retryAfterSec },
          "tools.execute.rate_limited",
        );
        return reply.status(429).send({
          error: "rate_limited",
          message: `Write rate limit exceeded for tool "${normalized}". Retry in ${rl.retryAfterSec}s.`,
          retryAfterSec: rl.retryAfterSec,
        });
      }
    }

    const sessionMod = await loadCliModule<{
      runWithAccountSession?: <T>(
        resolver: () => Promise<AccountSessionResult>,
        fn: () => Promise<T>,
      ) => Promise<T>;
      setAccountSessionResolver: (
        resolver: (() => Promise<AccountSessionResult>) | null,
      ) => void;
    }>("lib/account-data/session.js");

    const startedAt = Date.now();
    const runIsolated = async (): Promise<string> => {
      if (typeof sessionMod.runWithAccountSession === "function") {
        return sessionMod.runWithAccountSession(
          async () => ({ ok: true, session }),
          () => entry.execute(args),
        );
      }
      sessionMod.setAccountSessionResolver(async () => ({ ok: true, session }));
      try {
        return await entry.execute(args);
      } finally {
        sessionMod.setAccountSessionResolver(null);
      }
    };

    try {
      const result = await runIsolated();
      (request as any).log?.info?.(
        {
          audit: true,
          userId,
          tool: normalized,
          destructive: entry.requiresConfirmation,
          confirmed: confirm === true,
          durationMs: Date.now() - startedAt,
          ok: true,
        },
        "tools.execute",
      );
      return {
        executed_at: new Date().toISOString(),
        live: true,
        tool: normalized,
        result,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      (request as any).log?.error?.(
        {
          audit: true,
          userId,
          tool: normalized,
          destructive: entry.requiresConfirmation,
          durationMs: Date.now() - startedAt,
          ok: false,
          error: message,
        },
        "tools.execute.failed",
      );
      return reply.status(500).send({
        error: "tool_execution_failed",
        tool: normalized,
        message,
      });
    }
  });
};