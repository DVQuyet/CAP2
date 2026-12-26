// Thứ nặng không chặn màn hình đầu: layout không kéo theo cửa sổ trợ lý, ảnh dưới màn hình đầu chỉ tải khi cuộn tới,
// chunk tải lười không bị đưa vào danh sách tải nền của PWA. Chỉ đọc mã nguồn và cấu hình, không cần trình duyệt.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const read = (path) => readFileSync(join(SRC, path), "utf8");
const rel = (path) => relative(SRC, path).split("\\").join("/");
const isFile = (path) => existsSync(path) && statSync(path).isFile();

// import/export tĩnh tới file tương đối; import("...") động không tính vì trình duyệt chỉ tải khi mã chạy tới.
const STATIC_IMPORT = /^\s*(?:import|export)\s+(?:[^"';]*?\sfrom\s+)?["'](\.{1,2}\/[^"']+)["']/gm;

function staticClosure(entry) {
  const seen = new Set();
  const queue = [join(SRC, entry)];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.jsx?$/.test(file)) continue;
    for (const [, specifier] of readFileSync(file, "utf8").matchAll(STATIC_IMPORT)) {
      const base = resolve(dirname(file), specifier);
      const target = ["", ".js", ".jsx", "/index.js", "/index.jsx"].map((suffix) => base + suffix).find(isFile);
      assert.ok(target, `${rel(file)}: không tìm thấy ${specifier}`);
      queue.push(target);
    }
  }
  return [...seen].map(rel);
}

test("hai layout có nút mở trợ lý ngay nhưng không kéo theo cửa sổ trò chuyện", () => {
  const windowOnly = staticClosure("features/ai-chat/components/ChatWindow.jsx");
  for (const layout of ["layouts/MemberLayout.jsx", "layouts/ManagerLayout.jsx"]) {
    const files = staticClosure(layout);
    assert.ok(files.includes("features/ai-chat/components/AIChatGateway.jsx"), `${layout} phải có nút mở trợ lý`);
    assert.ok(files.includes("features/ai-chat/components/LazyChatWindow.jsx"), layout);
    for (const heavy of ["ChatWindow", "ChatComposer", "MessageBubble", "VoiceInputButton", "RelationshipCard"]) {
      assert.ok(windowOnly.includes(`features/ai-chat/components/${heavy}.jsx`), `${heavy} thuộc cửa sổ trò chuyện`);
      assert.ok(!files.includes(`features/ai-chat/components/${heavy}.jsx`), `${layout} không được nạp tĩnh ${heavy}`);
    }
    assert.ok(!files.includes("features/ai-chat/hooks/useChatConversation.js"), layout);
  }
});

test("cửa sổ trò chuyện tải bằng React.lazy + Suspense, hỏng thì báo trong khung chứ không trắng trang", () => {
  const lazyWindow = read("features/ai-chat/components/LazyChatWindow.jsx");
  assert.match(lazyWindow, /lazy\(importChatWindow\)/);
  assert.match(read("features/ai-chat/components/chatWindowLoader.js"), /importChatWindow = \(\) => import\("\.\/ChatWindow"\)/);
  assert.match(lazyWindow, /<Suspense fallback=\{<WindowLoading \/>\}>/);
  assert.match(lazyWindow, /getDerivedStateFromError/);
  assert.doesNotMatch(lazyWindow, /from "\.\/ChatWindow"/);

  const gateway = read("features/ai-chat/components/AIChatGateway.jsx");
  assert.doesNotMatch(gateway, /from "\.\/ChatWindow"/);
  // Cửa sổ chỉ dựng khi open: trước lần bấm đầu tiên React không chạm tới phần lười nên chưa tải mã.
  assert.match(gateway, /\{open \? \(\s*<LazyChatWindow/);
  assert.match(gateway, /className="ai-chat-btn"/);
  assert.match(gateway, /onPointerEnter=\{preloadChatWindow\}/);
});

test("trang công khai: ảnh dưới màn hình đầu tải lười, giải mã không chặn, có khung giữ chỗ", () => {
  const lazyImage = read("features/public/landing/LazyImage.jsx");
  for (const attribute of [/loading="lazy"/, /decoding="async"/, /width=\{width\}/, /height=\{height\}/, /width = 512, height = 512/]) {
    assert.match(lazyImage, attribute);
  }
  assert.match(read("features/public/landing/LazyImage.css"), /\.lazy-image\s*\{\s*height:\s*auto;/);

  const fallback = read("features/public/landing/FallbackImage.jsx");
  assert.match(fallback, /loading=\{lazy \? "lazy" : undefined\}/);
  assert.match(fallback, /decoding="async"/);
  assert.match(fallback, /lazy = false/);

  // Không còn thẻ <img> viết tay ở trang công khai: mọi ảnh đi qua LazyImage hoặc FallbackImage.
  const pagesDir = join(SRC, "features/public/pages");
  for (const name of readdirSync(pagesDir).filter((file) => file.endsWith(".jsx"))) {
    assert.doesNotMatch(readFileSync(join(pagesDir, name), "utf8"), /<img\b/, name);
  }
  assert.match(read("features/public/pages/AboutSection.jsx"), /<LazyImage src=\{merged\.image_url\}/);
  assert.match(read("features/public/pages/LandingFeatureSection.jsx"), /<LazyImage src=\{merged\.image_url\}/);
  assert.equal(read("features/public/pages/FeatureDetailPage.jsx").match(/<LazyImage\b/g).length, 3);
});

test("ảnh đầu trang không tải lười: ảnh nền hero, hai bài tin đầu và ảnh đầu bài viết", () => {
  // Hero là ảnh nền CSS nên trình duyệt tải ngay; không được đổi sang ảnh lười.
  const hero = read("features/public/pages/HeroBanner.jsx");
  assert.match(hero, /className="hero-banner"/);
  assert.doesNotMatch(hero, /LazyImage|loading=|\blazy\b/);

  const news = read("features/public/pages/NewsDetailPage.jsx");
  assert.match(news, /<FallbackImage lazy=\{index >= 2\} src=\{post\.image_url\}/);
  assert.match(news, /<FallbackImage lazy src=\{item\.image_url\}/);
  assert.match(read("features/public/pages/NewsArticlePage.jsx"), /<FallbackImage className="news-article-image" src=/);

  // Khung của ảnh tin do CSS giữ sẵn, nên ảnh tải lười không làm xô bố cục.
  const css = readFileSync(join(SRC, "app/App.css"), "utf8");
  assert.match(css, /\.news-card img \{[^}]*aspect-ratio:/);
  assert.match(css, /\.latest-item img \{[^}]*width: 56px;[^}]*height: 56px;/);
  assert.match(css, /\.preservation-media img \{[^}]*height: 170px;/);
});

test("vite: thư viện lớn tách riêng, chunk tải lười không vào danh sách tải nền của PWA", () => {
  const config = readFileSync(join(SRC, "../vite.config.js"), "utf8");
  const lazyChunks = config.match(/const LAZY_CHUNKS = \[([\s\S]*?)\]/)[1];
  for (const name of ["vendor-charts", "FamilyTreeEditor", "AIChatGateway", "ChatWindow", "en"]) {
    assert.ok(lazyChunks.includes(`"${name}"`), `${name} phải nằm trong LAZY_CHUNKS`);
  }
  for (const chunk of ["vendor-charts", "vendor-react", "vendor-i18n"]) assert.ok(config.includes(`return "${chunk}"`), chunk);
  // Giữ nguyên các khóa PWA/workbox mà bản cài đặt và chế độ ngoại tuyến dựa vào.
  for (const key of ['registerType: "autoUpdate"', "cleanupOutdatedCaches: true", 'navigateFallback: "/index.html"',
    "globIgnores: LAZY_CHUNKS", "runtimeCaching: [lazyAssetCache]", 'handler: "CacheFirst"']) {
    assert.ok(config.includes(key), key);
  }
});

test("lời báo khi mở trợ lý có đủ ở cả hai ngôn ngữ", () => {
  for (const lang of ["vi", "en"]) {
    const { aiChat, common } = JSON.parse(read(`i18n/locales/${lang}.json`));
    for (const value of [aiChat.windowLoading, aiChat.windowLoadFailed, common.reload, common.close]) {
      assert.ok(typeof value === "string" && value.length > 0, lang);
    }
  }
});
