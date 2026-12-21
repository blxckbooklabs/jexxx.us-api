import { timingSafeEqual } from "node:crypto";
import { verifyToken } from "@clerk/backend";
import { isSuperAdminClerkUser } from "./super-admin.js";
import { parseAuthorizedParties } from "./server-config.js";
function safeCompare(a, b) {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length)
        return false;
    return timingSafeEqual(bufA, bufB);
}
/**
 * Authorize cache revalidation webhooks (POST /api/v1/{tv,veil,music}/revalidate).
 * Accepts either:
 *   1. `x-revalidate-secret` header (or `Authorization: Bearer <secret>`) matching `REVALIDATE_SECRET`
 *   2. A verified Clerk Super Admin Bearer JWT
 */
export async function authorizeRevalidateRequest(request) {
    const secret = process.env.REVALIDATE_SECRET?.trim() || "";
    const headerSecret = String(request.headers["x-revalidate-secret"] ?? "").trim();
    const authHeader = String(request.headers["authorization"] ?? "").trim();
    const bearer = authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : "";
    if (secret && headerSecret && safeCompare(headerSecret, secret)) {
        return { ok: true, via: "secret" };
    }
    if (secret && bearer && safeCompare(bearer, secret)) {
        return { ok: true, via: "secret" };
    }
    if (bearer) {
        const clerkSecretKey = process.env.CLERK_SECRET_KEY?.trim();
        if (clerkSecretKey) {
            try {
                const authorizedParties = parseAuthorizedParties();
                const claims = await verifyToken(bearer, {
                    secretKey: clerkSecretKey,
                    // Share the azp allowlist with auth.ts so revalidation tokens can't
                    // come from an unauthorized Clerk app.
                    ...(authorizedParties ? { authorizedParties } : {}),
                });
                const userId = claims.sub;
                if (userId && isSuperAdminClerkUser(userId)) {
                    return { ok: true, via: "super-admin" };
                }
                return { ok: false, status: 403, message: "Super Admin privileges required to revalidate cache" };
            }
            catch {
                // fall through to 401
            }
        }
    }
    return {
        ok: false,
        status: 401,
        message: "Unauthorized — provide x-revalidate-secret or a Super Admin Clerk Bearer token",
    };
}
//# sourceMappingURL=revalidate-auth.js.map