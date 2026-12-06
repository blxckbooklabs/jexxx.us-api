import { getToolsSchemaPayload } from "./tools.js";
/**
 * OpenAPI 3.1.0 machine-readable specification for JEXXXUS | API.
 * Served publicly at GET /api/v1/openapi.json for external AI clients,
 * MCP bridges, and SDK generators.
 */
export async function getOpenApiSpecPayload() {
    const toolsSchema = await getToolsSchemaPayload();
    return {
        openapi: "3.1.0",
        info: {
            title: "JEXXXUS | API",
            version: "1.1.0",
            description: "Authenticated vault gateway and public Bible/TTS surface for the JEXXXUS Ecosystem (JEXXXUS, LLC). End users authenticate with their Clerk session JWT via `jexxxus auth login` — zero Supabase keys required on client machines.",
        },
        servers: [{ url: "https://api.jexxx.us", description: "Production Gateway" }],
        components: {
            securitySchemes: {
                ClerkBearerAuth: {
                    type: "http",
                    scheme: "bearer",
                    bearerFormat: "JWT",
                    description: "Clerk session JWT obtained via `jexxxus auth token -q`.",
                },
            },
        },
        paths: {
            "/health": {
                get: {
                    summary: "Gateway health & capability status",
                    responses: { "200": { description: "Healthy status payload" } },
                },
            },
            "/api/v1/openapi.json": {
                get: {
                    summary: "OpenAPI 3.1.0 specification",
                    responses: { "200": { description: "OpenAPI JSON document" } },
                },
            },
            "/api/v1/account/schema": {
                get: {
                    summary: "Live Account Vault machine contract",
                    responses: { "200": { description: "Account contract JSON" } },
                },
            },
            "/api/v1/account/me": {
                get: {
                    summary: "Verify Clerk JWT and vault session",
                    security: [{ ClerkBearerAuth: [] }],
                    responses: { "200": { description: "Authenticated user identity & vault readiness" } },
                },
            },
            "/api/v1/account/summary": {
                get: {
                    summary: "Fetch BLXCKBOOK, NXT, and JEXXXUS | TV vault summary",
                    security: [{ ClerkBearerAuth: [] }],
                    responses: { "200": { description: "Live vault summary" } },
                },
            },
            "/api/v1/account/export": {
                get: {
                    summary: "Export BLXCKBOOK / NXT / TV data as live JSON",
                    security: [{ ClerkBearerAuth: [] }],
                    parameters: [
                        { name: "target", in: "query", schema: { type: "string", enum: ["all", "blxckbook", "nxt"] } },
                        { name: "includeTv", in: "query", schema: { type: "boolean" } },
                    ],
                    responses: { "200": { description: "Live export payload" } },
                },
            },
            "/api/v1/account/query": {
                post: {
                    summary: "Execute a structured account_query action",
                    security: [{ ClerkBearerAuth: [] }],
                    responses: { "200": { description: "Query result" } },
                },
            },
            "/api/v1/account/sync": {
                post: {
                    summary: "Sync a local BLXCKBOOK export JSON payload into the signed-in user's RLS vault",
                    security: [{ ClerkBearerAuth: [] }],
                    responses: { "200": { description: "Sync summary" } },
                },
            },
            "/api/v1/tools/schema": {
                get: {
                    summary: `Public tool catalog (${toolsSchema.tools.length} tools)`,
                    responses: { "200": { description: "Tool schemas" } },
                },
            },
            "/api/v1/tools/execute": {
                post: {
                    summary: "Execute an authenticated BLXCKCHAT / vault tool (concurrency-isolated via AsyncLocalStorage)",
                    security: [{ ClerkBearerAuth: [] }],
                    requestBody: {
                        required: true,
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    required: ["tool"],
                                    properties: {
                                        tool: { type: "string", enum: toolsSchema.tools.map((t) => t.name) },
                                        args: { type: "object" },
                                        confirm: { type: "boolean" },
                                    },
                                },
                            },
                        },
                    },
                    responses: {
                        "200": { description: "Tool execution result" },
                        "428": { description: "Destructive tool requires confirm: true" },
                        "429": { description: "Per-user write rate limit exceeded" },
                    },
                },
            },
            "/api/v1/bible/catalog": {
                get: {
                    summary: "Live Bible super-canon catalog (bible.jexxx.us)",
                    responses: { "200": { description: "Bible catalog" } },
                },
            },
            "/api/v1/tv/videos": {
                get: {
                    summary: "Live JEXXXUS | TV video catalog with views, engagement & DevotionRank v2 scores",
                    responses: { "200": { description: "Live TV video catalog" } },
                },
            },
            "/api/v1/tv/catalog": {
                get: {
                    summary: "Live JEXXXUS | TV catalog stats, categories, and channels",
                    responses: { "200": { description: "TV catalog summary" } },
                },
            },
            "/api/v1/tv/trending": {
                get: {
                    summary: "Top trending JEXXXUS | TV videos ranked by DevotionRank v2",
                    responses: { "200": { description: "Trending TV videos" } },
                },
            },
            "/api/v1/tv/categories": {
                get: {
                    summary: "Distinct JEXXXUS | TV categories with live video counts",
                    responses: { "200": { description: "TV categories" } },
                },
            },
            "/api/v1/tv/revalidate": {
                post: {
                    summary: "Instant cache revalidation for live TV catalog (x-revalidate-secret or Super Admin JWT)",
                    responses: { "200": { description: "Cache revalidated" } },
                },
            },
            "/api/v1/veil/articles": {
                get: {
                    summary: "Live VEIL public article catalog (veil.jexxx.us)",
                    responses: { "200": { description: "VEIL articles" } },
                },
            },
            "/api/v1/veil/revalidate": {
                post: {
                    summary: "Instant cache revalidation for live VEIL catalog",
                    responses: { "200": { description: "Cache revalidated" } },
                },
            },
            "/api/v1/music/catalog": {
                get: {
                    summary: "Live JEXXXUS Music / Crucifly Records catalog (music.jexxx.us)",
                    responses: { "200": { description: "Music catalog" } },
                },
            },
            "/api/v1/music/revalidate": {
                post: {
                    summary: "Instant cache revalidation for live Music catalog",
                    responses: { "200": { description: "Cache revalidated" } },
                },
            },
            "/api/v1/tts": {
                post: {
                    summary: "Synthesize speech via public Edge TTS",
                    responses: { "200": { description: "Audio stream" } },
                },
            },
        },
    };
}
//# sourceMappingURL=openapi.js.map