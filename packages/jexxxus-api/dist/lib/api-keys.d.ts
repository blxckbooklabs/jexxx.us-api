export type StoredApiKey = {
    id: string;
    name: string;
    prefix: string;
    hash: string;
    createdAt: string;
};
export declare function hashApiKey(secret: string): string;
export declare function createApiKeySecret(): {
    secret: string;
    prefix: string;
    hash: string;
};
export declare function readStoredKeys(metadata: unknown): StoredApiKey[];
export declare function publicKeyView(key: StoredApiKey): {
    id: string;
    name: string;
    prefix: string;
    createdAt: string;
};
export declare function addStoredKey(keys: StoredApiKey[], name: string): {
    keys: StoredApiKey[];
    secret: string;
    created: ReturnType<typeof publicKeyView>;
} | {
    error: string;
};
export declare function renameStoredKey(keys: StoredApiKey[], id: string, name: string): StoredApiKey[] | null;
export declare function removeStoredKey(keys: StoredApiKey[], id: string): StoredApiKey[] | null;
