import { ItemStack, Container, players } from "@minecraft/server";
import { openBackpackAt, storeFromSlot, upgradeStatus, upgradeBackpack } from "./scripts/modules/inventory/backpackInventory.js";
import { canOpen, lockBackpack, unlockBackpack } from "./scripts/modules/lock.js";
import { getSettings, saveSettings } from "./scripts/modules/settings.js";
let fails=0; const ok=(c,m)=>{ console.log((c?"PASS ":"FAIL ")+m); if(!c) fails++; };
const mk=(id,name)=>{ const inv=new Container(36); const eq={}; const props={}; const msgs=[];
  return { inv, eq, msgs, player:{ id, name, selectedSlotIndex:0, location:{x:0,y:64,z:0}, dimension:{spawnItem(){}},
    getComponent:(n)=> n==="minecraft:inventory"?{container:inv}: n==="minecraft:equippable"?{getEquipment:(s)=>eq[s]?.clone(), setEquipment:(s,v)=>{eq[s]=v?.clone();}}:undefined,
    sendMessage:(m)=>msgs.push(m), playSound(){}, getDynamicProperty:k=>props[k], setDynamicProperty:(k,v)=>props[k]=v } }; };

// worn backpack (chest slot)
{ const {inv,eq,player}=mk("a","Alex"); eq.Chest=new ItemStack("ryzenbackpacks:diamond_backpack"); inv.setItem(10,new ItemStack("minecraft:diamond",5));
  const s=openBackpackAt(player,"Chest"); ok(!!s && s.worn, "session opens on a WORN backpack");
  storeFromSlot(s,10); ok(!inv.s[10] && JSON.parse(eq.Chest._props.rb_contents)[0].amount===5, "storing into worn backpack saves to the chest slot");
  // move from chest to inventory mid-session
  inv.setItem(20, eq.Chest); delete eq.Chest; ok(s.contents()?.[0]?.amount===5 && s.lastSlot===20, "session follows it from chest slot to inventory");
}
// lock
{ const A=mk("a","Alex"), B=mk("b","Sam");
  A.inv.setItem(0,new ItemStack("ryzenbackpacks:iron_backpack")); A.inv.setItem(5,new ItemStack("ryzenbackpacks:backpack_lock",2));
  const s=openBackpackAt(A.player,0); ok(lockBackpack(A.player,s), "lock applied"); ok(A.inv.s[5].amount===1, "one lock item used");
  ok(A.inv.s[0].getLore().some(l=>l.includes("Locked: Alex")), "tooltip shows lock owner");
  B.inv.setItem(0,A.inv.getItem(0)); const sb=openBackpackAt(B.player,0);
  ok(!canOpen(B.player,sb) && B.msgs.some(m=>m.includes("locked by")), "another player can't open it");
  ok(canOpen(A.player,s), "owner can open it");
  ok(!unlockBackpack(B.player,sb), "non-owner can't unlock");
  ok(unlockBackpack(A.player,s) && A.inv.s.filter(x=>x&&x.typeId.includes("lock")).reduce((n,x)=>n+x.amount,0)===2, "owner unlock returns the lock");
}
// quiver accepts only arrows
{ const {inv,player}=mk("a","Alex"); inv.setItem(0,new ItemStack("ryzenbackpacks:quiver")); inv.setItem(1,new ItemStack("minecraft:arrow",64)); inv.setItem(2,new ItemStack("minecraft:dirt",3));
  const s=openBackpackAt(player,0); storeFromSlot(s,2,{quiet:true}); storeFromSlot(s,1);
  ok(inv.s[2]?.amount===3 && !inv.s[1], "quiver takes arrows, refuses dirt");
}
// pouch -> leather upgrade
{ const {inv,player}=mk("a","Alex"); inv.setItem(0,new ItemStack("ryzenbackpacks:belt_pouch")); inv.setItem(1,new ItemStack("minecraft:leather",4)); inv.setItem(2,new ItemStack("minecraft:chest",1));
  const s=openBackpackAt(player,0); ok(upgradeStatus(s)?.next.id==="leather" && upgradeBackpack(s) && inv.s[0].typeId==="ryzenbackpacks:leather_backpack", "Belt Pouch upgrades to Leather Backpack");
}
// settings persist
{ const {player}=mk("z","Z"); ok(getSettings(player).sounds===true, "settings default on"); saveSettings(player,{sounds:false});
  ok(JSON.parse(player.getDynamicProperty("rb_settings")).sounds===false, "settings saved on player"); }
console.log(fails? `${fails} FAILED`:"ALL PASSED");
