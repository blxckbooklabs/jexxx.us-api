import { verifyToken } from "@clerk/backend";
import { parseAuthorizedParties } from "../lib/server-config.js";
const CLOCK_SKEW_MS = 10_000;
let warnedMissingAuthorizedParties = false;
export const authMiddleware = async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
        return reply.status(401).send({
            error: "unauthorized",
            message: "Authorization: Bearer <clerk_session_jwt> required.",
        });
    }
    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
        return reply.status(401).send({ error: "unauthorized", message: "Empty Bearer token." });
    }
    if (!process.env.CLERK_SECRET_KEY) {
        return reply.status(503).send({
            error: "misconfigured",
            message: "CLERK_SECRET_KEY is not configured on JEXXXUS | API.",
        });
    }
    const authorizedParties = parseAuthorizedParties();
    if (!authorizedParties) {
        const requireAzp = process.env.JEXXXUS_REQUIRE_AUTHORIZED_PARTIES?.trim().toLowerCase();
        if (requireAzp === "true" || requireAzp === "1") {
            return reply.status(503).send({
                error: "misconfigured",
                message: "CLERK_AUTHORIZED_PARTIES is required when JEXXXUS_REQUIRE_AUTHORIZED_PARTIES is enabled.",
            });
        }
        if (!warnedMissingAuthorizedParties) {
            warnedMissingAuthorizedParties = true;
            console.warn("[JEXXXUS | API] CLERK_AUTHORIZED_PARTIES is unset — Clerk JWT azp check is skipped. Set CLERK_AUTHORIZED_PARTIES in production.");
        }
    }
    try {
        const verified = await verifyToken(token, {
            secretKey: process.env.CLERK_SECRET_KEY,
            clockSkewInMs: CLOCK_SKEW_MS,
            ...(authorizedParties ? { authorizedParties } : {}),
        });
        if (!verified?.sub) {
            return reply.status(401).send({ error: "unauthorized", message: "Invalid Clerk token." });
        }
        request.userId = verified.sub;
        request.accessToken = token;
    }
    catch {
        return reply.status(401).send({
            error: "unauthorized",
            message: "Token verification failed. Refresh via `jexxxus auth token` or `jexxxus auth login`.",
        });
    }
};
//# sourceMappingURL=auth.js.map