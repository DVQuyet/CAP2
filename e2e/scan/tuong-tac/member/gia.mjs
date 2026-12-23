// Dữ liệu GIẢ chỉ ở trình duyệt (page.route), không ghi DB: xem trạng thái có dữ liệu.
import { chromium } from "@playwright/test"; import fs from "node:fs";
const OUT=new URL("../../out-tuong-tac/member/",import.meta.url).pathname.replace(/^\/(\w:)/,"$1"); const B="http://localhost:5180";
const state=JSON.parse(fs.readFileSync(process.env.TEMP+"/cap2_member_state.json")); const br=await chromium.launch();
const long="Họp mặt đầu xuân và dâng hương tổ tiên tại nhà thờ họ, mời toàn thể con cháu về dự đông đủ";
const user=JSON.parse(state.origins[0].localStorage.find(x=>x.name==="user").value); const uid=user.account_id||user.id;
const J={
 "/api/member/notifications":{success:true,unread_count:12,notifications:Array.from({length:14},(_,i)=>({id:i+1,title:"Thông báo "+(i+1)+": "+long,message:long+". "+long,is_read:i>11?1:0,created_at:"2026-12-23T08:00:00Z"}))},
 "/api/member/fund/campaigns":{success:true,campaigns:[1,2].map(i=>({id:i,name:"Quỹ khuyến học dòng họ năm 2027 đợt "+i,year:2027,status:"open",deadline:"2027-01-31",amount_per_member:12500000,spent_amount:125000000,balance:1250000000,contribution_unit_definition:"adults_all"}))},
 "/api/member/fund/campaigns/1":{success:true,campaign:{id:1,name:"Quỹ khuyến học",amount_per_member:12500000,bank_name:"Ngân hàng thử",bank_account:"0123456789012",bank_owner:"NGUYEN VAN THU"}},
 "/api/member/fund/transactions":{success:true,transactions:[1,2,3].map(i=>({id:i,type:i%2?"expense":"income",status:"approved",note:long,date:"2026-12-20",amount:125000000,method:"Tiền mặt"}))},
 "/api/member/memories/reader-options":{success:true,readers:Array.from({length:12},(_,i)=>({account_id:i+10,person_id:i+1,display_name:"Trần Nguyễn Thị Hoàng Minh "+i,email:"nguoithan.rat.dai.so"+i+"@example.test"}))},
 "/api/member/memories":{success:true,memories:[{id:1,title:long,content:long,visibility:"selected",reader_count:3,status:"pending",author_name:"Trần Thị Mai",created_by:uid,can_modify:true,author_id:uid,account_id:uid,scheduled_publish_at:"2027-01-01T00:00:00Z",created_at:"2026-12-20T00:00:00Z"}]},
 "/api/member/events":{success:true,events:[{id:1,title:long,status:"ongoing",start_date:"2026-12-25",end_date:"2026-12-28",my_task_count:6,my_completed_task_count:1}]},
 "/api/member/tasks":{success:true,tasks:Array.from({length:8},(_,i)=>({id:i+1,event_id:1,title:"Việc "+(i+1)+" "+long,description:long,status:i%2?"in_progress":"assigned",due_date:"2026-12-25"}))},
};
for(const [v,w,h] of [["m390",390,844],["t768",768,1024],["d1280",1280,800]]){const mob=v!=="d1280";const c=await br.newContext({viewport:{width:w,height:h},isMobile:mob,hasTouch:mob,locale:"vi-VN",storageState:state});const p=await c.newPage();p.setDefaultTimeout(5000);
 await p.route("**/api/member/**",(r)=>{const u=new URL(r.request().url()).pathname;return r.request().method()==="GET"&&J[u]?r.fulfill({json:J[u]}):r.request().method()==="GET"?r.continue():r.abort()});
 p.on("pageerror",e=>console.log(v,"JSERR",e.message));
 const S=async(n,q)=>{await p.waitForTimeout(400);await p.screenshot({path:`${OUT}gia_${v}_${n}.png`});if(q)console.log(v,n,JSON.stringify(await p.evaluate(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height,e.scrollHeight,e.clientHeight,getComputedStyle(e).overflowY,"docW",document.documentElement.scrollWidth,innerWidth]},q)))};
 const st=async(n,f)=>{if(process.argv[2]&&process.argv[2]!==n)return;try{await f()}catch(e){console.log("!!",v,n,e.message.slice(0,300));await S(n+"_LOI")}}; const go=async r=>{await p.goto(B+r);await p.waitForLoadState("networkidle",{timeout:6000}).catch(()=>{});await p.waitForTimeout(400)};
 await st("chuong",async()=>{await go("/user/submissions");await p.click(".notification-bell-button");await S("chuong",".notification-panel")});
 await st("quy",async()=>{await go("/user/fund");await S("quy",".tx-card-v2");await p.screenshot({path:`${OUT}gia_${v}_quy_full.png`,fullPage:true});await p.locator(".campaign-member-v2 .btn-green").first().click();await S("quy_nop",".modal-glass");await p.locator(".modal-glass button[type=submit]").scrollIntoViewIfNeeded();await S("quy_nop_day")});
 await st("kn",async()=>{await go("/user/time-capsule");await p.getByRole("button",{name:/Người được chọn/}).click();await p.locator(".memory-reader-picker").scrollIntoViewIfNeeded();await S("kn_nguoi",".memory-reader-picker");await p.locator(".time-capsule-page button").filter({hasText:"Văn bản"}).first().click();await p.locator(".memory-card").first().scrollIntoViewIfNeeded();await S("kn_the",".memory-card");await p.locator(".memory-action-btn").first().click();await S("kn_sua",".memory-edit-modal")});
 await st("viec",async()=>{await go("/user/tasks");await S("viec",".manager-event-card");await p.locator(".manager-event-card").first().click();await S("viec_modal",".task-modal-card")});
 await c.close()}
await br.close();
