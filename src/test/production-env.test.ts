// @vitest-environment node
import { describe, expect, it } from "vitest";
import { validateProductionEnvironment } from "../../vite.config";

describe("production publication environment", () => {
  it("rejects missing configuration before producing a broken publication", () => {
    expect(() => validateProductionEnvironment({})).toThrow("Publicação interrompida");
  });

  it.each(["undefined", "", "backend.example", "ftp://backend.example"])(
    "rejects invalid backend URL %s",
    (url) => {
      expect(() => validateProductionEnvironment({
        VITE_SUPABASE_URL: url,
        VITE_SUPABASE_PUBLISHABLE_KEY: "public-test-key",
      })).toThrow("Publicação interrompida");
    },
  );

  it("rejects a missing publishable key", () => {
    expect(() => validateProductionEnvironment({
      VITE_SUPABASE_URL: "https://backend.example",
      VITE_SUPABASE_PUBLISHABLE_KEY: "  ",
    })).toThrow("Publicação interrompida");
  });

  it("accepts valid public connection settings", () => {
    expect(() => validateProductionEnvironment({
      VITE_SUPABASE_URL: "https://backend.example",
      VITE_SUPABASE_PUBLISHABLE_KEY: "public-test-key",
    })).not.toThrow();
  });
});