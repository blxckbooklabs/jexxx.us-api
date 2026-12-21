/**
 * Central server configuration for JEXXXUS | API.
 * Safe to import at startup — never logs secret values.
 */
export declare const DEFAULT_PORT = 8787;
export type ApiSurface = "vault" | "full";
/** Which route bundles are mounted. Defaults to `vault` (fail-closed). */
export declare function getApiSurface(): ApiSurface;
export declare function isVaultOnlySurface(): boolean;
/**
 * CORS allowlist.
 * - `JEXXXUS_CORS_ORIGINS` (comma-separated) is merged with REQUIRED_CORS_ORIGINS
 *   so env tightening cannot drop bible/veil TTS hosts in development.
 * - In production (`NODE_ENV=production`), `http://localhost:*` is never trusted,
 *   and an explicit `JEXXXUS_CORS_ORIGINS` value is the exact allowlist.
 */
export declare function loadCorsOrigins(): string[];
export declare function parseAuthorizedParties(): string[] | undefined;
export declare function getRateLimitConfig(): {
    global: {
        max: number;
        timeWindow: number;
    };
    toolsExecute: {
        max: number;
        timeWindow: number;
    };
    /** Public Edge TTS — stricter than global to limit scrape/abuse. */
    tts: {
        max: number;
        timeWindow: number;
    };
};
export type VaultConfigStatus = {
    clerk: boolean;
    supabaseAnon: boolean;
    supabaseServiceRole: boolean;
    loopbackGuard: boolean;
    superAdminConfigured: boolean;
};
export declare function getVaultConfigStatus(): VaultConfigStatus;
export declare function validateVaultStartup(): {
    ok: boolean;
    missing: string[];
};
/** Legacy empire routes (chat, intake, user profiles, obs). Off unless explicitly opted in on `full` surface. */
export declare function legacyRoutesEnabled(): boolean;
/** Public AI routes can incur provider cost — off unless explicitly opted in on `full` surface. */
export declare function publicAiRoutesEnabled(): boolean;
/**
 * Public Edge TTS (Microsoft neural via edge-tts / msedge-tts).
 * No API key / no HF bill — safe on vault surface for bible.jexxx.us.
 * Default ON. Set JEXXXUS_ENABLE_PUBLIC_TTS_ROUTES=false to disable.
 */
export declare function publicTtsRoutesEnabled(): boolean;
export declare function observabilityRoutesEnabled(): boolean;
