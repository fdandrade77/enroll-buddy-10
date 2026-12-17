import { beforeEach, describe, expect, it, vi } from "vitest";
const { createSignedUrl } = vi.hoisted(() => ({ createSignedUrl: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ createSignedUrl }) } } }));
import { materialPath, materialUrl } from "@/lib/course-materials";

describe("private course materials", () => {
  beforeEach(() => vi.stubEnv("VITE_SUPABASE_URL", "https://cloud.example.test"));
  it("supports existing public links without using them for downloads", () => {
    expect(materialPath("https://cloud.example.test/storage/v1/object/public/curso-materiais/curso/a%20b.pdf")).toBe("curso/a b.pdf");
  });
  it("supports newly uploaded object paths", () => {
    expect(materialPath("curso/file.pdf")).toBe("curso/file.pdf");
  });
  it.each(["https://evil.example/file.pdf", "../file.pdf", "/file.pdf", "curso/../file.pdf"])("rejects invalid material %s", (path) => {
    expect(() => materialPath(path)).toThrow();
  });
  it("requests an authorized five-minute download URL", async () => {
    createSignedUrl.mockResolvedValueOnce({ data: { signedUrl: "signed-download" }, error: null });
    await expect(materialUrl("curso/file.pdf")).resolves.toBe("signed-download");
    expect(createSignedUrl).toHaveBeenCalledWith("curso/file.pdf", 300);
  });
  it("does not fall back to a public URL when authorization fails", async () => {
    createSignedUrl.mockResolvedValueOnce({ data: null, error: new Error("denied") });
    await expect(materialUrl("curso/file.pdf")).rejects.toThrow();
  });
});