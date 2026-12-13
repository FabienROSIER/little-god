import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.mjs",
  timeout: 150000,
  workers: 1,
  use: {
    baseURL: process.env.PUBLIC_URL || "http://127.0.0.1:4173/little-god/",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--enable-unsafe-swiftshader"],
    },
  },
  webServer: process.env.PUBLIC_URL
    ? undefined
    : {
        command: "npm run preview -- --host 127.0.0.1 --strictPort --bypass-lock",
        url: "http://127.0.0.1:4173/little-god/",
        timeout: 30000,
      },
});
