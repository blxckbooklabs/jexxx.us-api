import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const moduleCache = new Map<string, Promise<unknown>>();

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * Prefer paths that this process can actually open.
 * macOS LaunchAgents often get EPERM on monorepo siblings under Documents
 * even when existsSync returns true — probe with openSync before selecting.
 */
function isReadableFile(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, "r");
    fs.closeSync(fd);
    return true;
  } catch {
    return false;
  }
}

/** Resolve built @jexxxus/cli dist: vendor (stable) → npm → monorepo sibling (dev). */
export function cliDistRoot(): string {
  const cwd = process.cwd();
  const envOverride = process.env.JEXXXUS_CLI_DIST?.trim();

  const candidates = [
    // Explicit override (ops / LaunchAgent)
    envOverride || null,
    // Vendored copy next to this package (preferred for api.jexxx.us LaunchAgent)
    path.resolve(HERE, "..", "..", "vendor", "jexxxus-cli", "dist"),
    path.resolve(cwd, "vendor", "jexxxus-cli", "dist"),
    // Installed npm package
    path.resolve(cwd, "node_modules", "@jexxxus", "cli", "dist"),
    path.resolve(cwd, "..", "..", "node_modules", "@jexxxus", "cli", "dist"),
    // Monorepo sibling — last: TCC/EPERM-prone under Documents LaunchAgents
    path.resolve(cwd, "..", "..", "..", "jexxx.us-cli", "dist"),
    path.resolve(cwd, "..", "..", "jexxx.us-cli", "dist"),
    path.resolve(HERE, "..", "..", "..", "..", "..", "jexxx.us-cli", "dist"),
  ].filter((p): p is string => !!p);

  const failures: string[] = [];
  for (const root of candidates) {
    const indexJs = path.join(root, "index.js");
    if (!isReadableFile(indexJs)) {
      failures.push(root);
      continue;
    }
    return root;
  }

  throw new Error(
    "@jexxxus/cli dist not found or not readable. " +
      "Set JEXXXUS_CLI_DIST, run `bash scripts/vendor-jexxxus-cli.sh`, " +
      "or install `@jexxxus/cli`. " +
      `(probed ${failures.length} candidate(s))`,
  );
}

/** Load a built jexxx.us-cli dist module at runtime. */
export function loadCliModule<T>(relativePath: string): Promise<T> {
  const cached = moduleCache.get(relativePath);
  if (cached) return cached as Promise<T>;

  const absolute = path.join(cliDistRoot(), relativePath);
  if (!isReadableFile(absolute)) {
    moduleCache.delete(relativePath);
    return Promise.reject(
      new Error(
        `CLI module not readable: ${relativePath} (dynamic import blocked). ` +
          "Re-vendor jexxx.us-cli or set JEXXXUS_CLI_DIST to a readable dist.",
      ),
    );
  }

  const href = pathToFileURL(absolute).href;
  const runtimeImport = new Function(
    "specifier",
    "return import(specifier)",
  ) as (specifier: string) => Promise<T>;
  const promise = runtimeImport(href).catch((err: unknown) => {
    moduleCache.delete(relativePath);
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "EPERM" || code === "EACCES") {
      throw new Error(
        `CLI module load denied (${code}) for ${relativePath}. ` +
          "Prefer vendor/jexxxus-cli via JEXXXUS_CLI_DIST or re-run vendor-jexxxus-cli.sh; " +
          "macOS LaunchAgents may EPERM monorepo paths under Documents.",
      );
    }
    throw err;
  });
  moduleCache.set(relativePath, promise);
  return promise;
}
