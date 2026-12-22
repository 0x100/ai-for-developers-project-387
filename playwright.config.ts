import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
export default defineConfig({
  testDir: "./test",
  testMatch: "*.spec.ts",
  use: { baseURL },
  webServer: {
    command: "npm start",
    url: baseURL,
    env: { PORT: "4173" },
  },
});
