import { createPendingLayout, LAYOUT_BATCH_SIZE, pendingLayoutCount } from "./treeEditorOps.js";

const FLUSH_DELAY_MS = 10000;

// Mỗi dòng họ có hàng đợi riêng. Khi rời cây, gửi nốt phần chờ sau lần ghi đang chạy;
// lần gửi đó lỗi thì thử lại đúng một lần rồi thôi (không để timer chạy mãi sau khi cây đã gỡ).
export function createLayoutWriter({ enqueue, build, save, restore, onError }, timers = globalThis) {
  let pending = createPendingLayout();
  let timer = null;
  let inFlight = null;
  let active = false;
  let revision = 0;
  let lastRetry = false;

  function clearTimer() {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
  }

  function schedule() {
    clearTimer();
    timer = timers.setTimeout(flush, FLUSH_DELAY_MS);
  }

  async function flush() {
    clearTimer();
    if (inFlight) return inFlight;
    if (!pendingLayoutCount(pending)) return true;
    const batch = build(pending);
    const version = revision;
    pending = createPendingLayout();
    inFlight = write(batch, version);
    try {
      return await inFlight;
    } finally {
      inFlight = null;
      if (pendingLayoutCount(pending) && timer === null) {
        if (active || lastRetry) schedule();
        else void flush();
      }
    }
  }

  async function write(batch, version) {
    try {
      await save(batch);
      return true;
    } catch (error) {
      if (version !== revision || (!active && lastRetry)) return false;
      lastRetry = !active;
      restore(pending, batch);
      if (active) onError(error);
      return false;
    }
  }

  function enqueueLayoutChanges(changes = {}) {
    if (!active) return;
    enqueue(pending, changes);
    if (pendingLayoutCount(pending) >= LAYOUT_BATCH_SIZE) void flush();
    else schedule();
  }

  function resetPendingLayout() {
    revision += 1;
    pending = createPendingLayout();
    clearTimer();
  }

  function attach() {
    active = true;
    lastRetry = false;
    return () => {
      active = false;
      void flush();
    };
  }

  return { attach, enqueueLayoutChanges, flushLayoutChanges: flush, resetPendingLayout };
}
