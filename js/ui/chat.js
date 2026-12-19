// ============================================================
// CHAT UI - một cuộc hội thoại duy nhất, xóa sạch khi tải lại trang.
// Hiển thị: bong bóng người dùng, văn bản AI, độ tin cậy, nguồn tri thức,
// quá trình suy luận bóc tách được, hiệu ứng đang suy nghĩ, nút dừng.
// ============================================================

import { el, $ } from './dom.js';

let chatInner, chatScroll, inputEl, sendBtn, statusEl, statusText;
let busy = false;
let currentReqToken = 0;
let onSendCallback = null;
let onStopCallback = null;

export function initChat({ onSend, onStop }) {
  chatInner = $('#chat-inner');
  chatScroll = $('#chat-scroll');
  inputEl = $('#input');
  sendBtn = $('#send-btn');
  statusEl = $('#status');
  statusText = $('#status-text');
  onSendCallback = onSend;
  onStopCallback = onStop;

  inputEl.addEventListener('input', autosize);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });
  sendBtn.addEventListener('click', () => {
    if (busy) onStopCallback?.();
    else submit();
  });
  $('#suggestions').addEventListener('click', (e) => {
    const btn = e.target.closest('.suggestion');
    if (btn) {
      inputEl.value = btn.textContent.trim();
      submit();
    }
  });
}

function autosize() {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 160) + 'px';
}

function submit() {
  const text = inputEl.value.trim();
  if (!text || busy) return;
  inputEl.value = '';
  autosize();
  onSendCallback?.(text);
}

export function setStatus(text, kind = 'idle') {
  statusText.textContent = text;
  statusEl.classList.remove('is-thinking', 'is-error');
  if (kind === 'thinking') statusEl.classList.add('is-thinking');
  if (kind === 'error') statusEl.classList.add('is-error');
}

export function setBusy(v) {
  busy = v;
  sendBtn.classList.toggle('stop', v);
  sendBtn.title = v ? 'Dừng xử lý' : 'Gửi';
  sendBtn.innerHTML = v
    ? '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
    : '<svg id="send-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
  inputEl.disabled = false;
  if (v) setStatus('Đang suy nghĩ…', 'thinking');
  else setStatus('Sẵn sàng', 'idle');
}

export function isBusy() { return busy; }

export function scrollBottom() {
  chatScroll.scrollTop = chatScroll.scrollHeight;
}

export function clearWelcome() {
  const w = $('#welcome');
  if (w) w.remove();
}

// ---------------- render tin nhắn ----------------
export function addUserMessage(text) {
  clearWelcome();
  const msg = el('div', { class: 'msg msg-user' }, [
    el('div', { class: 'bubble', text }),
  ]);
  chatInner.appendChild(msg);
  scrollBottom();
}

export function addThinkingMessage() {
  const msg = el('div', { class: 'msg msg-ai' }, [
    el('div', { class: 'msg-label', text: 'Trí Việt' }),
    el('div', { class: 'thinking' }, [
      el('div', { class: 'thinking-dots' }, [el('span'), el('span'), el('span')]),
      el('span', { text: 'Đang phân tích câu hỏi…' }),
    ]),
  ]);
  chatInner.appendChild(msg);
  scrollBottom();
  return msg;
}

const TYPE_LABEL = { fact: 'Dữ kiện', qa: 'Hỏi-đáp đã học', doc: 'Tài liệu', rule: 'Quy tắc', example: 'Ví dụ' };

export function renderAIReply(container, reply) {
  container.innerHTML = '';
  container.appendChild(el('div', { class: 'msg-label', text: 'Trí Việt' }));

  const textWrap = el('div', { class: 'ai-text' });
  for (const p of reply.paragraphs || []) {
    textWrap.appendChild(el('p', { text: p }));
  }
  if (reply.fixes && reply.fixes.length && reply.fixes.some((f) => f.to && f.to !== '(bỏ)')) {
    const fixed = reply.fixes.filter((f) => f.to && f.to !== '(bỏ)').slice(0, 4)
      .map((f) => `“${f.from}” → “${f.to}”`).join(', ');
    textWrap.appendChild(el('p', { class: 'note', text: `(Mình đã tự hiểu: ${fixed})` }));
  }
  container.appendChild(textWrap);

  // badges
  const badges = el('div', { class: 'badges' });
  if (typeof reply.confidence === 'number' && reply.confidence > 0) {
    const pct = Math.round(reply.confidence * 100);
    badges.appendChild(el('span', { class: 'badge ' + (pct >= 60 ? 'ok' : 'warn'), text: `Độ tin cậy ${pct}%` }));
  }
  if (reply.inherited) badges.appendChild(el('span', { class: 'badge info', text: 'Hiểu theo ngữ cảnh' }));
  if (reply.cacheHit) badges.appendChild(el('span', { class: 'badge', text: 'Trả từ bộ nhớ đệm' }));
  if (reply.quality) badges.appendChild(el('span', { class: 'badge', text: `Chất lượng suy luận ${reply.quality}/100` }));
  if (reply.ms) badges.appendChild(el('span', { class: 'badge', text: `${reply.ms} ms` }));
  if (badges.children.length) container.appendChild(badges);

  // nguồn tri thức
  if (reply.sources && reply.sources.length) {
    const srcWrap = el('div', { class: 'sources' });
    srcWrap.appendChild(el('span', { class: 'help', text: 'Nguồn:' }));
    for (const s of reply.sources.slice(0, 6)) {
      srcWrap.appendChild(el('button', {
        class: 'source-chip',
        title: `${TYPE_LABEL[s.type] || s.type} · chủ đề ${s.topic || '—'} · id ${s.id}`,
        onclick: () => onSourceClick?.(s),
      }, [
        el('span', { class: 'dot' }),
        el('span', { text: `${TYPE_LABEL[s.type] || s.type}: ${s.label}` }),
      ]));
    }
    container.appendChild(srcWrap);
  }

  // quá trình suy luận
  if (reply.steps && reply.steps.length) {
    const toggle = el('button', {
      class: 'details-toggle',
      onclick: () => {
        box.classList.toggle('open');
        toggle.classList.toggle('open');
        toggle.querySelector('span').textContent = box.classList.contains('open')
          ? 'Thu gọn quá trình suy luận'
          : `Xem quá trình suy luận (${reply.steps.length} bước)`;
        scrollBottom();
      },
    }, [
      el('svg', { viewBox: '0 0 24 24', width: 12, height: 12, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }, [
        el('polygon', { points: '9 18 15 12 9 6' }),
      ]),
      el('span', { text: `Xem quá trình suy luận (${reply.steps.length} bước)` }),
    ]);
    const box = el('div', { class: 'steps-box' });
    for (const s of reply.steps) {
      const step = el('div', { class: 'step' }, [
        el('b', { text: s.title + ': ' }),
        document.createTextNode(s.detail || ''),
      ]);
      if (s.entryIds && s.entryIds.length) {
        step.appendChild(el('div', { class: 'ids', text: `Bản ghi: ${s.entryIds.join(', ')}` }));
      }
      box.appendChild(step);
    }
    container.appendChild(toggle);
    container.appendChild(box);
  }
  scrollBottom();
}

export let onSourceClick = null;
export function setSourceClickHandler(fn) { onSourceClick = fn; }
