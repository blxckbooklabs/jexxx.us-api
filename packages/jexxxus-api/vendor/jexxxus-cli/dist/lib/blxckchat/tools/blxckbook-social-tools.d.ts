import type { BlxckchatTool } from "./types.js";
/** Decoded upload cap. shortcut: 4MB inline base64, larger files use an existing storage path. */
export declare const MAX_VAULT_UPLOAD_BYTES = 4000000;
export declare function clipText(value: unknown, max: number): string | undefined;
export declare function parseVisibility(value: unknown, fallback: string): string | {
    error: string;
};
export declare function ownedStoragePath(userId: string, raw: unknown): string | {
    error: string;
};
export declare function safeVaultFilename(raw: unknown): string | {
    error: string;
};
/**
 * Validate a vault-media upload against the allowlist: MIME must be allowed for
 * the asset kind, the filename extension must match, and the magic bytes must
 * agree — rejects active content (HTML, SVG, scripts) at every layer.
 */
export declare function validateVaultMedia(bytes: Buffer, contentType: string, kind: string, filename: string): string | {
    error: string;
};
export declare const getContactMessageHistoryTool: BlxckchatTool;
export declare const sendContactMessageTool: BlxckchatTool;
export declare const getVaultAssetDetailsTool: BlxckchatTool;
export declare const listFeedPostsCliTool: BlxckchatTool;
export declare const manageOwnFeedPostCliTool: BlxckchatTool;
export declare const createFeedPostCliTool: BlxckchatTool;
export declare const updateOwnFeedPostCliTool: BlxckchatTool;
export declare const manageVaultAssetCliTool: BlxckchatTool;
//# sourceMappingURL=blxckbook-social-tools.d.ts.map