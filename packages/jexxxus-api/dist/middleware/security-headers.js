/**
 * Baseline HTTP security headers for a public-facing API gateway.
 * Complements Clerk JWT verification — does not replace it.
 */
export async function registerSecurityHeaders(server) {
    server.addHook("onSend", async (_request, reply, payload) => {
        reply.header("X-Content-Type-Options", "nosniff");
        reply.header("X-Frame-Options", "DENY");
        reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
        reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        reply.header("Cross-Origin-Resource-Policy", "same-site");
        // API returns JSON — discourage MIME sniffing and caching of auth responses.
        // Never cache authenticated bodies (Bearer session, tools/execute results)
        // or mutating responses; keep public GET catalogs cacheable.
        const isAuthed = Boolean(_request?.headers?.authorization);
        const isMutating = _request?.method !== "GET" && _request?.method !== "HEAD";
        if (reply.statusCode === 401 || reply.statusCode === 403 || isAuthed || isMutating) {
            reply.header("Cache-Control", "no-store");
        }
        return payload;
    });
}
//# sourceMappingURL=security-headers.js.map