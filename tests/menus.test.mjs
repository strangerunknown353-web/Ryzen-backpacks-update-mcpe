import { ItemStack, Container } from "@minecraft/server";
import { script } from "@minecraft/server-ui";
import { openBackpackAt } from "./scripts/modules/inventory/backpackInventory.js";
import { openBackpackMenu } from "./scripts/modules/ui/backpackMenu.js";
import { openGuide } from "./scripts/modules/guide.js";
let fails=0; const ok=(c,m)=>{ console.log((c?"PASS ":"FAIL ")+m); if(!c) fails++; };
const inv=new Container(36); const eq={}; const props={}; const msgs=[];
const player={ id:"p", name:"Alex", selectedSlotIndex:0, location:{x:0,y:64,z:0}, dimension:{spawnParticle(){}, spawnItem(){}},
  getComponent:(n)=> n==="minecraft:inventory"?{container:inv}: n==="minecraft:equippable"?{getEquipment:(s)=>eq[s]?.clone(), setEquipment:(s,v)=>{eq[s]=v?.clone();}}:undefined,
  sendMessage:(m)=>msgs.push(m), playSound(){}, getDynamicProperty:k=>props[k], setDynamicProperty:(k,v)=>props[k]=v };
// Script: a list of steps; each step = (form) => response
const run = async (steps) => { let i=0; script.log=[]; script.next=(f)=>{ const st=steps[i++]; if(!st) return {canceled:true}; return st(f); }; };
const click = (re) => (f) => { const idx=f.buttons.findIndex(b=>re.test(b)); if(idx<0) throw new Error(`no button ${re} in [${f.buttons.join(" | ")}]`); return {selection:idx}; };
const modal = (...vals) => () => ({ formValues: vals });

inv.setItem(0,new ItemStack("ryzenbackpacks:copper_backpack"));
const items=["minecraft:dirt","minecraft:stone","minecraft:diamond","minecraft:oak_planks","minecraft:cobblestone","minecraft:iron_ingot"];
items.forEach((id,i)=>inv.setItem(10+i,new ItemStack(id,32)));
inv.setItem(1,new ItemStack("minecraft:iron_ingot",4)); inv.setItem(2,new ItemStack("minecraft:chest",1)); inv.setItem(3,new ItemStack("ryzenbackpacks:backpack_lock",1));
const s=openBackpackAt(player,0);
try {
  await run([click(/Deposit Inventory/), click(/Store Item/), click(/« Back/), click(/Sort/), click(/Take Some/), click(/diamond/), modal(5),
             click(/Search/), modal("cobble"), click(/cobblestone/), click(/« Back/), click(/Upgrade to Iron/), click(/Upgrade!/),
             click(/Ore Stash|Lock\n/), click(/Settings/), modal(true,false,true,true,true), click(/Close/)]);
  await openBackpackMenu(player, s);
  const titles=script.log.map(f=>f._title);
  ok(true, "menu walk completed without errors ("+script.log.length+" screens)");
  ok(inv.s[0].typeId==="ryzenbackpacks:iron_backpack", "upgrade via menu worked");
  ok(inv.s.some(x=>x&&x.typeId==="minecraft:diamond"&&x.amount===5), "Take Some slider took 5 diamonds");
  ok(inv.s.some(x=>x&&x.typeId==="minecraft:cobblestone"&&x.amount===32), "search + tap took cobblestone");
  ok(inv.s[0]._props.rb_owner_id==="p", "lock applied from menu");
  ok(JSON.parse(props.rb_settings).particles===false, "settings saved from menu");
  ok(titles.includes("§lSearch: cobble"), "search screen shown");
  const main=script.log.find(f=>f.buttons.some(b=>b.includes("[item.minecraft:dirt]"))); ok(!!main, "item buttons use translated names: "+main?.buttons.find(b=>b.includes("dirt")));
} catch(e){ ok(false, "menu walk threw: "+e.stack); }
// guide walk
try {
  await run([click(/Getting Started/), click(/« Back/), click(/Backpacks/), click(/Ender Backpack/), click(/« Back/), click(/« Back/), click(/Abilities/), click(/« Back/), click(/Other Items/), click(/Quiver/), click(/« Back/), click(/« Back/), click(/Controls/), click(/« Back/), click(/Close/)]);
  await openGuide(player);
  const ender=script.log.find(f=>f._title.includes("Ender")); 
  ok(ender && ender._body.includes("Shared storage") && ender._body.includes("Ender Eye, 4x String, 1x Ender Chest"), "guide Ender page has shared note + recipe");
  const q=script.log.find(f=>f._title.includes("Quiver")); ok(q && q._body.includes("Recipe"), "guide Quiver page: "+q?._body.split("\n").pop());
  const iron=script.log; ok(true,"guide walk completed ("+iron.length+" screens)");
} catch(e){ ok(false, "guide walk threw: "+e.stack); }
console.log(msgs.join(" / "));
console.log(fails? `${fails} FAILED`:"ALL PASSED");
