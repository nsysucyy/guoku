// 小折線圖：一條線、最後一點標出來，滑過去看每一季的數字。
const NS = 'http://www.w3.org/2000/svg';
const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };

export function line(values, { fmt, label, limit, w = 300, h = 84, from = 0 } = {}) {
  const box = document.createElement('div'); box.className = 'chart';
  const svg = mk('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': `${label}：從 ${fmt(values[0])} 到 ${fmt(values[values.length - 1])}` });
  const all = limit === undefined ? values : values.concat(near(values, limit) ? [limit] : []);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const X = (i) => 6 + (values.length === 1 ? (w - 12) / 2 : (i * (w - 12)) / (values.length - 1));
  const Y = (v) => h - 6 - ((v - lo) / (hi - lo)) * (h - 12);
  if (limit !== undefined && near(values, limit)) svg.append(mk('line', { x1: 0, x2: w, y1: Y(limit), y2: Y(limit), class: 'limit' }));
  if (values.length > 1) svg.append(mk('polyline', { points: values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' '), class: 'ln' }));
  const n = values.length - 1;
  svg.append(mk('circle', { cx: X(n), cy: Y(values[n]), r: 4.5, class: 'dot' }));
  const cross = mk('line', { y1: 0, y2: h, class: 'cross', visibility: 'hidden' }); svg.append(cross);
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(n, Math.round((((e.clientX - r.left) / r.width) * w - 6) / ((w - 12) / Math.max(1, n)))));
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
    const q = i + from; // 0＝上任那天
    tip.textContent = `${q < 1 ? '上任時' : `第 ${q} 季`}　${fmt(values[i])}`; tip.hidden = false;
    tip.style.left = Math.min(78, Math.max(22, (X(i) / w) * 100)) + '%';
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  box.append(svg, tip);
  return box;
}
const near = (v, lim) => { const m = Math.max(...v), n = Math.min(...v); const span = Math.max(m - n, Math.abs(lim) * 0.12, 1); return Math.abs(lim - m) < span * 1.5 || Math.abs(lim - n) < span * 1.5; };
