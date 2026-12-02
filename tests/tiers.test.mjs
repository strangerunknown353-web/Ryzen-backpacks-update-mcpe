import { ItemStack, Container } from "@minecraft/server";
import { openHeldBackpack, storeFromSlot, upgradeBackpack, upgradeStatus } from "./scripts/modules/inventory/backpackInventory.js";
import { TIERS } from "./scripts/modules/data/tierConfig.js";
import { readFileSync } from "fs";
let fails=0; const ok=(c,m)=>{ console.log((c?"PASS ":"FAIL ")+m); if(!c) fails++; };
const mk=()=>{ const inv=new Container(36); const props={}; return { inv, player:{ selectedSlotIndex:0, getComponent:()=>({container:inv}), sendMessage(){}, getDynamicProperty:k=>props[k], setDynamicProperty:(k,v)=>props[k]=v } }; };

// --- upgrade keeps contents/name/id
{ const {inv,player}=mk(); const bp=new ItemStack("ryzenbackpacks:leather_backpack"); bp.nameTag="My Pack"; inv.setItem(0,bp);
  inv.setItem(1,new ItemStack("minecraft:dirt",64)); inv.setItem(2,new ItemStack("minecraft:copper_ingot",3)); inv.setItem(3,new ItemStack("minecraft:chest",2));
  const s=openHeldBackpack(player); storeFromSlot(s,1);
  ok(!upgradeStatus(s).affordable && upgradeBackpack(s)===false && inv.s[0].typeId.includes("leather"), "can't upgrade without materials");
  inv.setItem(4,new ItemStack("minecraft:copper_ingot",2));
  const id=inv.s[0]._props.rb_id;
  ok(upgradeBackpack(s), "upgrade succeeds with materials");
  const up=inv.s[0]; const c=JSON.parse(up._props.rb_contents);
  ok(up.typeId==="ryzenbackpacks:copper_backpack" && up.nameTag==="My Pack" && up._props.rb_id===id, "became Copper, kept name + id");
  ok(c.length===12 && c[0].typeId==="minecraft:dirt" && c[0].amount===64, "contents kept, capacity now 12");
  const left=inv.s.reduce((n,x)=>n+(x&&x.typeId==="minecraft:copper_ingot"?x.amount:0),0);
  ok(left===1 && inv.s[3].amount===1, "exactly 4 copper + 1 chest consumed");
  ok(upgradeStatus(s).next.id==="iron", "next upgrade is Iron");
}
// --- ender shared storage
{ const {inv,player}=mk(); inv.setItem(0,new ItemStack("ryzenbackpacks:ender_backpack")); inv.setItem(5,new ItemStack("ryzenbackpacks:ender_backpack"));
  inv.setItem(1,new ItemStack("minecraft:diamond",10));
  const s=openHeldBackpack(player); storeFromSlot(s,1);
  ok(JSON.parse(player.getDynamicProperty("rb_ender_contents"))[0].amount===10, "ender contents saved on player");
  ok(inv.s[0]._props.rb_contents===undefined, "nothing stored on the item itself");
  player.selectedSlotIndex=5; const s2=openHeldBackpack(player);
  ok(s2.contents()[0].typeId==="minecraft:diamond", "a second Ender Backpack sees the same items");
  ok(!upgradeStatus(s2), "ender backpack has no upgrade path");
}
// --- JS and Python tier lists agree
{ const py=readFileSync(new URL("tools/sync_tiers.py", process.env.RB_REPO + "/"),"utf8");
  const pyIds=[...py.matchAll(/^    "(\w+)":\s+\(/gm)].map(m=>m[1]).filter(x=>!["belt_pouch","quiver","backpack_lock","sleeping_roll","backpack_guide"].includes(x)).concat(["pouch","quiver"]).sort();
  ok(JSON.stringify(pyIds)===JSON.stringify(TIERS.map(t=>t.id).sort()), `tier ids match JS/Python (${pyIds.length})`); }
console.log(fails? `${fails} FAILED`:"ALL PASSED");
