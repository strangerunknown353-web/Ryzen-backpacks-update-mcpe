import { ItemStack, Container, EnchantmentType } from "@minecraft/server";
import { openHeldBackpack, storeFromSlot, takeFromSlot, depositAll, takeAll, sortContents } from "./scripts/modules/inventory/backpackInventory.js";
import { slotIcon } from "./scripts/modules/ui/slotDisplay.js";
let fails=0; const ok=(c,m)=>{ console.log((c?"PASS ":"FAIL ")+m); if(!c) fails++; };
const inv=new Container(36); const msgs=[];
const player={ selectedSlotIndex:0, getComponent:()=>({container:inv}), sendMessage:m=>msgs.push(m) };
const count=(id)=>inv.s.reduce((n,s)=>n+(s&&s.typeId===id?s.amount:0),0);
// v2-style backpack with existing contents (no id)
const bp=new ItemStack("ryzenbackpacks:leather_backpack"); bp.setDynamicProperty("rb_contents", JSON.stringify([{typeId:"minecraft:dirt",amount:10},null,null]));
inv.setItem(0,bp);
inv.setItem(1,new ItemStack("minecraft:dirt",60)); inv.setItem(2,new ItemStack("minecraft:stone",64)); inv.setItem(3,new ItemStack("minecraft:stone",5));
const sw=new ItemStack("minecraft:diamond_sword"); sw._dmg.damage=100; sw._ench.push({type:new EnchantmentType("sharpness"),level:5}); sw.nameTag="Slicer"; inv.setItem(4,sw);
inv.setItem(5,new ItemStack("minecraft:white_shulker_box"));
const s=openHeldBackpack(player);
const contents=()=>s.contents();
ok(contents().length===9 && contents()[0].amount===10, "v2 contents preserved & padded to capacity 9 (v2 would have wiped them)");
// Many sequential operations — the v2 bug broke on the 2nd
for (const slot of [1,2,3,4]) storeFromSlot(s, slot);
ok(count("minecraft:dirt")===0 && contents()[0].amount===64 && contents().some(e=>e&&e.typeId==="minecraft:dirt"&&e.amount===6), "dirt merged into existing stack (10+60 -> 64+6)");
ok(count("minecraft:stone")===0, "2nd/3rd store worked (v2 lost items here)");
ok(contents().filter(e=>e&&e.typeId==="minecraft:stone").reduce((a,e)=>a+e.amount,0)===69, "stone 64+5 stored");
ok(!msgs.some(m=>m.includes("Couldn't find")), "no 'couldn't find backpack' errors");
const r=storeFromSlot(s,5); ok(r.moved===0 && inv.s[5], "shulker box refused and kept in inventory");
// take sword back, verify data
const swordIdx=contents().findIndex(e=>e&&e.typeId==="minecraft:diamond_sword");
takeFromSlot(s,swordIdx); const back=inv.s.find(x=>x&&x.typeId==="minecraft:diamond_sword");
ok(back && back.nameTag==="Slicer" && back._dmg.damage===100 && back._ench.length===1, "sword round-trips name/durability/enchant");
ok(!contents().some(e=>e&&e.typeId==="minecraft:diamond_sword"), "sword removed from backpack (no dupe)");
// moved backpack mid-session
inv.setItem(20, inv.getItem(0)); inv.setItem(0, new ItemStack("ryzenbackpacks:leather_backpack"));
const before=JSON.stringify(inv.s[0]._props);
const di=contents().findIndex(e=>e&&e.typeId==="minecraft:dirt"); takeFromSlot(s,di,3);
ok(JSON.stringify(inv.s[0]._props)===before, "a different backpack in the old slot is NOT overwritten");
ok(count("minecraft:dirt")===3, "partial take of 3 works after backpack moved slots");
// remove backpack entirely -> no change to inventory
const saved=inv.s[20]; inv.setItem(20,undefined); const dirtBefore=count("minecraft:dirt");
ok(takeFromSlot(s,0)===0 && count("minecraft:dirt")===dirtBefore, "backpack gone -> no item handed out (v2 duplicated here)");
inv.setItem(20,saved);
// sort
sortContents(s); const c=contents(); ok(c[0]&&c[0].typeId==="minecraft:dirt" && c.slice(c.findIndex(e=>!e)).every(e=>!e), "sort merges + compacts");
// deposit all keeps hotbar
inv.setItem(8,new ItemStack("minecraft:dirt",1)); inv.setItem(30,new ItemStack("minecraft:ender_pearl",16));
const d=depositAll(s); ok(inv.s[8] && !inv.s[30] && d.moved===16, "deposit keeps hotbar, moves main inventory");
// fill until full
for(let i=9;i<36;i++) if(i!==20) inv.setItem(i,new ItemStack("minecraft:stone",64));
const d2=depositAll(s); ok(d2.full && contents().every(e=>e), "deposit stops when backpack full");
ok(inv.s[20].getLore()[0].includes("9§7/9"), "tooltip lore shows usage: "+inv.s[20].getLore().join(" | "));
// take all with full inventory
for(let i=1;i<8;i++) inv.setItem(i,new ItemStack("minecraft:stone",64)); const ta=takeAll(s); ok(ta.left>0, "take all leaves what doesn't fit");
ok(slotIcon({typeId:"minecraft:cooked_beef"})==="textures/items/beef_cooked" && slotIcon({typeId:"minecraft:stone"})==="textures/blocks/stone","icons");
console.log(fails? `${fails} FAILED`:"ALL PASSED");
