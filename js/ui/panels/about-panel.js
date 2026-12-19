// ============================================================
// PANEL HỆ THỐNG - thông tin hệ thống thật, sao lưu/phục hồi, giải thích
// rõ giới hạn và cách dữ liệu được lưu.
// ============================================================

import { el, toast, fmtBytes, openModal, closeModal } from '../dom.js';

export function renderAboutPanel(container, ctx) {
  container.innerHTML = '';
  const { host, version } = ctx;

  container.appendChild(el('h3', { text: 'Hệ thống & dữ liệu' }));

  // thông tin hệ thống
  const infoCard = el('div', { class: 'card' });
  infoCard.appendChild(el('h3', { text: 'Thông tin hệ thống', style: 'font-size:14px;' }));
  const infoList = el('div', { class: 'help', style: 'line-height:1.9; margin-top:8px;' });
  infoCard.appendChild(infoList);
  container.appendChild(infoCard);

  // sao lưu
  const backupCard = el('div', { class: 'card', style: 'margin-top:12px;' });
  backupCard.appendChild(el('h3', { text: 'Sao lưu & phục hồi', style: 'font-size:14px;' }));
  backupCard.appendChild(el('p', { class: 'help', text: 'Xuất toàn bộ kho kiến thức + cấu hình thành file JSON. Phục hồi sẽ THAY THẾ kho hiện tại bằng nội dung file.' }));
  const row = el('div', { class: 'row', style: 'display:flex; gap:8px; margin-top:8px;' });
  row.appendChild(el('button', {
    class: 'btn primary', text: 'Xuất bản sao lưu',
    onclick: async () => {
      const data = await host.call('exportData', {});
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tri-viet-sao-luu-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Đã xuất bản sao lưu.', 'ok');
    },
  }));
  const fileInput = el('input', { type: 'file', accept: '.json', class: 'input', style: 'flex:1 1 auto;' });
  row.appendChild(fileInput);
  row.appendChild(el('button', {
    class: 'btn', text: 'Phục hồi từ file',
    onclick: async () => {
      const file = fileInput.files[0];
      if (!file) { toast('Chọn file bản sao lưu trước.', 'warn'); return; }
      if (file.size > 10 * 1024 * 1024) { toast('File quá lớn (tối đa 10MB).', 'err'); return; }
      const text = await file.text();
      let data;
      try { data = JSON.parse(text); } catch { toast('File JSON không hợp lệ.', 'err'); return; }
      if (data.format !== 'triviet-backup') { toast('Đây không phải file sao lưu của Trí Việt.', 'err'); return; }
      openModal((modal, close) => {
        modal.appendChild(el('h3', { text: 'Phục hồi kho kiến thức?' }));
        modal.appendChild(el('p', { class: 'help', text: `File chứa ${data.entries?.length || 0} bản ghi và cấu hình đi kèm. Kho hiện tại sẽ bị THAY THẾ. Nên xuất bản sao lưu hiện tại trước.` }));
        modal.appendChild(el('div', { class: 'modal-actions' }, [
          el('button', { class: 'btn', text: 'Hủy', onclick: close }),
          el('button', {
            class: 'btn primary', text: 'Phục hồi',
            onclick: async () => {
              try {
                const res = await host.call('importBackup', { data });
                close();
                toast(`Đã phục hồi ${res.imported} bản ghi.`, 'ok');
                loadInfo();
              } catch (e) { toast(e.message, 'err', 6000); }
            },
          }),
        ]));
      });
    },
  }));
  backupCard.appendChild(row);
  container.appendChild(backupCard);

  // dữ liệu lưu ở đâu
  const dataCard = el('div', { class: 'card', style: 'margin-top:12px;' });
  dataCard.appendChild(el('h3', { text: 'Dữ liệu của bạn được lưu ở đâu?', style: 'font-size:14px;' }));
  dataCard.appendChild(el('p', { class: 'help', text: [
    '• Kiến thức tri thức (dữ kiện, hỏi-đáp, quy tắc, tài liệu) được lưu trong IndexedDB của TRÌNH DUYỆT trên thiết bị này.',
    '• Cấu hình tham số lưu trong localStorage của trình duyệt.',
    '• Cuộc hội thoại CHỈ tồn tại trong bộ nhớ RAM của phiên — tải lại trang là hội thoại biến mất (đúng thiết kế: chỉ một phiên duy nhất, không lưu lịch sử).',
    '• DỮ LIỆU CÓ THỂ MẤT khi: bạn xóa dữ liệu trình duyệt/cookie, dùng chế độ ẩn danh, hoặc đổi sang thiết bị/máy khác. Hãy xuất bản sao lưu định kỳ!',
  ].join('\n'), style: 'white-space:pre-wrap; line-height:1.8;' }));
  const storageLine = el('p', { class: 'help', text: 'Đang đo dung lượng…' });
  dataCard.appendChild(storageLine);
  container.appendChild(dataCard);

  // giới hạn trung thực
  const limitCard = el('div', { class: 'card', style: 'margin-top:12px;' });
  limitCard.appendChild(el('h3', { text: 'Giới hạn của hệ thống (nói thẳng)', style: 'font-size:14px;' }));
  limitCard.appendChild(el('p', { class: 'help', text: [
    '1. Đây là AI THUẦN CODE dựa trên kho tri thức + suy luận quy tắc, KHÔNG phải mô hình ngôn ngữ lớn. "Huấn luyện" ở đây nghĩa là bổ sung tri thức vào kho + chỉ mục, KHÔNG phải huấn luyện trọng số mô hình.',
    '2. AI chỉ trả lời những gì có trong kho tri thức hoặc suy luận bắc cầu hợp lệ từ đó. Ngoài phạm vi đó, AI sẽ thừa nhận chưa biết thay vì bịa.',
    '3. Khả năng hiểu tiếng Việt có trần: lỗi chính tả nặng, câu nói chơi phức tạp, đa nghĩa tinh vi có thể sai. Tham số nhóm NLP giúp cải thiện trong giới hạn.',
    '4. Kho tri thức nằm trong trình duyệt nên quy mô nhỏ hơn so với hệ thống có máy chủ. Mọi thứ chạy được nhờ IndexedDB + Web Worker.',
    '5. AI không có thông tin thời gian thực (tin tức, giá cả, thời tiết) — chỉ biết những gì bạn dạy.',
  ].join('\n'), style: 'white-space:pre-wrap; line-height:1.8;' }));
  container.appendChild(limitCard);

  // triển khai
  const deployCard = el('div', { class: 'card', style: 'margin-top:12px;' });
  deployCard.appendChild(el('h3', { text: 'Triển khai', style: 'font-size:14px;' }));
  deployCard.appendChild(el('p', { class: 'help', text: 'Toàn bộ dự án là file tĩnh (HTML/CSS/JS) — triển khai miễn phí bằng GitHub Pages, Netlify, Cloudflare Pages… Xem hướng dẫn chi tiết trong README.md của mã nguồn. Không cần máy chủ, không cần API key, không tốn phí.' }));
  container.appendChild(deployCard);

  async function loadInfo() {
    const info = await host.call('systemInfo', {});
    const est = await host.call('storageEstimate', {});
    infoList.innerHTML = '';
    const rows = [
      ['Phiên bản engine', 'v' + info.version],
      ['Chế độ chạy', info.runtime === 'main' ? 'Luồng chính (fallback)' : 'Web Worker (nền)'],
      ['Bản ghi tri thức', String(info.entries)],
      ['Token trong chỉ mục', String(info.indexTokens)],
      ['Kích thước từ điển tách từ', String(info.lexiconSize) + ' mục'],
      ['Bộ nhớ đệm câu hỏi', String(info.cacheSize) + ' mục'],
      ['Adapter lưu trữ', info.persistentAdapter],
    ];
    for (const [k, v] of rows) {
      infoList.appendChild(el('div', {}, [el('b', { text: k + ': ' }), document.createTextNode(v)]));
    }
    if (est) {
      storageLine.textContent = `Dung lượng đã dùng của trình duyệt: ${fmtBytes(est.usage)} / hạn mức ~${fmtBytes(est.quota)}`;
    } else {
      storageLine.textContent = 'Trình duyệt không báo cáo được dung lượng lưu trữ.';
    }
  }
  loadInfo();
}
