import type { KnipConfig } from "knip";

const config: KnipConfig = {
  entry: [
    "src/app/**/{page,layout,route,error,global-error,not-found,robots,sitemap,manifest}.{ts,tsx}",
    "src/{proxy,instrumentation,instrumentation-client}.ts",
    "scripts/*.ts",
    "e2e/*.{ts,mts}",
    // The API's definition finds its schemas by their exported names (openapi-gen.config.mts).
    "src/server/openapi/**/*.ts",
    "src/shared/domain/schemas/*.ts",
    "src/server/auth/schemas.ts",
  ],
  project: ["src/**/*.{ts,tsx}", "scripts/**/*.ts", "tests/**/*.ts", "e2e/**/*.ts"],
  ignoreExportsUsedInFile: true,
  // Vercel CI runs turbo.json's tasks with it.
  ignoreDependencies: ["turbo"],
};

export default config;
