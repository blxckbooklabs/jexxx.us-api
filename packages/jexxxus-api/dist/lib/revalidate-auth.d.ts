export interface RevalidateAuthResult {
    ok: boolean;
    via?: "secret" | "super-admin";
    status?: number;
    message?: string;
}
/**
 * Authorize cache revalidation webhooks (POST /api/v1/{tv,veil,music}/revalidate).
 * Accepts either:
 *   1. `x-revalidate-secret` header (or `Authorization: Bearer <secret>`) matching `REVALIDATE_SECRET`
 *   2. A verified Clerk Super Admin Bearer JWT
 */
export declare function authorizeRevalidateRequest(request: {
    headers: Record<string, string | string[] | undefined>;
}): Promise<RevalidateAuthResult>;
