// The prototype's page logic was written as a «DCLogic» component (Claude Design canvas): one class whose
// componentDidMount wires the page, plus a few {{binding}} values in the markup that follow its state. This is the
// smallest runtime that runs that logic unchanged on a plain page: state, setState → re-apply bindings →
// componentDidUpdate. Bindings are rendered with their initial values at build time and described in data-dc
// (attributes, events) and data-dc-text (text) for the runtime.
export const A = p => import.meta.env.BASE_URL.replace(/\/?$/, '/') + p;

export class DCLogic {
  constructor(root) { this.root = root; this.props = {}; this.state = {}; this.__binds = null; }
  setState(patch) {
    const prev = this.state;
    this.state = Object.assign({}, prev, typeof patch === 'function' ? patch(prev, this.props) : patch);
    apply(this);
    if (this.componentDidUpdate) this.componentDidUpdate(this.props, prev);
  }
  renderVals() { return {}; }
}

const fill = (tpl, v) => tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => (v[k] == null ? '' : String(v[k])));

function collect(c) {
  const attrs = [], texts = [];
  c.root.querySelectorAll('[data-dc]').forEach(el => {
    for (const [kind, name, val] of JSON.parse(el.getAttribute('data-dc'))) {
      if (kind === 'on') el.addEventListener(name, e => { const f = c.renderVals()[val]; if (typeof f === 'function') f(e); });
      else attrs.push({ el, name, tpl: val, solo: /^\{\{\w+\}\}$/.test(val) ? val.slice(2, -2) : null });
    }
  });
  c.root.querySelectorAll('[data-dc-text]').forEach(el => texts.push({ el, key: el.getAttribute('data-dc-text') }));
  c.__binds = { attrs, texts };
}

function apply(c) {
  if (!c.__binds) return;
  const v = c.renderVals();
  for (const b of c.__binds.attrs) {
    if (b.solo && v[b.solo] == null) { if (b.el.hasAttribute(b.name)) b.el.removeAttribute(b.name); continue; }
    const s = fill(b.tpl, v);
    if (b.el.getAttribute(b.name) !== s) b.el.setAttribute(b.name, s);
  }
  for (const t of c.__binds.texts) { const s = v[t.key] == null ? '' : String(v[t.key]); if (t.el.textContent !== s) t.el.textContent = s; }
}

export function mount(Component, root) {
  const c = new Component(root);
  collect(c); apply(c);
  if (c.componentDidMount) c.componentDidMount();
  return c;
}
