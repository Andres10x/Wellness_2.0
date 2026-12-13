import tailwind from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
export default defineConfig({
  plugins: [tailwind(), vue()],
  server: { proxy: { "/api": "http://127.0.0.1:3000" } },
});
