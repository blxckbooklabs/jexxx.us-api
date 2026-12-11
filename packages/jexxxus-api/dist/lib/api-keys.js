import { createHash, randomBytes, randomUUID } from "node:crypto";
const MAX_KEYS = 5;
export function hashApiKey(secret) {
    return createHash("sha256").update(secret).digest("hex");
}
export function createApiKeySecret() {
    const secret = `jxk_${randomBytes(24).toString("base64url")}`;
    return { secret, prefix: `${secret.slice(0, 8)}…`, hash: hashApiKey(secret) };
}
export function readStoredKeys(metadata) {
    const raw = metadata && typeof metadata === "object" ? metadata.apiKeys : undefined;
    if (!Array.isArray(raw))
        return [];
    return raw.filter((item) => {
        if (!item || typeof item !== "object")
            return false;
        const row = item;
        return typeof row.id === "string" && typeof row.hash === "string" && typeof row.prefix === "string";
    });
}
export function publicKeyView(key) {
    return { id: key.id, name: key.name, prefix: key.prefix, createdAt: key.createdAt };
}
export function addStoredKey(keys, name) {
    if (keys.length >= MAX_KEYS)
        return { error: `At most ${MAX_KEYS} API keys.` };
    const minted = createApiKeySecret();
    const row = {
        id: randomUUID(),
        name: name.slice(0, 64) || "console",
        prefix: minted.prefix,
        hash: minted.hash,
        createdAt: new Date().toISOString(),
    };
    return { keys: [...keys, row], secret: minted.secret, created: publicKeyView(row) };
}
export function renameStoredKey(keys, id, name) {
    const trimmed = name.trim().slice(0, 64);
    if (!trimmed)
        return null;
    if (!keys.some((key) => key.id === id))
        return null;
    return keys.map((key) => (key.id === id ? { ...key, name: trimmed } : key));
}
export function removeStoredKey(keys, id) {
    if (!keys.some((key) => key.id === id))
        return null;
    return keys.filter((key) => key.id !== id);
}
//# sourceMappingURL=api-keys.js.map