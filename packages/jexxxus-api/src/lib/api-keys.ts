import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export type StoredApiKey = {
  id: string;
  name: string;
  prefix: string;
  hash: string;
  createdAt: string;
};

const MAX_KEYS = 5;
const API_KEY_PREFIX = "jxk_";
const USER_ID_RE = /^user_[A-Za-z0-9]+$/;

export function hashApiKey(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function isApiKeyToken(token: string): boolean {
  return token.startsWith(API_KEY_PREFIX);
}

/** Extract embedded Clerk userId from `jxk_<userId>.<random>` keys in O(1). */
export function parseApiKeyUserId(token: string): string | null {
  if (!token.startsWith(API_KEY_PREFIX)) return null;
  const body = token.slice(API_KEY_PREFIX.length);
  const dot = body.indexOf(".");
  if (dot <= 0 || dot === body.length - 1) return null;
  const userId = body.slice(0, dot);
  return USER_ID_RE.test(userId) ? userId : null;
}

/** Timing-safe verification of a presented `jxk_` token against stored key hashes. */
export function verifyApiKeyAgainstStored(token: string, keys: StoredApiKey[]): StoredApiKey | null {
  const presentedHash = Buffer.from(hashApiKey(token), "utf8");
  for (const k of keys) {
    const storedHash = Buffer.from(k.hash, "utf8");
    if (storedHash.length === presentedHash.length && timingSafeEqual(storedHash, presentedHash)) {
      return k;
    }
  }
  return null;
}

/** Mint a short-lived (60s) HS256 Supabase RLS JWT scoped strictly to `userId`. */
export function mintSupabaseRlsJwt(userId: string, jwtSecret: string, ttlSeconds = 60): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      role: "authenticated",
      aud: "authenticated",
      iat: now,
      exp: now + ttlSeconds,
    }),
  ).toString("base64url");
  const sig = createHmac("sha256", jwtSecret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function createApiKeySecret(userId?: string): { secret: string; prefix: string; hash: string } {
  const rand = randomBytes(24).toString("base64url");
  const secret = userId ? `${API_KEY_PREFIX}${userId}.${rand}` : `${API_KEY_PREFIX}${rand}`;
  const prefix = userId
    ? `${API_KEY_PREFIX}${userId.slice(0, 8)}…${rand.slice(0, 4)}`
    : `${secret.slice(0, 8)}…`;
  return { secret, prefix, hash: hashApiKey(secret) };
}

export function readStoredKeys(metadata: unknown): StoredApiKey[] {
  const raw = metadata && typeof metadata === "object" ? (metadata as { apiKeys?: unknown }).apiKeys : undefined;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is StoredApiKey => {
    if (!item || typeof item !== "object") return false;
    const row = item as StoredApiKey;
    return typeof row.id === "string" && typeof row.hash === "string" && typeof row.prefix === "string";
  });
}

export function publicKeyView(key: StoredApiKey) {
  return { id: key.id, name: key.name, prefix: key.prefix, createdAt: key.createdAt };
}

export function addStoredKey(
  keys: StoredApiKey[],
  name: string,
  userId?: string,
): { keys: StoredApiKey[]; secret: string; created: ReturnType<typeof publicKeyView> } | { error: string } {
  if (keys.length >= MAX_KEYS) return { error: `At most ${MAX_KEYS} API keys.` };
  const minted = createApiKeySecret(userId);
  const row: StoredApiKey = {
    id: randomUUID(),
    name: name.slice(0, 64) || "console",
    prefix: minted.prefix,
    hash: minted.hash,
    createdAt: new Date().toISOString(),
  };
  return { keys: [...keys, row], secret: minted.secret, created: publicKeyView(row) };
}

export function renameStoredKey(keys: StoredApiKey[], id: string, name: string): StoredApiKey[] | null {
  const trimmed = name.trim().slice(0, 64);
  if (!trimmed) return null;
  if (!keys.some((key) => key.id === id)) return null;
  return keys.map((key) => (key.id === id ? { ...key, name: trimmed } : key));
}

export function removeStoredKey(keys: StoredApiKey[], id: string): StoredApiKey[] | null {
  if (!keys.some((key) => key.id === id)) return null;
  return keys.filter((key) => key.id !== id);
}
