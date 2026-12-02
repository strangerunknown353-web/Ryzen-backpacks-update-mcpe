const MAX = { "minecraft:diamond_sword": 1, "minecraft:ender_pearl": 16 };
export class EnchantmentType { constructor(id){ this.id=id; } }
export class ItemStack {
  constructor(typeId, amount=1){ this.typeId=typeId; this.amount=amount; this.nameTag=undefined; this._lore=[]; this._props={}; this.maxAmount = MAX[typeId] ?? (typeId.includes("backpack")?1:64); this._dmg = typeId.includes("sword") ? {damage:0,maxDurability:1561}:null; this._ench=[]; }
  get localizationKey(){ return "item."+this.typeId; }
  getLore(){ return this._lore; } setLore(l){ this._lore=l; }
  getDynamicProperty(k){ return this._props[k]; } setDynamicProperty(k,v){ this._props[k]=v; }
  getComponent(n){ if(n==="minecraft:durability") return this._dmg; if(n==="minecraft:enchantable"&&this._dmg){ const s=this; return {getEnchantments:()=>s._ench,addEnchantment:(e)=>s._ench.push(e)}; } return undefined; }
  getCanPlaceOn(){return [];} getCanDestroy(){return [];}
  clone(){ const c=new ItemStack(this.typeId,this.amount); c.nameTag=this.nameTag; c._lore=[...this._lore]; c._props={...this._props}; c._dmg=this._dmg?{...this._dmg}:null; c._ench=[...this._ench]; return c; }
  isStackableWith(o){ return o.typeId===this.typeId && this.maxAmount>1 && o.nameTag===this.nameTag; }
}
export class Container {
  constructor(n){ this.size=n; this.s=new Array(n).fill(undefined); }
  getItem(i){ return this.s[i]?.clone(); } setItem(i,v){ this.s[i]=v?.clone(); }
  addItem(item){ let left=item.amount; for(let pass=0;pass<2;pass++) for(let i=0;i<this.size&&left>0;i++){ const c=this.s[i]; if(pass===0&&c&&c.isStackableWith(item)&&c.amount<c.maxAmount){ const a=Math.min(c.maxAmount-c.amount,left); c.amount+=a; left-=a;} if(pass===1&&!c){ const n=item.clone(); n.amount=Math.min(left,item.maxAmount); this.s[i]=n; left-=n.amount; } } if(left>0){ const r=item.clone(); r.amount=left; return r;} return undefined; }
}
export const BlockTypes = { get: (id)=> ["minecraft:stone","minecraft:dirt"].includes(id)?{}:undefined };
export const handlers = {}; export let intervalFn=null;
export const system = { run: f=>f(), runTimeout: f=>f(), runInterval: (f)=>{ intervalFn=f; } , get _interval(){return intervalFn;} };
const ev = (name)=>({ subscribe:(f)=>{ handlers[name]=f; } });
export const players=[];
export const world = { afterEvents: new Proxy({}, { get:(_,k)=>ev(k) }), getPlayers:()=>players, getTimeOfDay:()=>6000 };
export class BlockPermutation { static resolve(id){ return {type:{id}}; } }
