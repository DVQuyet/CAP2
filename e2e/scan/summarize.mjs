import fs from "node:fs"; import path from "node:path";
const out = "out"; const rows = [];
for (const vp of fs.readdirSync(out)) for (const role of fs.readdirSync(path.join(out, vp))) {
  const f = path.join(out, vp, role, "ket-qua.json"); if (!fs.existsSync(f)) continue;
  for (const e of JSON.parse(fs.readFileSync(f, "utf8"))) rows.push(e);
}
const n = (a) => (a ? a.length : 0);
console.log("vp|role|route|final|ovfX|off|covered|nestInt|clip|small|fixOv|nestScr|img|dupId|noName|errB|pgErr|con|bad");
for (const e of rows) { const t = e.top || {}; const b = e.bottom || {};
  console.log([e.viewport, e.role, e.route, e.finalUrl === e.route ? "" : e.finalUrl, t.overflowX ? t.overflowX.scrollWidth : "", n(t.offscreen), n(t.covered) + n(b.covered), n(t.nestedInteractive), n(t.clippedText), n(t.smallTargets), n(t.fixedOverlap) + n(b.fixedOverlap), n(t.nestedScroll), n(t.brokenImages), n(t.duplicateIds), n(t.emptyButtons), e.errorBoundary ? "Y" : "", n(e.log?.pageErrors), n(e.log?.console), n(e.log?.badRequests), e.scanError ? "SCANERR" : ""].join("|"));
}
