// useAsyncData có thể gọi loader ở microtask sau khi hộp thoại đã đóng.
export function createAuditRequest(load) {
  let active = false;
  let current = null;

  function cancel() {
    current?.abort();
    current = null;
  }

  function attach() {
    active = true;
    return () => {
      active = false;
      cancel();
    };
  }

  async function run() {
    if (!active) return;
    cancel();
    const controller = new AbortController();
    current = controller;
    try {
      return await load(controller.signal);
    } finally {
      if (current === controller) current = null;
    }
  }

  return { attach, cancel, run };
}
