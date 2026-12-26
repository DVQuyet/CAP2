// Chạy hook và component thật trong node --test, không cần trình duyệt: tự nạp .jsx, import không đuôi và CSS,
// thay module gọi mạng bằng bản giả, và chạy hook bằng một bộ điều phối tối giản (state, ref, effect, dọn effect).
// Component con không được dựng; test xem cây phần tử mà component trả về (find/findAll).
import { existsSync, readFileSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transformSync } from "esbuild";
import React from "react";

const SRC = new URL("../src/", import.meta.url).href;
const SUFFIXES = ["", ".js", ".jsx", "/index.js", "/index.jsx"];
const stubs = (globalThis.__moduleStubs = new Map());

const isFile = (path) => existsSync(path) && statSync(path).isFile();
const stubSource = (key) => Object.keys(stubs.get(key))
  .map((name) => {
    const target = `globalThis.__moduleStubs.get(${JSON.stringify(key)})[${JSON.stringify(name)}]`;
    const isFunction = typeof stubs.get(key)[name] === "function";
    return `const _${name} = ${isFunction ? `(...args) => ${target}(...args)` : target};\nexport { _${name} as ${name} };`;
  })
  .join("\n");

registerHooks({
  resolve(specifier, context, next) {
    if (stubs.has(specifier)) return { url: `stub:${specifier}`, shortCircuit: true };
    if (!specifier.startsWith(".") || !context.parentURL?.startsWith(SRC)) return next(specifier, context);
    const clean = specifier.split("?")[0];
    if (/\.(css|txt)$/.test(clean)) return { url: "stub:asset", shortCircuit: true };
    const base = fileURLToPath(new URL(clean, context.parentURL));
    const path = SUFFIXES.map((suffix) => base + suffix).find(isFile);
    if (!path) return next(specifier, context);
    const url = pathToFileURL(path).href;
    const key = url.slice(SRC.length);
    return { url: stubs.has(key) ? `stub:${key}` : url, shortCircuit: true };
  },
  load(url, context, next) {
    if (url === "stub:asset") return { format: "module", source: 'export default "";', shortCircuit: true };
    if (url.startsWith("stub:")) return { format: "module", source: stubSource(url.slice(5)), shortCircuit: true };
    if (!url.startsWith(SRC)) return next(url, context);
    const source = readFileSync(fileURLToPath(url), "utf8").replaceAll("import.meta.env", "({})");
    const code = url.endsWith(".jsx") ? transformSync(source, { loader: "jsx", jsx: "automatic" }).code : source;
    return { format: "module", source: code, shortCircuit: true };
  },
});

// Thay module: đường dẫn tính từ src/ (vd. "api/invitationService.js") hoặc tên gói. Gọi TRƯỚC khi import component.
export function stubModule(key, exports) {
  stubs.set(key, exports);
}

export const translate = (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key);
const translation = { t: translate, i18n: { language: "vi", resolvedLanguage: "vi" } };
stubModule("react-i18next", { useTranslation: () => translation, initReactI18next: { type: "3rdParty", init() {} } });

const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
const sameDeps = (a, b) => Boolean(a && b) && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));

// render() chạy hook/component và trả kết quả; view.result luôn là kết quả của lần render mới nhất.
export function mount(render) {
  const slots = [];
  const effects = [];
  let cursor = 0;
  let rendering = false;
  let dirty = false;
  let mounted = true;
  const view = { result: undefined, lateUpdates: 0 };

  const slot = (create) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = create();
    return slots[index];
  };
  const useReducer = (reduce, initial, init) => {
    const cell = slot(() => {
      const created = { value: init ? init(initial) : initial };
      created.dispatch = (action) => {
        if (!mounted) { view.lateUpdates += 1; return; }
        const next = reduce(created.value, action);
        if (Object.is(next, created.value)) return;
        created.value = next;
        dirty = true;
        flush();
      };
      return created;
    });
    return [cell.value, cell.dispatch];
  };
  const memo = (create, deps) => {
    const cell = slot(() => ({}));
    if (!sameDeps(cell.deps, deps)) Object.assign(cell, { value: create(), deps });
    return cell.value;
  };
  const useEffect = (run, deps) => {
    const cell = slot(() => ({}));
    if (!sameDeps(cell.deps, deps)) effects.push({ cell, run, deps });
  };
  const dispatcher = {
    useReducer,
    useState: (initial) => useReducer(
      (value, action) => (typeof action === "function" ? action(value) : action),
      undefined,
      () => (typeof initial === "function" ? initial() : initial),
    ),
    useRef: (initial) => slot(() => ({ current: initial })),
    useMemo: memo,
    useCallback: (fn, deps) => memo(() => fn, deps),
    useEffect,
    useLayoutEffect: useEffect,
    useContext: (context) => context._currentValue,
    useId: () => slot(() => `id-${cursor}`),
  };

  function flush() {
    if (rendering) return;
    rendering = true;
    try {
      do {
        dirty = false;
        cursor = 0;
        effects.length = 0;
        const previous = internals.ReactCurrentDispatcher.current;
        internals.ReactCurrentDispatcher.current = dispatcher;
        try { view.result = render(); } finally { internals.ReactCurrentDispatcher.current = previous; }
        if (dirty) continue;
        for (const { cell, run, deps } of effects.splice(0)) {
          cell.cleanup?.();
          Object.assign(cell, { deps, cleanup: run() });
        }
      } while (dirty);
    } finally {
      rendering = false;
    }
  }

  view.rerender = flush;
  view.unmount = () => {
    slots.forEach((cell) => cell.cleanup?.());
    mounted = false;
  };
  flush();
  return view;
}

// Mọi phần tử trong cây trả về khớp điều kiện.
export function findAll(node, match) {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, match));
  if (!node || typeof node !== "object" || !node.props) return [];
  return [...(match(node) ? [node] : []), ...findAll(node.props.children, match)];
}
export const find = (node, match) => findAll(node, match)[0];

export function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

// Chờ các promise đang treo chạy xong.
export const settle = () => new Promise((resolve) => setImmediate(resolve));

export function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}
