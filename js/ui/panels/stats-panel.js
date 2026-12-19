// ============================================================
// PANEL THỐNG KÊ - số liệu THẬT từ runtime: số câu hỏi, thời gian xử lý,
// độ tin cậy trung bình, tỷ lệ "chưa biết", phân bố ý định, hoạt động gần đây.
// ============================================================

import { el, toast, drawBarChart, fmtTime } from '../dom.js';

const INTENT_LABELS = {
  question_what: 'Hỏi "là gì"', question_how: 'Hỏi cách', question_why: 'Hỏi vì sao',
  question_where: 'Hỏi ở đâu', question_when: 'Hỏi khi nào', question_who: 'Hỏi ai',
  question_count: 'Hỏi số lượng', command_define: 'Định nghĩa', command_explain: 'Giải thích',
  command_list: 'Liệt kê', command_compare: 'So sánh', command_summarize: 'Tóm tắt',
  command_example: 'Ví dụ', teaching: 'Dạy kiến thức', correction: 'Sửa thông tin',
  rephrase: 'Nói lại ý', greeting: 'Chào', thanks: 'Cảm ơn', bye: 'Tạm biệt',
  about_self: 'Hỏi về AI', about_knowledge: 'Hỏi kho kiến thức',
  ack_yes: 'Đồng ý', ack_no: 'Phủ định', statement: 'Phát biểu', unknown: 'Không rõ',
};

export function renderStatsPanel(container, ctx) {
  container.innerHTML = '';
  const { host } = ctx;

  container.appendChild(el('h3', { text: 'Thống kê hiệu suất' }));
  container.appendChild(el('p', { class: 'sub', text: 'Số liệu đo THẬT từ các lượt hội thoại trong phiên hiện tại. Xóa thống kê không ảnh hưởng kho tri thức.' }));

  const grid = el('div', { class: 'stat-grid' });
  const intentBox = el('div', { class: 'chart-box', style: 'margin-top:14px;' }, [el('h4', { text: 'Phân bố ý định (phiên này)' })]);
  const intentCanvas = el('canvas', { class: 'chart', style: 'height:180px;' });
  intentBox.appendChild(intentCanvas);
  const recentCard = el('div', { class: 'card', style: 'margin-top:14px;' });

  const controls = el('div', { class: 'row', style: 'display:flex; margin-bottom:14px;' }, [
    el('button', {
      class: 'btn', text: 'Làm mới',
      onclick: load,
    }),
    el('button', {
      class: 'btn danger', text: 'Xóa thống kê phiên',
      onclick: async () => { await host.call('resetStats', {}); load(); toast('Đã xóa thống kê phiên.', 'ok'); },
    }),
  ]);
  container.appendChild(controls);
  container.appendChild(grid);
  container.appendChild(intentBox);
  container.appendChild(recentCard);

  async function load() {
    const st = await host.call('getStats', {});
    grid.innerHTML = '';
    grid.appendChild(statCard(st.queries, 'Câu hỏi đã xử lý'));
    grid.appendChild(statCard(`${Math.round(st.avgMs)} ms`, 'Thời gian TB / câu'));
    grid.appendChild(statCard(`${Math.round(st.avgConfidence * 100)}%`, 'Độ tin cậy TB'));
    grid.appendChild(statCard(st.queries ? `${Math.round((st.unknownCount / st.queries) * 100)}%` : '—', 'Tỷ lệ "chưa biết" (trung thực)'));
    grid.appendChild(statCard(st.cacheHits, 'Trả từ bộ nhớ đệm'));
    grid.appendChild(statCard(st.taughtCount, 'Dữ kiện đã học'));
    grid.appendChild(statCard(st.kb.total, 'Tổng bản ghi tri thức'));
    grid.appendChild(statCard(st.kb.byType.fact || 0, 'Dữ kiện (fact)'));
    grid.appendChild(statCard(st.kb.byType.qa || 0, 'Cặp hỏi-đáp'));
    grid.appendChild(statCard(st.kb.byType.rule || 0, 'Quy tắc'));

    // biểu đồ ý định
    const intentItems = Object.entries(st.byIntent)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k, v]) => ({ label: (INTENT_LABELS[k] || k).split(' ')[0], value: v, showValue: true }));
    requestAnimationFrame(() => drawBarChart(intentCanvas, intentItems, { max: Math.max(...intentItems.map((i) => i.value), 1) }));

    // hoạt động gần đây
    recentCard.innerHTML = '';
    recentCard.appendChild(el('h3', { text: 'Câu hỏi gần đây', style: 'font-size:14px;' }));
    const table = el('table', { class: 'table' }, [
      el('tr', {}, [el('th', { text: 'Thời điểm' }), el('th', { text: 'Ý định' }), el('th', { text: 'Trả lời (rút gọn)' }), el('th', { text: 'ms' }), el('th', { text: 'Tin cậy' })]),
    ]);
    for (const r of st.recent.slice(0, 12)) {
      table.appendChild(el('tr', {}, [
        el('td', { text: fmtTime(r.ts) }),
        el('td', { text: INTENT_LABELS[r.intent] || r.intent }),
        el('td', {}, [el('span', { class: 'help', text: truncate(r.text, 80) })]),
        el('td', { text: String(r.ms) }),
        el('td', { text: r.conf + '%' }),
      ]));
    }
    if (!st.recent.length) {
      recentCard.appendChild(el('p', { class: 'help', text: 'Chưa có câu hỏi nào trong phiên này. Hãy trò chuyện với AI ở khung chat!' }));
    } else {
      recentCard.appendChild(table);
    }
  }

  load();
}

function statCard(num, lbl) {
  return el('div', { class: 'stat-card' }, [el('div', { class: 'num', text: String(num) }), el('div', { class: 'lbl', text: lbl })]);
}

function truncate(s, n) {
  const t = String(s || '');
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
