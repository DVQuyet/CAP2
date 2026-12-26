export function getPlanCodeKey(planCodeOrName) {
  return (
    String(planCodeOrName || "")
      .trim()
      .toLowerCase()
      .replace(/family\s*plus/g, "plus")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "unknown"
  );
}
