import type { BlxckchatTool } from "./types.js";
/**
 * Hard-block sensitive credential files and secret stores from LLM file tools
 * (both reads and writes/edits, preventing credential theft and credentials.json tampering).
 */
export declare function getBlockedSensitivePathReason(resolvedPath: string): string | null;
export declare const readLocalFileTool: BlxckchatTool;
export declare const writeLocalFileTool: BlxckchatTool;
export declare const editLocalFileTool: BlxckchatTool;
//# sourceMappingURL=local-file-tools.d.ts.map