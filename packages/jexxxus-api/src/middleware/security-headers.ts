/**
 * Baseline HTTP security headers for a public-facing API gateway.
 * Complements Clerk JWT verification — does not replace it.
 */
export async function registerSecurityHeaders(server: any): Promise<void> {
  server.addHook("onSend", async (_request: any, reply: any, payload: unknown) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    reply.header("Cross-Origin-Resource-Policy", "same-site");
    const proto = String(_request?.headers?.["x-forwarded-proto"] ?? _request?.protocol ?? "");
    if (proto === "https" || process.env.NODE_ENV === "production") {
      reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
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