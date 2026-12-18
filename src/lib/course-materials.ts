import { supabase } from "@/integrations/supabase/client";

/** Accept both legacy storage URLs and new object paths, never arbitrary URLs. */
export function materialPath(stored: string): string {
  let path = stored;
  if (/^https?:\/\//i.test(stored)) {
    const url = new URL(stored);
    const prefix = /^\/storage\/v1\/object\/(?:public|sign|authenticated)\/curso-materiais\//;
    if (url.origin !== new URL(import.meta.env.VITE_SUPABASE_URL).origin || !prefix.test(url.pathname)) {
      throw new Error("Material inválido");
    }
    path = decodeURIComponent(url.pathname.replace(prefix, ""));
  }
  if (!path || path.startsWith("/") || path.includes("\\") || path.split("/").some((part) => part === ".." || part === ".")) {
    throw new Error("Material inválido");
  }
  return path;
}

export async function materialUrl(stored: string): Promise<string> {
  // Each opening performs an authenticated read subject to current access policies.
  // Never issue a bearer link that continues authorizing new requests after removal.
  const { data, error } = await supabase.storage.from("curso-materiais").download(materialPath(stored));
  if (error || !data) throw new Error("Não foi possível abrir o material");
  return URL.createObjectURL(data);
}