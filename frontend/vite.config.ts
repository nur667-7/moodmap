import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const PUBLIC_PAGES = ["/welcome", "/", "/help", "/explore", "/plan", "/collections", "/about", "/privacy", "/terms"];

/** sitemap.xml и robots.txt со ссылкой на него; SITE_URL задаётся при сборке на хостинге. */
function sitemap(site: string | undefined, outDir: string): Plugin {
  return {
    name: "moodmap-sitemap",
    apply: "build",
    // абсолютные URL для canonical и Open Graph; без SITE_URL остаются относительными
    transformIndexHtml: (html) => site
      ? html.replaceAll("__SITE__", site.replace(/\/$/, ""))
      : html.replace(/\s*<link rel="canonical"[^>]*>/, "").replace(/\s*<meta property="og:(url|image)"[^>]*>/g, "").replaceAll("__SITE__", ""),
    closeBundle() {
      if (!site) return;
      const base = site.replace(/\/$/, "");
      const urls = PUBLIC_PAGES.map((p) => `  <url><loc>${base}${p}</loc></url>`).join("\n");
      writeFileSync(resolve(outDir, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
      writeFileSync(resolve(outDir, "robots.txt"),
        `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /me\nDisallow: /settings\nDisallow: /saved\nSitemap: ${base}/sitemap.xml\n`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), "") };
  const outDir = resolve(__dirname, env.OUT_DIR ?? "../backend/src/main/resources/static");
  // MOODMAP_NO_MINIFY=1 — локальный обход: esbuild на этой машине не может удалять temp-файлы
  const noMin = env.MOODMAP_NO_MINIFY === "1";
  return {
    plugins: [react(), sitemap(env.SITE_URL, outDir)],
    server: { proxy: { "/api": "http://localhost:8080" } },
    build: {
      outDir,
      emptyOutDir: true,
      target: noMin ? "esnext" : "es2020",
      minify: !noMin,
      cssMinify: !noMin,
      rollupOptions: { output: { manualChunks: { leaflet: ["leaflet", "react-leaflet"] } } },
    },
  };
});
