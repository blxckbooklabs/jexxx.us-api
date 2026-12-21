import "./bootstrap-env.js";
import { authMiddleware } from "./middleware/auth.js";
import { tracingMiddleware, tracingResponseHook } from "./middleware/tracing.js";
import { registerSecurityHeaders } from "./middleware/security-headers.js";
import { requireSuperAdmin } from "./middleware/super-admin-guard.js";
import { userRoutes } from "./routes/users.js";
import { observabilityRoutes } from "./routes/observability.js";
import { intakeRoutes } from "./routes/intake.js";
import { modelsRoutes } from "./routes/v1/models.js";
import { chatRoutes } from "./routes/v1/chat.js";
import { solomonRoutes } from "./routes/v1/solomon.js";
import { accountRoutes, getAccountSchemaPayload } from "./routes/v1/account.js";
import { toolsRoutes, getToolsSchemaPayload } from "./routes/v1/tools.js";
import { getOpenApiSpecPayload } from "./routes/v1/openapi.js";
import { bibleRoutes } from "./routes/v1/bible.js";
import { tvRoutes } from "./routes/v1/tv.js";
import { veilRoutes } from "./routes/v1/veil.js";
import { musicRoutes } from "./routes/v1/music.js";
import { ttsRoutes } from "./routes/v1/tts.js";
import { DEFAULT_PORT, getApiSurface, getRateLimitConfig, getVaultConfigStatus, legacyRoutesEnabled, loadCorsOrigins, observabilityRoutesEnabled, parseAuthorizedParties, publicAiRoutesEnabled, publicTtsRoutesEnabled, validateVaultStartup, } from "./lib/server-config.js";
const loadServer = async () => {
    const createRequire = (await import("module")).createRequire;
    const req = createRequire(import.meta.url);
    // @ts-ignore
    const Fastify = req("fastify");
    // @ts-ignore
    const fastifyCors = req("@fastify/cors");
    // @ts-ignore
    const fastifyRateLimit = req("@fastify/rate-limit");
    const startup = validateVaultStartup();
    if (!startup.ok) {
        console.warn(`[JEXXXUS | API] Vault config incomplete — missing: ${startup.missing.join(", ")}. ` +
            "Account routes will return 503 until configured.");
    }
    if (!parseAuthorizedParties()) {
        console.warn("[JEXXXUS | API] Security warning: CLERK_AUTHORIZED_PARTIES is unset — Clerk JWT azp verification is disabled.");
    }
    const server = Fastify({
        logger: true,
        bodyLimit: 1_048_576, // 1 MiB — agent payloads, not file uploads
        // Honor X-Forwarded-* behind the reverse proxy so @fastify/rate-limit keys
        // on the real client IP. Set JEXXXUS_TRUST_PROXY=off when serving directly.
        trustProxy: process.env.JEXXXUS_TRUST_PROXY === "off" ? false : true,
    });
    // Never leak host filesystem paths (e.g. /Users/…) to API clients.
    const redactFsPaths = (text) => text
        .replace(/\/Users\/[^:\s"']+/g, "[path]")
        .replace(/\/home\/[^:\s"']+/g, "[path]")
        .replace(/[A-Za-z]:\\[^\s"']+/g, "[path]");
    server.setErrorHandler((error, _request, reply) => {
        const statusCode = typeof error?.statusCode === "number" && error.statusCode >= 400
            ? error.statusCode
            : 500;
        const rawMessage = typeof error?.message === "string" && error.message.trim()
            ? error.message
            : "Internal Server Error";
        const message = statusCode >= 500
            ? redactFsPaths(rawMessage).slice(0, 280)
            : rawMessage.slice(0, 280);
        if (statusCode >= 500) {
            server.log.error(error);
        }
        reply.status(statusCode).send({
            error: statusCode >= 500 ? "internal_error" : "request_error",
            message,
        });
    });
    await registerSecurityHeaders(server);
    await server.register(fastifyCors, {
        origin: loadCorsOrigins(),
        credentials: true,
    });
    const rateLimit = getRateLimitConfig();
    await server.register(fastifyRateLimit, {
        global: true,
        max: rateLimit.global.max,
        timeWindow: rateLimit.global.timeWindow,
    });
    const vaultStatus = getVaultConfigStatus();
    const surface = getApiSurface();
    server.get("/health", async () => ({
        status: "ok",
        surface,
        vault: {
            clerk: vaultStatus.clerk,
            supabaseAnon: vaultStatus.supabaseAnon,
        },
    }));
    server.get("/api/v1/openapi.json", async () => getOpenApiSpecPayload());
    server.get("/api/v1/account/schema", async () => getAccountSchemaPayload());
    server.get("/api/v1/tools/schema", async () => getToolsSchemaPayload());
    // Public read-only Bible, TV, VEIL & Music catalog surfaces (no provider cost).
    server.register(bibleRoutes, { prefix: "/api/v1/bible" });
    server.register(tvRoutes, { prefix: "/api/v1/tv" });
    server.register(veilRoutes, { prefix: "/api/v1/veil" });
    server.register(musicRoutes, { prefix: "/api/v1/music" });
    // Public Edge TTS (Hermes-parity neural voice) — free, no provider key.
    // Mounted independently of chat/AI so vault surface still serves bible.jexxx.us.
    if (publicTtsRoutesEnabled()) {
        await server.register(async (ttsApp) => {
            const ttsLimits = getRateLimitConfig().tts;
            await ttsApp.register(fastifyRateLimit, {
                max: ttsLimits.max,
                timeWindow: ttsLimits.timeWindow,
            });
            await ttsApp.register(ttsRoutes, { prefix: "/api/v1/tts" });
        });
    }
    if (publicAiRoutesEnabled()) {
        server.register(chatRoutes, { prefix: "/api/v1/chat" });
        server.register(solomonRoutes, { prefix: "/api/v1/solomon" });
        server.register(modelsRoutes, { prefix: "/api/v1/models" });
    }
    if (legacyRoutesEnabled()) {
        server.register(intakeRoutes, { prefix: "/api/intake" });
    }
    server.register(async (protectedApp) => {
        protectedApp.addHook("onRequest", authMiddleware);
        protectedApp.addHook("onRequest", tracingMiddleware);
        protectedApp.addHook("onResponse", tracingResponseHook);
        protectedApp.register(accountRoutes, { prefix: "/api/v1/account" });
        protectedApp.register(async (toolsApp) => {
            const toolLimits = getRateLimitConfig().toolsExecute;
            await toolsApp.register(fastifyRateLimit, {
                max: toolLimits.max,
                timeWindow: toolLimits.timeWindow,
            });
            toolsApp.register(toolsRoutes, { prefix: "/api/v1/tools" });
        });
        if (legacyRoutesEnabled()) {
            protectedApp.register(userRoutes, { prefix: "/api/users" });
        }
        if (observabilityRoutesEnabled()) {
            protectedApp.register(async (obsApp) => {
                obsApp.addHook("onRequest", requireSuperAdmin);
                obsApp.register(observabilityRoutes, { prefix: "/api/obs" });
            });
        }
    });
    const port = Number.parseInt(process.env.PORT || String(DEFAULT_PORT), 10);
    await server.listen({ port, host: "0.0.0.0" });
    console.log(`JEXXXUS | API listening on :${port} (surface=${surface}, vault=${startup.ok ? "ready" : "misconfigured"})`);
};
loadServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map