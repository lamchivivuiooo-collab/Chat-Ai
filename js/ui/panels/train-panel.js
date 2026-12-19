// ============================================================
// PANEL HUẤN LUYỆN - 4 cách nạp kiến thức + kiểm soát chất lượng:
//   1. Học kiến thức (văn bản tự do -> bộ ba dữ kiện)
//   2. Học cách trả lời (cặp hỏi-đáp mẫu)
//   3. Học quy tắc (luật xử lý có tác dụng thật trong pipeline)
//   4. Nhập tài liệu (JSON / TXT / Markdown / CSV)
// + Kiểm tra trùng lặp / mâu thuẫn + Kiểm tra AI đã tiếp thu chưa.
// Lưu ý trung thực: đây là "học tri thức" (bổ sung vào kho + chỉ mục),
// KHÔNG phải huấn luyện trọng số mô hình.
// ============================================================

import { el, toast, openModal, closeModal } from '../dom.js';

export function renderTrainPanel(container, ctx) {
  container.innerHTML = '';
  const { host } = ctx;

  container.appendChild(el('h3', { text: 'Huấn luyện AI' }));
  container.appendChild(el('p', { class: 'sub', text: 'Kiến thức thêm vào có thể dùng được NGAY ở câu hỏi tiếp theo (không cần tải lại trang). Đây là học tri thức — bổ sung dữ liệu vào kho và chỉ mục tìm kiếm — không phải huấn luyện trọng số mô hình (giới hạn đã ghi rõ ở tab Hệ thống).' }));

  const tabs = [
    { key: 'text', label: '1. Học kiến thức' },
    { key: 'qa', label: '2. Học cách trả lời' },
    { key: 'rule', label: '3. Học quy tắc' },
    { key: 'import', label: '4. Nhập tài liệu' },
    { key: 'check', label: 'Kiểm tra dữ liệu' },
    { key: 'absorb', label: 'Kiểm tra tiếp thu' },
  ];
  const tabBar = el('div', { class: 'row', style: 'gap:6px; margin-bottom:14px; flex-wrap:wrap;' });
  const body = el('div');
  container.appendChild(tabBar);
  container.appendChild(body);

  const setTab = (key) => {
    tabBar.querySelectorAll('button').forEach((b) => b.classList.toggle('primary', b.dataset.key === key));
    body.innerHTML = '';
    if (key === 'text') body.appendChild(textForm(host));
    if (key === 'qa') body.appendChild(qaForm(host));
    if (key === 'rule') body.appendChild(ruleForm(host));
    if (key === 'import') body.appendChild(importForm(host, container));
    if (key === 'check') body.appendChild(checkForm(host));
    if (key === 'absorb') body.appendChild(absorbForm(host));
  };
  for (const t of tabs) {
    const b = el('button', { class: 'btn small', text: t.label });
    b.dataset.key = t.key;
    b.addEventListener('click', () => setTab(t.key));
    tabBar.appendChild(b);
  }
  setTab('text');
}

function resultBox() {
  const box = el('div', { class: 'card', style: 'margin-top:12px; display:none;' });
  return box;
}

function showResult(box, title, lines, kind = 'ok') {
  box.style.display = 'block';
  box.style.borderLeft = `3px solid var(--${kind === 'ok' ? 'ok' : kind})`;
  box.innerHTML = '';
  box.appendChild(el('b', { text: title }));
  for (const line of lines.slice(0, 12)) {
    box.appendChild(el('div', { class: 'help', text: '• ' + line, style: 'margin-top:4px;' }));
  }
}

// ---------------- 1. Văn bản ----------------
function textForm(host) {
  const textarea = el('textarea', { class: 'textarea', placeholder: 'Nhập kiến thức dạng câu, ví dụ:\nSông Đà chảy qua Tây Bắc Việt Nam.\nThủ đô của Lào là Viêng Chăn.\nNhà văn Vũ Trọng Phụng là tác giả của truyện Số Đỏ.' });
  const topic = el('input', { class: 'input', placeholder: 'Chủ đề (không bắt buộc), ví dụ: Địa lý', value: '' });
  const result = resultBox();
  const btn = el('button', { class: 'btn primary', text: 'Dạy AI ngay' });
  btn.addEventListener('click', async () => {
    const text = textarea.value.trim();
    if (text.length < 6) { toast('Nội dung quá ngắn.', 'warn'); return; }
    if (text.length > 50000) { toast('Nội dung quá dài (tối đa 50.000 ký tự). Hãy chia nhỏ.', 'warn'); return; }
    btn.disabled = true;
    try {
      const res = await host.call('addTextKnowledge', { text, topic: topic.value.trim() || 'Được dạy trong chat' });
      const lines = [];
      for (const e of res.added.slice(0, 8)) {
        lines.push(e.type === 'fact' ? `${e.subject} — ${e.predicate} — ${e.object}` : `${e.type}: ${(e.text || e.question || '').slice(0, 70)}`);
      }
      if (res.duplicateSkipped.length) lines.push(`⚠ Đã bỏ qua ${res.duplicateSkipped.length} nội dung trùng lặp.`);
      if (res.conflicts.length) lines.push(`⚠ ${res.conflicts.length} dữ kiện có thể mâu thuẫn với dữ kiện có sẵn.`);
      if (res.added.length) lines.push('✓ AI có thể dùng kiến thức này NGAY ở câu hỏi tiếp theo — thử hỏi ở khung chat.');
      showResult(result, `Đã tiếp nhận ${res.added.length} dữ kiện mới:`, lines, res.added.length ? 'ok' : 'warn');
      if (!res.added.length && !res.duplicateSkipped.length) {
        lines.push('Mẹo: viết theo mẫu "X là Y", "X có Z", "Thủ đô của X là Y", "X thuộc Y" để AI phân tích được thành dữ kiện.');
        showResult(result, 'Chưa phân tích được dữ kiện nào:', lines, 'warn');
      }
      toast(res.added.length ? `Đã học ${res.added.length} dữ kiện mới.` : 'Không có dữ kiện mới nào được thêm.', res.added.length ? 'ok' : 'warn');
    } catch (e) {
      toast(e.message, 'err');
    }
    btn.disabled = false;
  });
  return el('div', { class: 'card' }, [
    el('div', { class: 'field' }, [el('label', { text: 'Nội dung kiến thức (mỗi câu một dữ kiện)' }), textarea]),
    el('div', { class: 'field' }, [el('label', { text: 'Chủ đề phân loại' }), topic]),
    el('div', { class: 'row', style: 'justify-content:flex-end; display:flex; gap:8px;' }, [el('span', { class: 'help', style: 'flex:1;', text: 'AI tự tách câu, phân tích S-V-O, tạo chỉ mục, kiểm tra trùng lặp và mâu thuẫn.' }), btn]),
    result,
  ]);
}

// ---------------- 2. Q&A ----------------
function qaForm(host) {
  const list = el('div');
  const addRow = (q = '', a = '') => {
    const qEl = el('input', { class: 'input', placeholder: 'Câu hỏi mẫu…', value: q });
    const aEl = el('textarea', { class: 'textarea', placeholder: 'Câu trả lời mẫu…', style: 'min-height:52px;' });
    aEl.value = a;
    const row = el('div', { class: 'card', style: 'margin-top:8px;' }, [
      el('div', { class: 'field' }, [el('label', { text: 'Câu hỏi' }), qEl]),
      el('div', { class: 'field' }, [el('label', { text: 'Đáp án' }), aEl]),
    ]);
    row._get = () => ({ q: qEl.value.trim(), a: aEl.value.trim() });
    list.appendChild(row);
  };
  addRow();
  const result = resultBox();
  const btn = el('button', { class: 'btn primary', text: 'Dạy các cặp hỏi-đáp' });
  btn.addEventListener('click', async () => {
    const pairs = [...list.children].map((row) => row._get()).filter((p) => p.q && p.a);
    if (!pairs.length) { toast('Cần ít nhất một cặp hỏi-đáp đủ cả câu hỏi và đáp án.', 'warn'); return; }
    btn.disabled = true;
    try {
      const res = await host.call('addQAPairs', { pairs, topic: 'Được dạy trong chat' });
      const lines = res.added.map((e) => `${short(e.question, 60)} → ${short(e.answer, 50)}`);
      if (res.duplicateSkipped.length) lines.push(`⚠ Bỏ qua ${res.duplicateSkipped.length} cặp trùng lặp.`);
      showResult(result, `Đã học ${res.added.length} cặp hỏi-đáp:`, lines);
      toast(`Đã học ${res.added.length} cặp hỏi-đáp.`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false;
  });
  return el('div', { class: 'card' }, [
    el('p', { class: 'help', text: 'Cặp hỏi-đáp giúp AI trả lời NGUYÊN VĂN đáp án bạn dạy khi câu hỏi trùng nhau — phù hợp cho cách trả lời chuẩn mực, câu cửa miệng, thông tin nội bộ.' }),
    list,
    el('div', { class: 'row', style: 'margin-top:10px; display:flex; gap:8px;' }, [
      el('button', { class: 'btn small', text: '+ Thêm dòng', onclick: () => addRow() }),
      el('span', { style: 'flex:1;' }),
      btn,
    ]),
    result,
  ]);
}

// ---------------- 3. Quy tắc ----------------
function ruleForm(host) {
  const kind = el('select', { class: 'select' }, [
    el('option', { value: 'contains', text: 'Tin nhắn CHỨA cụm từ…' }),
    el('option', { value: 'exact', text: 'Tin nhắn LÀ đúng cụm từ…' }),
    el('option', { value: 'intent', text: 'Ý định là… (greeting/thanks/bye/question_what/command_list/…)' }),
  ]);
  const value = el('input', { class: 'input', placeholder: 'Cụm từ hoặc tên ý định, vd: "mã giảm giá"' });
  const content = el('textarea', { class: 'textarea', placeholder: 'Phản hồi khi quy tắc khớp. Quy tắc có độ ưu tiên cao hơn suy luận thường.' });
  const result = resultBox();
  const btn = el('button', { class: 'btn primary', text: 'Thêm quy tắc' });
  btn.addEventListener('click', async () => {
    if (!value.value.trim() || !content.value.trim()) { toast('Cần đủ điều kiện và nội dung phản hồi.', 'warn'); return; }
    btn.disabled = true;
    try {
      const res = await host.call('addRule', { rule: { match: { kind: kind.value, value: value.value.trim() }, action: 'answer', content: content.value.trim(), topic: 'Quy tắc của tôi' } });
      if (res.duplicate) {
        showResult(result, 'Quy tắc trùng với quy tắc có sẵn, không thêm mới.', [], 'warn');
      } else {
        showResult(result, 'Đã thêm quy tắc (có tác dụng ngay):', [`Khi tin nhắn ${kind.options[kind.selectedIndex].text.toLowerCase()} "${value.value.trim()}" → AI trả lời theo nội dung bạn định.`]);
        toast('Đã thêm quy tắc, áp dụng ngay.', 'ok');
      }
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false;
  });
  return el('div', { class: 'card' }, [
    el('p', { class: 'help', text: 'Quy tắc được kiểm tra TRƯỚC khi suy luận — phù hợp để định ứng xử đặc thù (chào khách, trả lời câu hỏi về mã giảm giá…).' }),
    el('div', { class: 'field' }, [el('label', { text: 'Điều kiện khớp' }), kind]),
    el('div', { class: 'field' }, [el('label', { text: 'Giá trị' }), value]),
    el('div', { class: 'field' }, [el('label', { text: 'Phản hồi' }), content]),
    el('div', { class: 'row', style: 'display:flex; justify-content:flex-end;' }, [btn]),
    result,
  ]);
}

// ---------------- 4. Nhập tài liệu ----------------
function importForm(host, container) {
  let kind = 'txt';
  const info = {
    txt: 'Văn bản thuần: mỗi câu một dữ kiện theo mẫu "X là Y", "X có Z", "X thuộc Y"… Câu không phân tích được sẽ được lưu dạng tài liệu để tìm kiếm/tóm tắt.',
    md: 'Markdown: tiêu đề (#/##) → chủ đề; gạch đầu dòng → dữ kiện; mẫu "**Q:** … / **A:** …" → cặp hỏi-đáp. Khối code bị bỏ qua (an toàn).',
    csv: 'CSV: tự nhận dòng tiêu đề (question,answer | subject,predicate,object | text | topic) hoặc đoán theo số cột. Hỗ trợ dấu phẩy/chấm phẩy/tab và giá trị có ngoặc kép.',
    json: 'JSON: mảng các mục dạng {question, answer} hoặc {subject, predicate, object, topic} hoặc {text} hoặc {topic, items:[…]} hoặc {rules:[…]}',
  };
  const fileInput = el('input', { type: 'file', class: 'input', accept: '.json,.txt,.md,.markdown,.csv' });
  const textarea = el('textarea', { class: 'textarea', placeholder: '…hoặc dán trực tiếp nội dung vào đây' });
  const kindSel = el('select', { class: 'select' }, Object.keys(info).map((k) => el('option', { value: k, text: k.toUpperCase() })));
  const kindInfo = el('p', { class: 'help', text: info.txt });
  kindSel.addEventListener('change', () => { kind = kindSel.value; kindInfo.textContent = info[kind]; });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast('File quá lớn (tối đa 10MB).', 'err'); fileInput.value = ''; return; }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['json', 'txt', 'md', 'markdown', 'csv'].includes(ext)) { kind = ext === 'markdown' ? 'md' : ext; kindSel.value = kind; kindInfo.textContent = info[kind]; }
    const reader = new FileReader();
    reader.onload = () => { textarea.value = String(reader.result || '').slice(0, 2000000); };
    reader.onerror = () => toast('Không đọc được file.', 'err');
    reader.readAsText(file, 'utf-8');
  });
  const result = resultBox();
  const btn = el('button', { class: 'btn primary', text: 'Nhập vào kho kiến thức' });
  btn.addEventListener('click', async () => {
    const text = textarea.value.trim();
    if (!text) { toast('Chưa có nội dung để nhập.', 'warn'); return; }
    if (text.length > 2 * 1024 * 1024) { toast('Nội dung vượt 2MB.', 'err'); return; }
    btn.disabled = true;
    try {
      const res = await host.call('importData', { kind, text, topic: 'Nhập tài liệu (' + kind.toUpperCase() + ')' });
      const lines = [];
      for (const e of res.added.slice(0, 8)) {
        lines.push(e.type === 'fact' ? `${e.subject} — ${e.predicate} — ${short(e.object, 50)}` : e.type === 'qa' ? `${short(e.question, 45)} → ${short(e.answer, 45)}` : `${e.type}: ${short(e.text || '', 60)}`);
      }
      if (res.parseErrors && res.parseErrors.length) lines.push(`✗ Lỗi phân tích: ${res.parseErrors[0]}`);
      if (res.parseWarnings && res.parseWarnings.length) lines.push(`⚠ ${res.parseWarnings[0]}`);
      if (res.duplicateSkipped.length) lines.push(`⚠ Bỏ qua ${res.duplicateSkipped.length} mục trùng lặp.`);
      if (res.conflicts.length) lines.push(`⚠ ${res.conflicts.length} dữ kiện mâu thuẫn tiềm năng.`);
      showResult(result, `Kết quả nhập (${kind.toUpperCase()}): thêm ${res.added.length} bản ghi.`, lines, res.added.length ? 'ok' : 'warn');
      toast(res.added.length ? `Đã nhập ${res.added.length} bản ghi.` : 'Không phân tích được mục nào.', res.added.length ? 'ok' : 'warn');
    } catch (e) { toast('Lỗi nhập: ' + e.message, 'err'); }
    btn.disabled = false;
  });
  return el('div', { class: 'card' }, [
    el('div', { class: 'field' }, [el('label', { text: 'Định dạng' }), kindSel, kindInfo]),
    el('div', { class: 'field' }, [el('label', { text: 'Chọn file (tối đa 10MB)' }), fileInput]),
    el('div', { class: 'field' }, [el('label', { text: 'Hoặc dán nội dung' }), textarea]),
    el('div', { class: 'row', style: 'display:flex; justify-content:flex-end;' }, [btn]),
    result,
  ]);
}

// ---------------- Kiểm tra dữ liệu ----------------
function checkForm(host) {
  const dupResult = resultBox();
  const confResult = resultBox();
  return el('div', {}, [
    el('div', { class: 'card' }, [
      el('h3', { text: 'Kiểm tra trùng lặp', style: 'font-size:14px;' }),
      el('p', { class: 'help', text: 'So toàn bộ kho theo độ giống token (ngưỡng "Phát hiện trùng lặp" trong Cấu hình).' }),
      el('div', { class: 'row', style: 'display:flex; margin-top:8px;' }, [
        el('button', {
          class: 'btn primary', text: 'Quét trùng lặp',
          onclick: async () => {
            const pairs = await host.call('scanDuplicates', {});
            const lines = pairs.slice(0, 10).map((p) => `[${Math.round(p.score * 100)}%] "${short(p.a.label, 40)}" ≈ "${short(p.b.label, 40)}"`);
            showResult(dupResult, pairs.length ? `Tìm thấy ${pairs.length} cặp trùng lặp:` : 'Không tìm thấy cặp trùng lặp nào.', lines, pairs.length ? 'warn' : 'ok');
          },
        }),
      ]),
      dupResult,
    ]),
    el('div', { class: 'card' }, [
      el('h3', { text: 'Kiểm tra mâu thuẫn', style: 'font-size:14px;' }),
      el('p', { class: 'help', text: 'Tìm các dữ kiện cùng chủ thể + cùng thuộc tính nhưng khác giá trị (vd: hai bản ghi dân số khác nhau).' }),
      el('div', { class: 'row', style: 'display:flex; margin-top:8px;' }, [
        el('button', {
          class: 'btn primary', text: 'Quét mâu thuẫn',
          onclick: async () => {
            const groups = await host.call('scanConflicts', {});
            const lines = groups.slice(0, 10).map((g) => `"${g.subject} — ${g.predicate}": "${short(g.a.object, 30)}" ≠ "${short(g.b.object, 30)}"`);
            showResult(confResult, groups.length ? `Tìm thấy ${groups.length} nhóm mâu thuẫn:` : 'Kho tri thức nhất quán, không phát hiện mâu thuẫn.', lines, groups.length ? 'warn' : 'ok');
          },
        }),
      ]),
      confResult,
    ]),
    el('div', { class: 'card' }, [
      el('h3', { text: 'Dọn dẹp', style: 'font-size:14px;' }),
      el('p', { class: 'help', text: 'Xóa TOÀN BỘ kho tri thức (kể cả dữ kiện nền). Nên xuất sao lưu trước.' }),
      el('div', { class: 'row', style: 'display:flex;' }, [
        el('button', {
          class: 'btn danger', text: 'Xóa toàn bộ dữ liệu huấn luyện',
          onclick: () => {
            openModal((modal, close) => {
              modal.appendChild(el('h3', { text: 'Xóa toàn bộ kho kiến thức?' }));
              modal.appendChild(el('p', { class: 'help', text: 'Hành động này xóa cả kiến thức nền lẫn kiến thức bạn dạy và không thể hoàn tác (trừ khi bạn đã xuất bản sao lưu).' }));
              modal.appendChild(el('div', { class: 'modal-actions' }, [
                el('button', { class: 'btn', text: 'Hủy', onclick: close }),
                el('button', {
                  class: 'btn danger', text: 'Xóa hết',
                  onclick: async () => {
                    await host.call('clearAllKnowledge', {});
                    close();
                    toast('Đã xóa toàn bộ kho kiến thức.', 'ok');
                  },
                }),
              ]));
            });
          },
        }),
      ]),
    ]),
  ]);
}

// ---------------- Kiểm tra tiếp thu ----------------
function absorbForm(host) {
  const question = el('input', { class: 'input', placeholder: 'Hỏi một câu mà AI chỉ trả lời được nếu đã tiếp nhận dữ liệu mới, vd: "Sông Cầu chảy qua đâu?"' });
  const result = resultBox();
  return el('div', { class: 'card' }, [
    el('p', { class: 'help', text: 'Nhập một câu hỏi để kiểm tra AI đã tiếp thu dữ liệu mới hay chưa: hệ thống chạy pipeline thật và cho biết câu trả lời có dùng bản ghi mới hay không.' }),
    el('div', { class: 'field' }, [el('label', { text: 'Câu hỏi kiểm tra' }), question]),
    el('div', { class: 'row', style: 'display:flex; justify-content:flex-end;' }, [
      el('button', {
        class: 'btn primary', text: 'Chạy kiểm tra',
        onclick: async () => {
          if (!question.value.trim()) { toast('Nhập câu hỏi trước.', 'warn'); return; }
          try {
            const res = await host.call('absorptionTest', { question: question.value.trim() });
            const lines = [`Câu trả lời: ${res.answer.slice(0, 180)}`];
            if (res.sources.length) {
              for (const s of res.sources.slice(0, 5)) lines.push(`Nguồn dùng: ${s.type} · ${s.label}`);
            } else {
              lines.push('AI không dùng bản ghi tri thức nào cho câu này.');
            }
            showResult(result, res.sources.length ? 'AI ĐÃ tiếp nhận và sử dụng tri thức.' : 'AI chưa dùng tri thức nào cho câu hỏi này.', lines, res.sources.length ? 'ok' : 'warn');
          } catch (e) { toast(e.message, 'err'); }
        },
      }),
    ]),
    result,
  ]);
}

function short(s, n = 50) {
  const t = String(s || '').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
