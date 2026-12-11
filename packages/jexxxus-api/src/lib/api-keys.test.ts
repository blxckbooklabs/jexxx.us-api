import { describe, expect, it } from "vitest";
import { addStoredKey, hashApiKey, publicKeyView, readStoredKeys, removeStoredKey, renameStoredKey } from "./api-keys.js";

describe("api keys", () => {
  it("returns the secret once and stores only a hash", () => {
    const added = addStoredKey([], "console");
    expect("error" in added).toBe(false);
    if ("error" in added) return;
    expect(added.keys[0].hash).toBe(hashApiKey(added.secret));
    expect(JSON.stringify(publicKeyView(added.keys[0]))).not.toContain(added.secret);
  });

  it("ignores malformed metadata and revokes by id", () => {
    expect(readStoredKeys({ apiKeys: [{ nope: true }, null] })).toEqual([]);
    const added = addStoredKey([], "a");
    if ("error" in added) return;
    expect(removeStoredKey(added.keys, added.keys[0].id)).toEqual([]);
    expect(removeStoredKey(added.keys, "missing")).toBeNull();
  });

  it("renames a key without changing its hash", () => {
    const added = addStoredKey([], "console");
    if ("error" in added) return;
    const renamed = renameStoredKey(added.keys, added.keys[0].id, " laptop ");
    expect(renamed?.[0].name).toBe("laptop");
    expect(renamed?.[0].hash).toBe(added.keys[0].hash);
    expect(renameStoredKey(added.keys, added.keys[0].id, "   ")).toBeNull();
  });
});
