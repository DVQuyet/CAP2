// Bộ thử tương tác giao diện trên các trang xem thử Frontend/dev/*-preview.html (dữ liệu giả trong trang).
// KHÔNG cần DB, Backend hay LLM: chỉ bật Vite ở cổng riêng :5181, không có globalSetup (không gọi e2e-seed.js).
// Chạy:  cd e2e && npm run test:ui
import { defineConfig, devices } from "@playwright/test";

const PORT = 5181;

export default defineConfig({
  testDir: "./ui",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  outputDir: "test-results/ui",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "vi-VN",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "dien-thoai", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "may-tinh", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    cwd: "../Frontend",
    url: `http://localhost:${PORT}/dev/chat-preview.html`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
