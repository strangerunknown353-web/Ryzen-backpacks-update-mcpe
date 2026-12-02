import { ItemStack, Container, system, handlers, players, BlockPermutation } from "@minecraft/server";
import "./scripts/modules/abilities.js";
import { openBackpackAt } from "./scripts/modules/inventory/backpackInventory.js";
let fails=0; const ok=(c,m)=>{ console.log((c?"PASS ":"FAIL ")+m); if(!c) fails++; };
const inv=new Container(36); const effects={}; const msgs=[]; const health={currentValue:20, effectiveMax:20}; const sounds=[]; let actionbar="";
const dimension={ id:"minecraft:overworld", getEntities:()=>[], spawnParticle(){}, blocks:{},
  getBlock(l){ const k=`${l.x},${l.y},${l.z}`; const d=this; return { get isAir(){ return !d.blocks[k]; }, typeId:d.blocks[k]??"minecraft:air", setPermutation(p){ d.blocks[k]=p.type.id; } }; } };
const player={ id:"p1", selectedSlotIndex:0, location:{x:10.5,y:64,z:-3.2}, dimension, isSneaking:false, isSprinting:false, isOnGround:true, isInWater:false,
  getComponent:(n)=> n==="minecraft:inventory"?{container:inv}: n==="minecraft:health"?health:undefined, sendMessage:(m)=>msgs.push(m), getDynamicProperty(){}, setDynamicProperty(){},
  getEffect:(id)=>effects[id], addEffect:(id,d,o)=>{effects[id]={duration:d,amplifier:o.amplifier};}, playSound:(id)=>sounds.push(id),
  getRotation:()=>({x:0,y:180}), getVelocity:()=>({x:0,y:0,z:0}), onScreenDisplay:{ setActionBar:(m)=>actionbar=m } };
players.push(player);
const count=(id)=>inv.s.reduce((n,s)=>n+(s&&s.typeId===id?s.amount:0),0);
const run=(n=4)=>{ for(let i=0;i<n;i++) system._interval(); };

inv.setItem(3,new ItemStack("ryzenbackpacks:miner_backpack"));
inv.setItem(0,new ItemStack("minecraft:cobblestone",30));      // HELD slot - must stay
inv.setItem(2,new ItemStack("minecraft:cobblestone",8));       // other hotbar slot - stashed (v3.0.0 missed these)
inv.setItem(12,new ItemStack("minecraft:cobblestone",40));     // main inv - stash
inv.setItem(13,new ItemStack("minecraft:deepslate_iron_ore",3));
inv.setItem(14,new ItemStack("minecraft:bread",5));            // not a miner item
run();
ok(!inv.s[12] && !inv.s[13], "Miner stashed cobblestone + deepslate ore from main inventory");
ok(!inv.s[2], "Miner also stashes from the hotbar (where picked-up items land first)");
ok(inv.s[0]?.amount===30 && inv.s[14]?.amount===5, "held cobblestone and bread untouched");
ok(msgs.some(m=>m.includes("[Ability]") && m.includes("Ore Stash")), "player is told the ability turned on");
ok(effects.haste?.amplifier===0, "Miner gives Haste I");
ok(sounds.includes("random.pop"), "stash plays a sound");

// toggle off
const s=openBackpackAt(player,3); s.setFlag("rb_ability_off",true);
ok(inv.s[3].getLore().some(l=>l.includes("(off)")), "toggle off shows in tooltip");
inv.setItem(12,new ItemStack("minecraft:cobblestone",10)); run();
ok(inv.s[12]?.amount===10, "switched-off ability does nothing");
s.setFlag("rb_ability_off",false);

// builder refill
inv.setItem(4,new ItemStack("ryzenbackpacks:builder_backpack"));
inv.setItem(20,new ItemStack("minecraft:oak_planks",64));
const b=openBackpackAt(player,4); (await import("./scripts/modules/inventory/backpackInventory.js")).storeFromSlot(b,20);
player.selectedSlotIndex=0; inv.setItem(0,undefined);
handlers.playerPlaceBlock({ player, block:{ typeId:"minecraft:oak_planks" } });
ok(inv.s[0]?.typeId==="minecraft:oak_planks" && inv.s[0].amount===64, "Builder refilled empty hand with 64 planks");
ok(b.contents().every(e=>!e), "planks removed from builder backpack");

// farmer replant
inv.setItem(5,new ItemStack("ryzenbackpacks:farmer_backpack")); inv.setItem(30,new ItemStack("minecraft:wheat_seeds",2));
dimension.blocks["1,63,1"]="minecraft:farmland";
const perm={ type:{id:"minecraft:wheat"}, getState:(k)=>k==="growth"?7:undefined };
handlers.playerBreakBlock({ player, block:{location:{x:1,y:64,z:1}}, brokenBlockPermutation:perm, dimension });
ok(dimension.blocks["1,64,1"]==="minecraft:wheat" && count("minecraft:wheat_seeds")===1, "Farmer replanted mature wheat using 1 seed");
delete dimension.blocks["1,64,1"];
handlers.playerBreakBlock({ player, block:{location:{x:1,y:64,z:1}}, brokenBlockPermutation:{ type:{id:"minecraft:wheat"}, getState:()=>3 }, dimension });
ok(!dimension.blocks["1,64,1"], "immature wheat is not replanted");

// explorer HUD
inv.setItem(6,new ItemStack("ryzenbackpacks:explorer_backpack")); run(1);
ok(actionbar.includes("10 64 -4") && actionbar.includes("N"), "Explorer HUD: "+actionbar);
// redstone sprint
inv.setItem(7,new ItemStack("ryzenbackpacks:redstone_backpack")); player.isSprinting=true; run(1);
ok(effects.speed, "Redstone gives Speed while sprinting");
// main-tier abilities
inv.setItem(8,new ItemStack("ryzenbackpacks:diamond_backpack")); run(4);
ok(effects.resistance, "Diamond Skin gives Resistance");
inv.setItem(9,new ItemStack("ryzenbackpacks:gold_backpack")); health.currentValue=5; run(1);
ok(effects.regeneration?.amplifier===1 && msgs.some(m=>m.includes("Second Wind")), "Gold Second Wind heals at low health");
health.currentValue=20;
// overflow pickup: fill inventory, drop an item nearby
for(let i=0;i<36;i++) if(!inv.s[i]) inv.setItem(i,new ItemStack("minecraft:dirt",64));
let removed=false; const ground={ id:"e1", typeId:"minecraft:item", getComponent:()=>({itemStack:new ItemStack("minecraft:emerald",7)}), remove(){ removed=true; dimension.getEntities=()=>[]; } };
dimension.getEntities=(q)=> q.type==="minecraft:item" ? [ground] : [];
run(4);
const allContents = [3,4,5,6,7,8,9].map(i=>openBackpackAt(player,i,{refresh:false})?.contents()??[]).flat();
ok(removed && allContents.some(e=>e&&e.typeId==="minecraft:emerald"&&e.amount===7), "Overflow pickup: full inventory -> ground item goes into a backpack");
console.log(fails? `${fails} FAILED`:"ALL PASSED");
