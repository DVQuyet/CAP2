// Cấu hình quét giao diện: KHÔNG tự bật máy chủ và KHÔNG seed lại (dùng 3 máy chủ đã bật sẵn), để nhiều lượt quét chạy song song được.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: process.env.SCAN_MATCH || "scan.spec.mjs",
  fullyParallel: true,
  workers: Number(process.env.SCAN_WORKERS || 4),
  retries: 0,
  timeout: 15 * 60_000,
  reporter: "list",
  use: { baseURL: "http://localhost:5180", locale: "vi-VN", ...devices["Desktop Chrome"] },
});
