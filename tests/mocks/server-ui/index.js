const flat = (l) => typeof l === "string" ? l : (l.rawtext ?? []).map((p) => p.text ?? (p.translate ? `[${p.translate}]` : flat(p))).join("");
export const script = { next: null, log: [] };
class Base { constructor(){ this.kind=this.constructor.name; this.buttons=[]; this.fields=[]; this._title=""; this._body=""; }
  title(t){ this._title=flat(t); return this; } body(b){ this._body=flat(b); return this; }
  button(l, icon){ this.buttons.push(flat(l)); return this; }
  slider(l,min,max,o){ this.fields.push({type:"slider",min,max,o}); return this; }
  toggle(l,o){ this.fields.push({type:"toggle",l,o}); return this; }
  textField(l,p,o){ this.fields.push({type:"text",l}); return this; }
  async show(){ script.log.push(this); const r = script.next(this); return r; } }
export class ActionFormData extends Base {} export class ModalFormData extends Base {}
