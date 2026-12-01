import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [out, chromePath = "C:/Program Files/Google/Chrome/Application/chrome.exe", mode] = process.argv.slice(2);
const base = new URL(process.env.TREE_PREVIEW_URL || "http://localhost:5199/dev/tree-preview.html");

async function openPage(profile) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const [port] = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n");
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = targets.find((target) => target.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* Chrome đang khởi động. */ }
    await delay(200);
  }
  throw new Error("Không mở được trang Chrome");
}

function pageClient(socket) {
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", ({ data }) => {
    const { id, error, result } = JSON.parse(data);
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (error) request.reject(new Error(error.message));
    else request.resolve(result);
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function waitForPreview(send, selector, width, height) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const { result } = await send("Runtime.evaluate", {
      expression: `location.href !== "about:blank" && window.innerWidth === ${width} &&
        window.innerHeight === ${height} && !!document.querySelector(${JSON.stringify(selector)})`,
      returnByValue: true,
    });
    if (result.value) {
      await send("Runtime.evaluate", {
        expression: "Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2500))]).then(() => true)",
        awaitPromise: true,
      });
      // Chờ trình xem thử chọn người và dựng thanh thao tác, hoặc mở menu.
      await delay(1000);
      return;
    }
    await delay(200);
  }
  throw new Error(`Không thấy ${selector} ở ${width}×${height}`);
}

async function withChrome(capture) {
  const profile = await mkdtemp(join(tmpdir(), "tree-shots-"));
  const chrome = spawn(chromePath, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
    "--force-prefers-reduced-motion", "--remote-debugging-port=0",
    `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: "ignore" });
  chrome.on("error", (error) => process.stderr.write(`${error.message}\n`));
  const closed = new Promise((resolve) => chrome.once("close", resolve));
  let socket;
  try {
    socket = new WebSocket(await openPage(profile));
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    await capture(pageClient(socket));
  } finally {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: 0, method: "Browser.close" }));
    socket?.close();
    await Promise.race([closed, delay(1000)]);
    chrome.kill();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

async function shoot(send, name, width, height, url, selector) {
  // Xóa trạng thái thu gọn và đăng nhập mẫu giữa các ảnh.
  await send("Page.navigate", { url: "about:blank" });
  await send("Storage.clearDataForOrigin", { origin: url.origin, storageTypes: "local_storage,session_storage" });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const { errorText } = await send("Page.navigate", { url: url.href });
  if (errorText) throw new Error(errorText);
  await waitForPreview(send, selector, width, height);
  const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const png = Buffer.from(data, "base64");
  if (png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) throw new Error(`Ảnh sai kích thước: ${name}`);
  await writeFile(join(out, `${name}.png`), png);
  process.stdout.write(`${name}.png\n`);
}

const treeCases = {
  traditional_detail_h: "theme=traditional",
  modern_detail_h: "theme=modern",
  dark_detail_h: "theme=dark",
  traditional_detail_v: "theme=traditional&orient=vertical",
  traditional_overview_h: "theme=traditional&mode=overview",
  modern_overview_v: "theme=modern&mode=overview&orient=vertical",
};
const desktopCases = {
  "traditional_chon-nguoi": "theme=traditional&focus=5",
  "dark_chon-nua-the": "theme=dark&focus=6",
  "modern_duong-quan-he": "theme=modern&path=12,8,3,5",
};

await mkdir(out, { recursive: true });
await withChrome(async (send) => {
  if (mode === "confirm") {
    const url = new URL("?section=confirm&lang=en", base);
    await shoot(send, "390_confirm_en", 390, 844, url, '[role="dialog"], [role="alertdialog"]');
    return;
  }
  if (mode === "menu") {
    for (const role of ["admin", "manager"]) {
      const url = new URL("layout-preview.html", base);
      url.search = `role=${role}&menu=1`;
      await shoot(send, `390_${role}_menu`, 390, 844, url, "aside");
    }
    return;
  }
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    const cases = width === 1280 ? { ...treeCases, ...desktopCases } : treeCases;
    for (const [name, query] of Object.entries(cases)) {
      const url = new URL(base);
      url.search = query;
      await shoot(send, `${width}_${name}`, width, height, url, ".fte-cardName");
    }
  }
});
