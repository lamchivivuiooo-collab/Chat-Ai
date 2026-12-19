// ============================================================
// PANEL KHO KIẾN THỨC - xem/tìm kiếm/sửa/xóa mọi bản ghi, lọc theo
// loại/chủ đề/nguồn. Sửa và xóa có tác dụng thật (rebuild chỉ mục).
// ============================================================

import { el, toast, openModal, closeModal, fmtTime } from '../dom.js';

const TYPE_LABEL = { fact: 'Dữ kiện', qa: 'Hỏi-đáp', doc: 'Tài liệu', rule: 'Quy tắc', example: 'Ví dụ' };
const SOURCE_LABEL = { seed: 'Nền', user: 'Người dùng dạy', import: 'Nhập', correction: 'Đính chính' };

export function renderKBPanel(container, ctx) {
  container.innerHTML = '';
  const { host } = ctx;

  container.appendChild(el('h3', { text: 'Kho kiến thức' }));
  container.appendChild(el('p', { class: 'sub', text: 'Toàn bộ tri thức AI đang có: dữ kiện nền (seed), do bạn dạy, nhập từ file và các đính chính.' }));

  // bộ lọc
  const state = { q: '', type: '', topic: '', source: '', page: 1, pageSize: 15 };

  const searchInput = el('input', { class: 'input', placeholder: 'Tìm trong kho kiến thức…', value: state.q, style: 'flex:2 1 220px;' });
  const typeSel = el('select', { class: 'select' }, [el('option', { value: '', text: 'Mọi loại' }), ...Object.entries(TYPE_LABEL).map(([v, l]) => el('option', { value: v, text: l }))]);
  const topicSel = el('select', { class: 'select' }, [el('option', { value: '', text: 'Mọi chủ đề' })]);
  const sourceSel = el('select', { class: 'select' }, [el('option', { value: '', text: 'Mọi nguồn' }), ...Object.entries(SOURCE_LABEL).map(([v, l]) => el('option', { value: v, text: l }))]);
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.q = searchInput.value.trim(); state.page = 1; load(); }, 250);
  });
  typeSel.addEventListener('change', () => { state.type = typeSel.value; state.page = 1; load(); });
  sourceSel.addEventListener('change', () => { state.source = sourceSel.value; state.page = 1; load(); });
  topicSel.addEventListener('change', () => { state.topic = topicSel.value; state.page = 1; load(); });

  const listWrap = el('div', { style: 'margin-top:12px;' });
  const pager = el('div', { class: 'row', style: 'margin-top:10px; display:flex; justify-content:center; gap:8px;' });

  container.appendChild(el('div', { class: 'row' }, [searchInput, typeSel, topicSel, sourceSel]));
  container.appendChild(listWrap);
  container.appendChild(pager);

  // nạp chủ đề
  host.call('kbOverview', {}).then((kb) => {
    for (const t of kb.topics) topicSel.appendChild(el('option', { value: t.topic, text: `${t.topic} (${t.count})` }));
  });

  async function load() {
    const res = await host.call('listEntries', { ...state });
    listWrap.innerHTML = '';
    if (!res.items.length) {
      listWrap.appendChild(el('p', { class: 'help', text: 'Không có bản ghi nào khớp bộ lọc.' }));
      pager.innerHTML = '';
      return;
    }
    const table = el('table', { class: 'table' }, [
      el('tr', {}, [el('th', { text: 'Loại' }), el('th', { text: 'Nội dung' }), el('th', { text: 'Chủ đề' }), el('th', { text: 'Nguồn' }), el('th', { text: 'Tin cậy' }), el('th', { text: '' })]),
    ]);
    for (const e of res.items) {
      const label = e.type === 'fact'
        ? `${e.subject} — ${e.predicate} — ${e.object}`
        : e.type === 'qa' ? `${e.question} → ${e.answer}`
        : e.type === 'rule' ? `Khi ${e.match?.kind} "${e.match?.value}" → ${e.content}`
        : (e.text || e.object || '');
      const row = el('tr', {}, [
        el('td', {}, [el('span', { class: 'badge', text: TYPE_LABEL[e.type] || e.type })]),
        el('td', { text: truncate(label, 130) }),
        el('td', { text: e.topic }),
        el('td', { text: SOURCE_LABEL[e.source] || e.source }),
        el('td', { text: Math.round((e.confidence || 0) * 100) + '%' }),
      ]);
      const actions = el('td', { style: 'white-space:nowrap;' }, [
        el('button', { class: 'btn small', text: 'Sửa', onclick: () => editEntry(e, () => load()) }),
        el('button', {
          class: 'btn small danger', text: 'Xóa',
          onclick: async () => {
            await host.call('deleteEntry', { id: e.id });
            toast('Đã xóa bản ghi.', 'ok');
            load();
          },
        }),
      ]);
      row.appendChild(actions);
      table.appendChild(row);
    }
    listWrap.appendChild(table);

    // phân trang
    const totalPages = Math.ceil(res.total / res.pageSize);
    pager.innerHTML = '';
    if (totalPages > 1) {
      pager.appendChild(el('span', { class: 'help', text: `Trang ${res.page}/${totalPages} — ${res.total} bản ghi` }));
      if (res.page > 1) pager.appendChild(el('button', { class: 'btn small', text: '← Trước', onclick: () => { state.page--; load(); } }));
      if (res.page < totalPages) pager.appendChild(el('button', { class: 'btn small', text: 'Sau →', onclick: () => { state.page++; load(); } }));
    }
  }

  function editEntry(e, done) {
    openModal((modal, close) => {
      modal.appendChild(el('h3', { text: 'Sửa bản ghi tri thức' }));
      const fields = {};
      const mkField = (label, key, type = 'input') => {
        const input = type === 'textarea' ? el('textarea', { class: 'textarea' }) : el('input', { class: 'input' });
        input.value = e[key] || '';
        fields[key] = input;
        modal.appendChild(el('div', { class: 'field' }, [el('label', { text: label }), input]));
      };
      if (e.type === 'fact') { mkField('Chủ thể', 'subject'); mkField('Quan hệ', 'predicate'); mkField('Đối tượng', 'object', 'textarea'); }
      else if (e.type === 'qa') { mkField('Câu hỏi', 'question'); mkField('Đáp án', 'answer', 'textarea'); }
      else if (e.type === 'rule') { mkField('Giá trị khớp', 'matchValue'); mkField('Nội dung phản hồi', 'content', 'textarea'); }
      else { mkField('Nội dung', 'text', 'textarea'); mkField('Chủ thể (nếu có)', 'subject'); }
      mkField('Chủ đề', 'topic');
      mkField('Độ tin cậy (0-1)', 'confidence');
      modal.appendChild(el('div', { class: 'modal-actions' }, [
        el('button', { class: 'btn', text: 'Hủy', onclick: close }),
        el('button', {
          class: 'btn primary', text: 'Lưu thay đổi',
          onclick: async () => {
            const patch = { topic: fields.topic.value.trim() };
            for (const [k, input] of Object.entries(fields)) {
              if (k === 'topic') continue;
              if (k === 'confidence') patch.confidence = Math.max(0, Math.min(1, parseFloat(input.value) || 0.8));
              else if (k === 'matchValue') patch.match = { kind: e.match?.kind || 'contains', value: input.value.trim() };
              else patch[k] = input.value.trim();
            }
            try {
              await host.call('updateEntry', { id: e.id, patch });
              close();
              toast('Đã lưu thay đổi và cập nhật chỉ mục.', 'ok');
              done();
            } catch (err) { toast(err.message, 'err'); }
          },
        }),
      ]));
    });
  }

  load();
}

function truncate(s, n) {
  const t = String(s || '');
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
