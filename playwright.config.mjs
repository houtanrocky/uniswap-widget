import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  use: { browserName: "chromium", trace: "retain-on-failure" },
  webServer: ["react", "vue"].map((framework, index) => {
    const port = 4810 + index;
    return {
      command: `pnpm --dir packages/${framework}-uniswap exec vite --host 127.0.0.1 --port ${port} --strictPort`,
      port,
      timeout: 90000,
    };
  }),
});
