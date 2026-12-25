// 立法院席次圖：113 個位子排成半圓。左邊執政黨，右邊在野黨。
import { SEATS, PARTY } from './engine.js';
const ORDER = ['own', 'ind', 'third', 'opp'];
const NS = 'http://www.w3.org/2000/svg';

export function layout(n = 113, rows = 5) {
  const r0 = 46, step = 13.5;
  const radii = Array.from({ length: rows }, (_, i) => r0 + i * step);
  const sum = radii.reduce((a, b) => a + b);
  const counts = radii.map((r) => Math.round((n * r) / sum));
  counts[rows - 1] += n - counts.reduce((a, b) => a + b);
  const pts = [];
  radii.forEach((r, i) => { for (let k = 0; k < counts[i]; k++) { const t = Math.PI * (1 - k / (counts[i] - 1)); pts.push({ x: 110 + r * Math.cos(t), y: 108 - r * Math.sin(t), t, r }); } });
  pts.sort((a, b) => b.t - a.t || a.r - b.r);
  let i = 0;
  for (const p of ORDER) for (let k = 0; k < SEATS[p]; k++) pts[i++].party = p;
  return pts;
}
const PTS = layout();

// votes：{own, opp, third, ind}＝各黨贊成幾票。回傳 { el, seats }，seats 是贊成的位子（動畫用）
export function hemicycle(votes, { lit = true, label } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 220 116'); svg.setAttribute('class', 'hemi'); svg.setAttribute('role', 'img');
  const total = ORDER.reduce((a, p) => a + votes[p], 0);
  svg.setAttribute('aria-label', label || `預估贊成 ${total} 票：` + ORDER.map((p) => `${PARTY[p]} ${votes[p]}／${SEATS[p]}`).join('、'));
  const left = { ...votes }; const yes = [];
  // 執政黨從最左邊算起，其他黨從靠近中間的那一邊開始倒戈
  for (const p of PTS) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', p.x.toFixed(1)); c.setAttribute('cy', p.y.toFixed(1)); c.setAttribute('r', '4.3');
    c.setAttribute('class', 'seat s-' + p.party);
    if (left[p.party] > 0) { left[p.party]--; yes.push(c); if (lit) c.classList.add('on'); }
    svg.append(c);
  }
  return { el: svg, seats: yes };
}
export const seatOrder = ORDER;
