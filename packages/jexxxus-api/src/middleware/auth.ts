import { createClerkClient, verifyToken } from "@clerk/backend";
import {
  isApiKeyToken,
  mintSupabaseRlsJwt,
  parseApiKeyUserId,
  readStoredKeys,
  verifyApiKeyAgainstStored,
} from "../lib/api-keys.js";
import { parseAuthorizedParties } from "../lib/server-config.js";

const CLOCK_SKEW_MS = 10_000;
let warnedMissingAuthorizedParties = false;

export const authMiddleware = async (request: any, reply: any) => {
  const authHeader = request.headers.authorization as string | undefined;

  if (!authHeader?.startsWith("Bearer ")) {
    return reply.status(401).send({
      error: "unauthorized",
      message: "Authorization: Bearer <clerk_session_jwt | jxk_api_key> required.",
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

  // Headless `jxk_<userId>.<secret>` API key authentication (RLS-scoped via short-lived JWT)
  if (isApiKeyToken(token)) {
    const jwtSecret = process.env.SUPABASE_JWT_SECRET?.trim();
    if (!jwtSecret) {
      return reply.status(503).send({
        error: "misconfigured",
        message: "SUPABASE_JWT_SECRET is required to authenticate jxk_ API keys.",
      });
    }
    const candidateUserId = parseApiKeyUserId(token);
    if (!candidateUserId) {
      return reply.status(401).send({
        error: "unauthorized",
        message: "Invalid or legacy jxk_ API key format. Re-create your key in JEXXXUS Console.",
      });
    }
    try {
      const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
      const user = await clerk.users.getUser(candidateUserId);
      const matched = verifyApiKeyAgainstStored(token, readStoredKeys(user.privateMetadata));
      if (!matched) {
        return reply.status(401).send({ error: "unauthorized", message: "Invalid API key." });
      }
      request.userId = candidateUserId;
      request.accessToken = mintSupabaseRlsJwt(candidateUserId, jwtSecret, 60);
      request.authMethod = "api_key";
      request.apiKeyId = matched.id;
      return;
    } catch {
      return reply.status(401).send({ error: "unauthorized", message: "API key verification failed." });
    }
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
      console.warn(
        "[JEXXXUS | API] CLERK_AUTHORIZED_PARTIES is unset — Clerk JWT azp check is skipped. Set CLERK_AUTHORIZED_PARTIES in production.",
      );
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
    request.authMethod = "clerk_jwt";
  } catch {
    return reply.status(401).send({
      error: "unauthorized",
      message:
        "Token verification failed. Refresh via `jexxxus auth token` or `jexxxus auth login`.",
    });
  }
};