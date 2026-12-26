import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Chỉ khi chạy dev: trả /sw.js là một service worker tự gỡ. Trình duyệt từng mở bản build (PWA) trên localhost
// sẽ tự cập nhật sang worker này, xóa bộ nhớ đệm, gỡ đăng ký và tải lại trang -> hiện đúng code đang chạy.
const devServiceWorkerKillSwitch = {
    name: "dev-service-worker-kill-switch",
    apply: "serve",
    configureServer(server) {
        server.middlewares.use("/sw.js", (req, res) => {
            res.setHeader("Content-Type", "application/javascript; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end([
                "self.addEventListener('install', () => self.skipWaiting());",
                "self.addEventListener('activate', (event) => {",
                "  event.waitUntil((async () => {",
                "    const keys = await caches.keys();",
                "    await Promise.all(keys.map((key) => caches.delete(key)));",
                "    await self.registration.unregister();",
                "    const clients = await self.clients.matchAll({ type: 'window' });",
                "    clients.forEach((client) => client.navigate(client.url));",
                "  })());",
                "});",
            ].join("\n"));
        });
    },
};

// Chunk nặng chỉ một số trang hoặc vai trò dùng: không tải nền ngay lần vào đầu, dùng tới mới lưu.
const LAZY_CHUNKS = [
    "vendor-charts", "ManagerDashboardCharts", "FamilyTreeEditor", "ManagerGenealogy", "ClanFundPage", "TaskManagementPage",
    "TimeCapsulePage", "BillingPage", "AccountPage", "GeneralPosts", "AIChatGateway", "ChatWindow", "manager", "en",
].map((name) => `assets/${name}-*`);

// Tên tệp trong /assets/ có mã băm nên lấy từ bộ nhớ là đủ. Vercel trả index.html (200) cho chunk của bản cũ đã gỡ:
// không được lưu HTML đó dưới tên tệp .js.
const lazyAssetCache = {
    urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/assets/"),
    handler: "CacheFirst",
    options: {
        cacheName: "lazy-assets",
        expiration: { maxEntries: 80, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true },
        plugins: [{
            cacheWillUpdate: async ({ response }) =>
                (response.status === 200 && !(response.headers.get("content-type") || "").includes("text/html") ? response : null),
        }],
    },
};

export default defineConfig({
    plugins: [
        devServiceWorkerKillSwitch,
        react(),
        VitePWA({
            registerType: "autoUpdate",
            workbox: {
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
                navigateFallback: "/index.html",
                globIgnores: LAZY_CHUNKS,
                runtimeCaching: [lazyAssetCache],
            },
            manifest: {
                name: "CAP2 - Gia phả Việt",
                short_name: "CAP2",
                description: "Ứng dụng quản lý gia phả, sự kiện, bài viết và quỹ dòng họ.",
                lang: "vi",
                theme_color: "#7c2d12",
                background_color: "#ffffff",
                display: "standalone",
                orientation: "portrait",
                start_url: "/",
                scope: "/",
                icons: [
                    {
                        src: "/icon-192.png",
                        sizes: "192x192",
                        type: "image/png",
                    },
                    {
                        src: "/icon-512.png",
                        sizes: "512x512",
                        type: "image/png",
                    },
                ],
            },
        }),
    ],
    build: {
        rollupOptions: {
            output: {
                // Tách thư viện lớn ra chunk riêng để cache lâu và không nằm trong bundle vào trang đầu.
                manualChunks(id) {
                    if (!id.includes("node_modules")) return undefined;
                    if (/node_modules[/](recharts|d3-|victory-vendor)/.test(id)) return "vendor-charts";
                    if (/node_modules[/](react-dom|react-router|react-router-dom|react|scheduler)[/]/.test(id)) return "vendor-react";
                    if (/node_modules[/](i18next|react-i18next|i18next-browser-languagedetector)/.test(id)) return "vendor-i18n";
                    return undefined;
                },
            },
        },
    },
    server: {
        proxy: {
            "/api": {
                target: "http://localhost:3000",
                changeOrigin: true,
            },
        },
    },
});
