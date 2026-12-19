// ============================================================
// KHU QUẢN LÝ AI - overlay 6 tab: Cấu hình / Huấn luyện / Kho kiến thức /
// Kiểm tra AI / Thống kê / Hệ thống.
// ============================================================

import { el, $ } from './dom.js';
import { renderConfigPanel } from './panels/config-panel.js';
import { renderTrainPanel } from './panels/train-panel.js';
import { renderKBPanel } from './panels/kb-panel.js';
import { renderEvalPanel } from './panels/eval-panel.js';
import { renderStatsPanel } from './panels/stats-panel.js';
import { renderAboutPanel } from './panels/about-panel.js';

const TABS = [
  { key: 'config', label: 'Cấu hình AI', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' },
  { key: 'train', label: 'Huấn luyện', icon: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z' },
  { key: 'kb', label: 'Kho kiến thức', icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z' },
  { key: 'eval', label: 'Kiểm tra AI', icon: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
  { key: 'stats', label: 'Thống kê', icon: 'M18 20V10M12 20V4M6 20v-6' },
  { key: 'about', label: 'Hệ thống', icon: 'M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10zM12 16v-4M12 8h.01' },
];

let activeTab = null;
let ctx = null;

export function initAdmin(ctxArg) {
  ctx = ctxArg;
  const overlay = $('#admin-overlay');
  const nav = $('#admin-nav');

  for (const tab of TABS) {
    const btn = el('button', {}, [
      svgIcon(tab.icon),
      el('span', { text: tab.label }),
    ]);
    btn.dataset.tab = tab.key;
    btn.addEventListener('click', () => openTab(tab.key));
    nav.appendChild(btn);
  }

  $('#admin-btn').addEventListener('click', () => {
    overlay.classList.add('open');
    openTab(activeTab || 'config');
  });
  $('#admin-close').addEventListener('click', () => overlay.classList.remove('open'));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.remove('open'); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') overlay.classList.remove('open');
  });
}

function svgIcon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.style.width = '16px';
  svg.style.height = '16px';
  svg.style.flex = '0 0 auto';
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', path);
  svg.appendChild(p);
  return svg;
}

function openTab(key) {
  activeTab = key;
  const nav = $('#admin-nav');
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tab === key));
  const content = $('#admin-content');
  content.scrollTop = 0;
  const t0 = performance.now();
  switch (key) {
    case 'config': renderConfigPanel(content, ctx); break;
    case 'train': renderTrainPanel(content, ctx); break;
    case 'kb': renderKBPanel(content, ctx); break;
    case 'eval': renderEvalPanel(content, ctx); break;
    case 'stats': renderStatsPanel(content, ctx); break;
    case 'about': renderAboutPanel(content, ctx); break;
  }
  void (performance.now() - t0);
}
