import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

export function validateProductionEnvironment(env: Record<string, string | undefined>) {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  let validUrl = false;
  try {
    const parsed = new URL(url ?? "");
    validUrl = ["http:", "https:"].includes(parsed.protocol) && Boolean(parsed.hostname);
  } catch {
    // A missing or malformed URL must stop publication, not crash the browser.
  }
  if (!validUrl || !key?.trim()) {
    throw new Error(
      "Publicação interrompida: configure VITE_SUPABASE_URL com uma URL HTTP/HTTPS válida e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de compilação. Gere novamente os arquivos antes de enviar à Hostinger.",
    );
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  if (command === "build") {
    validateProductionEnvironment(loadEnv(mode, process.cwd(), "VITE_"));
  }
  return {
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  };
});
