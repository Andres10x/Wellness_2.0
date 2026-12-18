import tailwind from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { paths } from "./src/health/paths";

export default defineConfig({
  plugins: [
    tailwind(),
    vue(),
    {
      name: "kinwell-static-routes",
      apply: "build",
      // GitHub Pages serves directory indexes and has no SPA rewrite rule.
      generateBundle: {
        order: "post",
        handler(_, bundle) {
          const index = bundle["index.html"];
          if (index?.type !== "asset") this.error("Missing app entry page");
          for (const path of Object.values(paths)) {
            if (path === paths.tree) continue;
            this.emitFile({
              type: "asset",
              fileName: path.slice(1) + "index.html",
              source: index.source,
            });
          }
        },
      },
    },
  ],
  server: { proxy: { "/api": "http://127.0.0.1:3000" } },
});
