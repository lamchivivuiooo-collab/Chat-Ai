// ============================================================
// PANEL KIỂM TRA AI - chạy bộ test tiếng Việt 8 chiều THẬT qua pipeline,
// hiển thị điểm theo chiều (biểu đồ cột + radar), bảng chi tiết từng mục,
// và cho phép thêm câu kiểm tra thủ công (lưu localStorage).
// Điểm chỉ đến từ việc chạy thật — chưa chạy thì chưa có điểm.
// ============================================================

import { el, toast, openModal, closeModal, drawBarChart, drawRadarChart } from '../dom.js';
import { DIMENSIONS } from '../../engine/evaluation/test-suite.js';

const CUSTOM_KEY = 'triviet.customTests.v1';

export function renderEvalPanel(container, ctx) {
  container.innerHTML = '';
  const { host } = ctx;

  container.appendChild(el('h3', { text: 'Kiểm tra AI' }));
  container.appendChild(el('p', { class: 'sub', text: 'Bộ kiểm tra gồm nhiều dạng câu hỏi tiếng Việt chạy THẬT qua toàn bộ pipeline. Điểm chỉ được tính sau khi chạy — không tự phong điểm. Mục "ghi nhớ" dạy dữ kiện tạm thời rồi dọn dẹp sạch, không ô nhiễm kho của bạn.' }));

  const bar = el('div', { class: 'row', style: 'display:flex; gap:8px; margin-bottom:14px;' }, [
    el('button', {
      class: 'btn primary', text: 'Chạy bộ kiểm tra đầy đủ',
      onclick: run,
    }),
    el('button', { class: 'btn', text: 'Thêm câu kiểm tra thủ công', onclick: () => addCustomTest(container, ctx, render) }),
    el('button', { class: 'btn', text: 'Tải báo cáo JSON', onclick: downloadReport }),
  ]);
  container.appendChild(bar);

  const progressWrap = el('div', { style: 'display:none; margin-bottom:14px;' }, [
    el('div', { class: 'help', id: 'eval-progress-text', text: '' }),
    el('div', { class: 'progress', style: 'margin-top:6px;' }, [el('div', { class: 'progress-bar', id: 'eval-progress-bar', style: 'width:0%' })]),
  ]);
  container.appendChild(progressWrap);

  const resultArea = el('div');
  container.appendChild(resultArea);

  let lastReport = null;

  async function render() {
    const custom = getCustomTests();
    if (custom.length) {
      const box = el('div', { class: 'card', style: 'margin-bottom:14px;' });
      box.appendChild(el('h3', { text: `Câu kiểm tra thủ công của bạn (${custom.length})`, style: 'font-size:14px;' }));
      for (const t of custom) {
        const row = el('div', { class: 'row', style: 'display:flex; align-items:center; margin-top:6px; gap:8px;' }, [
          el('span', { style: 'flex:1;', text: t.prompt }),
          el('span', { class: 'help', text: t.dim }),
          el('button', { class: 'btn small danger', text: 'Xóa', onclick: () => { removeCustomTest(t); render(); } }),
        ]);
        box.appendChild(row);
      }
      resultArea.insertBefore(box, resultArea.firstChild);
    }
  }
  render();

  async function run() {
    const btn = bar.querySelector('button');
    btn.disabled = true;
    progressWrap.style.display = 'block';
    try {
      const report = await host.call('runEvaluation', { customTests: getCustomTests() }, (p) => {
        $('#eval-progress-text').textContent = `Đang kiểm tra ${p.done}/${p.total}: “${p.current}”`;
        $('#eval-progress-bar').style.width = `${Math.round((p.done / p.total) * 100)}%`;
      });
      lastReport = report;
      renderReport(resultArea, report);
      toast(`Hoàn thành: ${report.overall}% (${report.items.filter((i) => i.pass).length}/${report.items.length} mục đạt).`, report.overall >= 70 ? 'ok' : 'warn', 6000);
    } catch (e) {
      toast('Lỗi khi chạy kiểm tra: ' + e.message, 'err', 6000);
    }
    progressWrap.style.display = 'none';
    btn.disabled = false;
  }

  function downloadReport() {
    if (!lastReport) { toast('Chưa có kết quả nào — hãy chạy bộ kiểm tra trước.', 'warn'); return; }
    const blob = new Blob([JSON.stringify(lastReport, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tri-viet-bao-cao-kiem-tra-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}

function renderReport(area, report) {
  area.innerHTML = '';

  // tổng quan
  const head = el('div', { class: 'stat-grid', style: 'margin-bottom:14px;' }, [
    statCard(report.overall + '%', 'Điểm tổng'),
    statCard(`${report.items.filter((i) => i.pass).length}/${report.items.length}`, 'Mục đạt'),
    statCard(`${Math.round(report.totalMs)} ms`, 'Thời gian chạy'),
    statCard(new Date(report.timestamp).toLocaleTimeString('vi-VN'), 'Thời điểm'),
  ]);
  area.appendChild(head);

  // biểu đồ
  const dims = Object.entries(report.dims);
  const chartWrap = el('div', { class: 'chart-wrap', style: 'margin-bottom:14px;' });
  const barBox = el('div', { class: 'chart-box' }, [el('h4', { text: 'Điểm theo chiều năng lực (%)' })]);
  const barCanvas = el('canvas', { class: 'chart' });
  barBox.appendChild(barCanvas);
  const radarBox = el('div', { class: 'chart-box' }, [el('h4', { text: 'Hồ sơ năng lực' })]);
  const radarCanvas = el('canvas', { class: 'chart' });
  radarBox.appendChild(radarCanvas);
  chartWrap.appendChild(barBox);
  chartWrap.appendChild(radarBox);
  area.appendChild(chartWrap);

  requestAnimationFrame(() => {
    drawBarChart(barCanvas, dims.map(([key, d]) => ({ label: d.label.split(' ')[0], value: d.score, showValue: true, color: d.score >= 70 ? 'var(--ok)' : d.score >= 40 ? 'var(--warn)' : 'var(--danger)' })));
    drawRadarChart(radarCanvas, dims.map(([key, d]) => ({ label: d.label, value: d.score })));
  });

  // bảng chi tiết
  const table = el('table', { class: 'table' }, [
    el('tr', {}, [el('th', { text: 'Kết quả' }), el('th', { text: 'Chiều' }), el('th', { text: 'Câu hỏi' }), el('th', { text: 'Đánh giá AI' }), el('th', { text: 'Ghi chú' })]),
  ]);
  for (const item of report.items) {
    const dim = DIMENSIONS.find((d) => d.key === item.dim);
    const detail = item.failures?.length ? item.failures.join(' | ') : (item.turns?.slice(-1)[0]?.answer || '').slice(0, 90);
    table.appendChild(el('tr', {}, [
      el('td', {}, [el('span', { class: 'badge ' + (item.pass ? 'ok' : 'err'), text: item.pass ? 'ĐẠT' : 'RỚT' })]),
      el('td', { text: dim ? dim.label : item.dim }),
      el('td', { text: Array.isArray(item.prompt) ? item.prompt.join(' ⇒ ') : item.prompt }),
      el('td', {}, [el('span', { class: 'help', text: truncate((item.turns?.slice(-1)[0]?.answer || ''), 110) })]),
      el('td', {}, [el('span', { class: 'help', text: item.pass ? '—' : truncate(detail, 110), style: item.pass ? '' : 'color:var(--danger);' })]),
    ]));
  }
  const tableCard = el('div', { class: 'card', style: 'margin-top:6px;' }, [table]);
  area.appendChild(tableCard);
}

function statCard(num, lbl) {
  return el('div', { class: 'stat-card' }, [el('div', { class: 'num', text: num }), el('div', { class: 'lbl', text: lbl })]);
}

function addCustomTest(container, ctx, rerender) {
  openModal((modal, close) => {
    modal.appendChild(el('h3', { text: 'Thêm câu kiểm tra thủ công' }));
    const prompt = el('input', { class: 'input', placeholder: 'Câu hỏi kiểm tra, vd: "Thủ đô của Hàn Quốc là gì?"' });
    const expect = el('input', { class: 'input', placeholder: 'Đáp án PHẢI chứa (tách nhiều cụm bằng dấu |), vd: Seoul|Xoul' });
    const ban = el('input', { class: 'input', placeholder: "KHÔNG được chứa (tùy chọn), vd: Pyongyang" });
    const unknown = el('select', { class: 'select' }, [
      el('option', { value: '', text: 'Kỳ vọng: có câu trả lời có dữ kiện' }),
      el('option', { value: 'unknown', text: 'Kỳ vọng: AI phải thừa nhận chưa có dữ kiện' }),
    ]);
    const dimSel = el('select', { class: 'select' }, DIMENSIONS.map((d) => el('option', { value: d.key, text: d.label })));
    for (const f of [[prompt, 'Câu hỏi'], [expect, 'Nội dung bắt buộc trong đáp án'], [ban, 'Nội dung cấm']]) {
      modal.appendChild(el('div', { class: 'field' }, [el('label', { text: f[1] }), f[0]]));
    }
    modal.appendChild(el('div', { class: 'field' }, [el('label', { text: 'Loại kỳ vọng' }), unknown]));
    modal.appendChild(el('div', { class: 'field' }, [el('label', { text: 'Chiều năng lực' }), dimSel]));
    modal.appendChild(el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn', text: 'Hủy', onclick: close }),
      el('button', {
        class: 'btn primary', text: 'Thêm',
        onclick: () => {
          if (!prompt.value.trim()) { toast('Cần nhập câu hỏi.', 'warn'); return; }
          const list = getCustomTests();
          list.push({
            id: 'custom-' + Date.now(),
            dim: dimSel.value,
            prompt: prompt.value.trim(),
            check: {
              ...(expect.value.trim() ? { containsAny: expect.value.split('|').map((s) => s.trim()).filter(Boolean) } : {}),
              ...(ban.value.trim() ? { notContains: ban.value.split('|').map((s) => s.trim()).filter(Boolean) } : {}),
              ...(unknown.value ? { unknown: true } : {}),
            },
          });
          localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
          close();
          toast('Đã thêm câu kiểm tra thủ công.', 'ok');
          rerender();
        },
      }),
    ]));
  });
}

export function getCustomTests() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_KEY)) || []; } catch { return []; }
}
function removeCustomTest(t) {
  const list = getCustomTests().filter((x) => x.id !== t.id);
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
}

function truncate(s, n) {
  const t = String(s || '');
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
