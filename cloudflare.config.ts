import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "bro-xml-app",
    compatibilityDate: "2025-04-04",
    // nodejs_als: AsyncLocalStorage, required by @sentry/cloudflare.
    // nodejs_compat: Node built-ins used by posthog-node in the
    // server-side PostHog middleware (app/middleware/posthog.ts).
    compatibilityFlags: ["nodejs_compat", "nodejs_als"],
    entrypoint: "./workers/app.ts",
    observability: {
      enabled: true,
    },
  },
});
