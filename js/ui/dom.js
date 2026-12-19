// ============================================================
// TIỆN ÍCH DOM DÙNG CHUNG - mọi nội dung động tạo bằng createElement +
// textContent (KHÔNG bao giờ innerHTML với dữ liệu người dùng) để chặn
// XSS từ dữ liệu huấn luyện/tin nhắn.
// ============================================================

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v; // CHỈ dùng cho chuỗi tĩnh của UI tự viết
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child == null) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

export function toast(message, type = 'info', ms = 3600) {
  const root = $('#toast-root');
  const t = el('div', { class: `toast ${type}`, text: message });
  root.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

export function openModal(build) {
  const root = $('#modal-root');
  root.innerHTML = '';
  const modal = el('div', { class: 'modal' });
  build(modal, closeModal);
  root.appendChild(modal);
  root.classList.add('open');
  root.addEventListener('click', (e) => { if (e.target === root) closeModal(); });
  return modal;
}
export function closeModal() {
  const root = $('#modal-root');
  root.classList.remove('open');
  root.innerHTML = '';
}

export function fmtBytes(n) {
  if (!n && n !== 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0, v = n;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function escapeAttr(s) { return String(s ?? ''); }

/** Chuyển màu CSS (kể cả var(--x)) thành giá trị canvas hiểu được */
export function resolveColor(c) {
  if (!c) return null;
  if (c.startsWith('var(')) {
    const name = c.slice(4, -1).trim();
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#c96442';
  }
  return c;
}

// ---------- vẽ biểu đồ canvas (không dùng thư viện ngoài) ----------
export function drawBarChart(canvas, items, { color = null, max = null } = {}) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  if (!items.length) {
    ctx.fillStyle = getCss('--text-muted');
    ctx.font = '12px ' + getCss('--font');
    ctx.textAlign = 'center';
    ctx.fillText('Chưa có dữ liệu', w / 2, h / 2);
    return;
  }
  const style = getComputedStyle(document.documentElement);
  const barColor = resolveColor(color) || style.getPropertyValue('--accent').trim() || '#c96442';
  const textColor = style.getPropertyValue('--text-secondary').trim() || '#666';
  const maxVal = max ?? Math.max(...items.map((i) => i.value), 1);
  const padL = 10, padB = 26, padT = 14;
  const plotH = h - padB - padT;
  const bw = (w - padL * 2) / items.length;
  items.forEach((item, i) => {
    const bh = Math.max(2, (item.value / maxVal) * plotH);
    const x = padL + i * bw + bw * 0.15;
    const y = padT + plotH - bh;
    ctx.fillStyle = resolveColor(item.color) || barColor;
    // bo góc đầu thanh
    const r = Math.min(4, bw * 0.3, bh);
    ctx.beginPath();
    ctx.moveTo(x, y + bh);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.lineTo(x + bw * 0.7 - r, y);
    ctx.arcTo(x + bw * 0.7, y, x + bw * 0.7, y + r, r);
    ctx.lineTo(x + bw * 0.7, y + bh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.font = '10.5px ' + getCss('--font');
    ctx.textAlign = 'center';
    const label = String(item.label || '');
    ctx.fillText(label.length > 9 ? label.slice(0, 8) + '…' : label, x + bw * 0.35, h - 8);
    if (item.showValue) {
      // nhãn giá trị: bên trong thanh nếu sát đỉnh, ngoài nếu không
      const valueY = bh > plotH - 18 ? y + 12 : y - 4;
      ctx.fillStyle = bh > plotH - 18 ? '#fff' : textColor;
      ctx.fillText(String(item.value), x + bw * 0.35, valueY);
    }
  });
}

export function drawRadarChart(canvas, items, { max = 100 } = {}) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue('--accent').trim() || '#c96442';
  const grid = style.getPropertyValue('--border-strong').trim() || '#ccc';
  const text = style.getPropertyValue('--text-secondary').trim() || '#666';
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 34;
  const n = items.length;
  if (!n) return;
  // lưới
  for (let ring = 1; ring <= 4; ring++) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
      const rr = (R * ring) / 4;
      const x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = grid; ctx.stroke();
  }
  // trục + nhãn
  ctx.font = '10.5px ' + getCss('--font');
  ctx.fillStyle = text;
  items.forEach((item, i) => {
    const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
    ctx.strokeStyle = grid; ctx.stroke();
    const lx = cx + Math.cos(ang) * (R + 16), ly = cy + Math.sin(ang) * (R + 16);
    ctx.textAlign = Math.cos(ang) > 0.3 ? 'left' : Math.cos(ang) < -0.3 ? 'right' : 'center';
    ctx.fillText(item.label, lx, ly + 3);
  });
  // vùng dữ liệu
  ctx.beginPath();
  items.forEach((item, i) => {
    const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
    const rr = (Math.max(0, Math.min(max, item.value)) / max) * R;
    const x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function getCss(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'sans-serif';
}
