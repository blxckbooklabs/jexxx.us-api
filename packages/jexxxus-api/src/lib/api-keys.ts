import { createHash, randomBytes, randomUUID } from "node:crypto";

export type StoredApiKey = {
  id: string;
  name: string;
  prefix: string;
  hash: string;
  createdAt: string;
};

const MAX_KEYS = 5;

export function hashApiKey(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function createApiKeySecret(): { secret: string; prefix: string; hash: string } {
  const secret = `jxk_${randomBytes(24).toString("base64url")}`;
  return { secret, prefix: `${secret.slice(0, 8)}…`, hash: hashApiKey(secret) };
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

export function addStoredKey(keys: StoredApiKey[], name: string): { keys: StoredApiKey[]; secret: string; created: ReturnType<typeof publicKeyView> } | { error: string } {
  if (keys.length >= MAX_KEYS) return { error: `At most ${MAX_KEYS} API keys.` };
  const minted = createApiKeySecret();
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
