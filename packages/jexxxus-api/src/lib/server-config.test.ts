import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  getApiSurface,
  getVaultConfigStatus,
  legacyRoutesEnabled,
  publicAiRoutesEnabled,
  validateVaultStartup,
} from "./server-config.js";

const env = process.env;

describe("server-config", () => {
  beforeEach(() => {
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  it("defaults to vault surface (fail-closed) when JEXXXUS_API_SURFACE is unset", () => {
    delete process.env.JEXXXUS_API_SURFACE;
    expect(getApiSurface()).toBe("vault");
    expect(publicAiRoutesEnabled()).toBe(false);
    expect(legacyRoutesEnabled()).toBe(false);
  });

  it("supports explicit full surface with opt-in legacy and public AI routes", () => {
    process.env.JEXXXUS_API_SURFACE = "full";
    delete process.env.JEXXXUS_ENABLE_PUBLIC_AI_ROUTES;
    delete process.env.JEXXXUS_ENABLE_LEGACY_ROUTES;
    expect(getApiSurface()).toBe("full");
    expect(publicAiRoutesEnabled()).toBe(false);
    expect(legacyRoutesEnabled()).toBe(false);

    process.env.JEXXXUS_ENABLE_PUBLIC_AI_ROUTES = "true";
    process.env.JEXXXUS_ENABLE_LEGACY_ROUTES = "true";
    expect(publicAiRoutesEnabled()).toBe(true);
    expect(legacyRoutesEnabled()).toBe(true);
  });

  it("supports vault-only surface for OSS self-hosting", () => {
    process.env.JEXXXUS_API_SURFACE = "vault";
    expect(getApiSurface()).toBe("vault");
  });

  it("requires clerk, supabase anon, and loopback guard", () => {
    process.env.CLERK_SECRET_KEY = "sk_test";
    process.env.SUPABASE_URL = "https://x.supabase.co";
    process.env.SUPABASE_ANON_KEY = "anon";
    process.env.JEXXXUS_ACCOUNT_API = "off";

    const status = getVaultConfigStatus();
    expect(status.clerk).toBe(true);
    expect(status.supabaseAnon).toBe(true);
    expect(status.loopbackGuard).toBe(true);
    expect(validateVaultStartup().ok).toBe(true);
  });
});