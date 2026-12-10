import { A } from './dc.js';

export default function (Component) {
(function () {
  const KEYS = ['all', 'fin', 'gov', 'edu', 'ext', 'prv'];
  const base = Component.prototype.renderVals;
  Component.prototype.renderVals = function () {
    const v = base ? base.call(this) : {};
    const f = (this.state && this.state.cf) || 'all';
    const o = { cf: f };
    KEYS.forEach(k => { o['on_' + k] = f === k ? 'true' : 'false'; o['pick_' + k] = () => this.setState({ cf: k }); });
    return Object.assign({}, v, o);
  };
})();
}
