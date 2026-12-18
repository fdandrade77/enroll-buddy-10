import { beforeEach, describe, expect, it, vi } from "vitest";
const { download } = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ download }) } } }));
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
  it("downloads with current authorization rather than issuing a signed link", async () => {
    const blob = new Blob(["material"], { type: "application/pdf" });
    const createObjectURL = vi.fn(() => "blob:local-material");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL }));
    download.mockResolvedValueOnce({ data: blob, error: null });
    await expect(materialUrl("curso/file.pdf")).resolves.toBe("blob:local-material");
    expect(download).toHaveBeenCalledWith("curso/file.pdf");
    expect(createObjectURL).toHaveBeenCalledWith(blob);
  });
  it("does not fall back to a public URL when authorization fails", async () => {
    download.mockResolvedValueOnce({ data: null, error: new Error("denied") });
    await expect(materialUrl("curso/file.pdf")).rejects.toThrow();
  });
  it("rechecks access on the next opening after seller removal", async () => {
    download.mockResolvedValueOnce({ data: new Blob(["material"]), error: null });
    await materialUrl("curso/file.pdf");
    download.mockResolvedValueOnce({ data: null, error: new Error("removed") });
    await expect(materialUrl("curso/file.pdf")).rejects.toThrow();
  });
});