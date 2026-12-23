import fs from "node:fs"; import path from "node:path";
const out = "out"; const agg = {};
const add = (kind, key, where) => { agg[kind] ??= {}; (agg[kind][key] ??= new Set()).add(where); };
for (const vp of fs.readdirSync(out)) for (const role of fs.readdirSync(path.join(out, vp))) {
  const f = path.join(out, vp, role, "ket-qua.json"); if (!fs.existsSync(f)) continue;
  for (const e of JSON.parse(fs.readFileSync(f, "utf8"))) { const w = `${vp}:${e.route}`; const t = e.top || {};
    for (const c of [...(t.covered || []), ...(e.bottom?.covered || [])]) add("covered", `${c.el}  <= bị che bởi ${c.by} [${c.byPosition} z=${c.byZ}]`, w);
    for (const c of t.offscreen || []) add("offscreen", `${c.el} @${c.rect} ${c.position}`, w);
    for (const c of t.nestedInteractive || []) add("nestedInteractive", `${c.inner}  trong  ${c.outer}`, w);
    for (const c of [...(t.fixedOverlap || []), ...(e.bottom?.fixedOverlap || [])]) add("fixedOverlap", `${c.a} z=${c.aZ} @${c.aRect}  X  ${c.b} z=${c.bZ} @${c.bRect}`, w);
    for (const c of t.clippedText || []) add("clippedText", `${c.el} (${c.cut})`, w);
    for (const c of t.duplicateIds || []) add("duplicateIds", c, w);
    for (const c of t.brokenImages || []) add("brokenImages", c, w);
    for (const c of e.log?.console || []) add("console", c, w);
    for (const c of e.log?.badRequests || []) add("badRequests", c, w);
    if (vp === "m390") for (const c of t.smallTargets || []) add("smallTargets", `${c.el} ${c.size}`, w);
  }
}
const only = process.argv[2];
for (const [kind, items] of Object.entries(agg)) { if (only && !only.split(",").includes(kind)) continue;
  console.log(`\n## ${kind} (${Object.keys(items).length} loại)`);
  for (const [key, where] of Object.entries(items).sort((a, b) => b[1].size - a[1].size).slice(0, Number(process.argv[3] || 40))) { const w = [...where]; console.log(`- [${w.length} trang] ${key}\n    vd: ${w.slice(0, 3).join(", ")}`); }
}
