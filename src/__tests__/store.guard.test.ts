// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { __setStoreForTests, getStore } from "@/data/store";

afterEach(() => {
  vi.unstubAllEnvs();
  __setStoreForTests(undefined);
});

describe("getStore DATA_STORE guard", () => {
  it("throws on Vercel when DATA_STORE is unset (would silently use the throwaway local store)", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DATA_STORE", "");
    expect(() => getStore()).toThrow(/DATA_STORE/);
  });
  it("throws on Vercel when DATA_STORE=local", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DATA_STORE", "local");
    expect(() => getStore()).toThrow(/DATA_STORE=supabase/);
  });
  it("is fine locally without DATA_STORE", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("DATA_STORE", "");
    expect(() => getStore()).not.toThrow();
  });
});
