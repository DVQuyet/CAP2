import { chromium } from "@playwright/test"; import fs from "node:fs"; import path from "node:path";
// node montage.mjs out.png width img1 img2 ...
const [,,out,w,...imgs]=process.argv; const b=await chromium.launch(); const p=await b.newPage({viewport:{width:Number(w)*imgs.length+10*imgs.length,height:800}});
await p.setContent('<body style="margin:0;display:flex;gap:10px;align-items:flex-start;background:#0ff">'+imgs.map(i=>`<img style="width:${w}px" src="data:image/png;base64,${fs.readFileSync(i).toString("base64")}">`).join(""));
await p.waitForTimeout(300); await p.screenshot({path:out,fullPage:true}); await b.close();
