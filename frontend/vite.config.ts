import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const visitorProxy = { "/v1/visitor": process.env.VISITOR_GATEWAY_ORIGIN || "http://127.0.0.1:8000" };

export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5173, proxy: visitorProxy },
  preview: { host: "127.0.0.1", port: 4173, proxy: visitorProxy },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
  },
});
