/** Resolve built @jexxxus/cli dist: vendor (stable) → npm → monorepo sibling (dev). */
export declare function cliDistRoot(): string;
/** Load a built jexxx.us-cli dist module at runtime. */
export declare function loadCliModule<T>(relativePath: string): Promise<T>;
