// ============================================================
// MAIN - điểm khởi tạo: host engine (Worker/fallback), cấu hình,
// chat UI và khu quản lý. Hội thoại chỉ có MỘT phiên trong RAM,
// không lưu lịch sử sau khi tải lại trang.
// ============================================================

import { createEngineHost } from './engine-host.js';
import { ConfigManager } from './engine/config/config-manager.js';
import { initTheme, toggle as toggleTheme } from './ui/theme.js';
import { initChat, addUserMessage, addThinkingMessage, renderAIReply, setBusy, scrollBottom, setStatus, setSourceClickHandler } from './ui/chat.js';
import { initAdmin } from './ui/admin.js';
import { el, $, toast, openModal, closeModal } from './ui/dom.js';

const APP_VERSION = '1.0.0';

// ---------------- khởi tạo ----------------
initTheme();

const configManager = new ConfigManager();
configManager.load();

const host = createEngineHost();

// trạng thái nguồn tri thức để nút nguồn trong chat mở chi tiết
let lastEntryCache = new Map();
let currentReqToken = 0;

async function boot() {
  setStatus('Đang khởi tạo bộ não AI…', 'thinking');
  try {
    const res = await host.init(configManager.engineConfig());
    await host.call('setConfig', { config: configManager.engineConfig() });
    const kb = await host.call('kbOverview', {});
    setStatus('Sẵn sàng', 'idle');
    $('#admin-version').textContent = `v${APP_VERSION} · ${res.mode === 'worker' ? 'Web Worker' : 'Luồng chính'} · ${kb.total} bản ghi tri thức`;
    if (!res.persistent) {
      toast('Trình duyệt không cho dùng IndexedDB (chế độ ẩn danh?). Kiến thức sẽ chỉ tồn tại trong phiên này.', 'warn', 7000);
    }
  } catch (e) {
    console.error(e);
    setStatus('Lỗi khởi tạo', 'error');
    toast('Không khởi tạo được AI: ' + e.message, 'err', 8000);
  }
}

// ---------------- chat ----------------
initChat({
  onSend: async (text) => {
    if (!host.mode) await boot();
    addUserMessage(text);
    const thinkingEl = addThinkingMessage();
    setBusy(true);
    const token = ++currentReqToken;
    try {
      const reply = await host.call('processMessage', { text, contextId: 'main' });
      if (token !== currentReqToken) return; // đã hủy bằng câu mới
      // cache nguồn để click xem chi tiết
      for (const s of reply.sources || []) lastEntryCache.set(s.id, s);
      renderAIReply(thinkingEl, reply);
    } catch (e) {
      if (token !== currentReqToken) return;
      thinkingEl.innerHTML = '';
      thinkingEl.appendChild(el('div', { class: 'msg-label', text: 'Trí Việt' }));
      thinkingEl.appendChild(el('div', { class: 'ai-text' }, [
        el('p', { text: 'Có lỗi khi xử lý: ' + e.message }),
        el('p', { class: 'note', text: 'Thử câu hỏi khác, hoặc kiểm tra tab Hệ thống trong Quản lý AI.' }),
      ]));
      setStatus('Lỗi xử lý', 'error');
      console.error(e);
    }
    setBusy(false);
  },
  onStop: () => {
    host.cancel();
    currentReqToken++;
    setBusy(false);
    setStatus('Sẵn sàng', 'idle');
    toast('Đã dừng xử lý.', 'info');
  },
});

// click nguồn -> xem chi tiết bản ghi
setSourceClickHandler(async (source) => {
  try {
    const res = await host.call('listEntries', { q: source.label, pageSize: 5 });
    const entry = res.items.find((e) => e.id === source.id) || res.items[0];
    openModal((modal, close) => {
      modal.appendChild(el('h3', { text: 'Nguồn tri thức được sử dụng' }));
      if (!entry) {
        modal.appendChild(el('p', { class: 'help', text: 'Không đọc được chi tiết bản ghi (có thể đã bị xóa).' }));
      } else {
        const rows = [
          ['Loại', { fact: 'Dữ kiện', qa: 'Hỏi-đáp đã học', doc: 'Tài liệu', rule: 'Quy tắc', example: 'Ví dụ' }[entry.type] || entry.type],
          ['Nội dung', entry.type === 'fact' ? `${entry.subject} — ${entry.predicate} — ${entry.object}`
            : entry.type === 'qa' ? `${entry.question} → ${entry.answer}`
            : entry.type === 'rule' ? `Khớp "${entry.match?.value}" → ${entry.content}`
            : (entry.text || entry.object || '')],
          ['Chủ đề', entry.topic],
          ['Nguồn', { seed: 'Kiến thức nền', user: 'Bạn đã dạy', import: 'Nhập từ file', correction: 'Đính chính' }[entry.source] || entry.source],
          ['Độ tin cậy', Math.round((entry.confidence || 0) * 100) + '%'],
          ['ID', entry.id],
        ];
        for (const [k, v] of rows) {
          modal.appendChild(el('div', { class: 'field' }, [
            el('label', { text: k }),
            el('div', { class: 'card', text: String(v || '—'), style: 'font-size:13.5px; padding:8px 12px;' }),
          ]));
        }
      }
      modal.appendChild(el('div', { class: 'modal-actions' }, [
        el('button', { class: 'btn primary', text: 'Đóng', onclick: close }),
      ]));
    });
  } catch (e) {
    toast('Không đọc được nguồn: ' + e.message, 'err');
  }
});

// ---------------- theme + admin ----------------
$('#theme-btn').addEventListener('click', () => toggleTheme());
initAdmin({
  host,
  configManager,
  version: APP_VERSION,
});

// cảnh báo dữ liệu một lần (mỗi phiên)
setTimeout(() => {
  if (!localStorage.getItem('triviet.noticedData')) {
    toast('Ghi nhớ: kiến thức AI lưu trong TRÌNH DUYỆT này — xóa dữ liệu trình duyệt hoặc đổi máy là mất. Xuất sao lưu ở Quản lý AI → Hệ thống.', 'info', 9000);
    localStorage.setItem('triviet.noticedData', '1');
  }
}, 4000);

boot();
