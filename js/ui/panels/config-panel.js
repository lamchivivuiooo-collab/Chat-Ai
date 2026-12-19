// ============================================================
// PANEL CẤU HÌNH - hiển thị mọi tham số với mô tả + ảnh hưởng thật
// + cách điều chỉnh. Nút: Khôi phục mặc định / Lưu / Kiểm tra / Tối ưu tự động.
// Mỗi thay đổi được áp dụng NGAY vào engine (đ-filled thật vào logic).
// ============================================================

import { el, $, toast, drawBarChart } from '../dom.js';
import { PARAM_DEFS, GROUP_META, DEFAULT_CONFIG, PRESETS } from '../../engine/config/params.js';

const SVG = {
  reset: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  save: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
};

export function renderConfigPanel(container, ctx) {
  container.innerHTML = '';
  const { configManager, host, refreshPreview } = ctx;

  container.appendChild(el('h3', { text: 'Cấu hình AI' }));
  container.appendChild(el('p', { class: 'sub', text: 'Toàn bộ tham số dưới đây đều được kết nối thật với bộ não AI — thay đổi là có tác dụng ngay, không có tham số trang trí.' }));

  // thanh công cụ
  const tools = el('div', { class: 'row', style: 'margin-bottom:16px; flex-wrap:wrap;' });
  tools.style.gap = '8px';
  const mkBtn = (label, cls, fn) => {
    const b = el('button', { class: 'btn ' + cls, onclick: fn });
    b.innerHTML = label;
    return b;
  };
  tools.appendChild(mkBtn(`${SVG.save} Lưu cấu hình`, 'primary', () => {
    configManager.save();
    toast('Đã lưu cấu hình vào trình duyệt.', 'ok');
  }));
  tools.appendChild(mkBtn(`${SVG.reset} Khôi phục mặc định`, '', async () => {
    configManager.resetAll();
    await host.call('setConfig', { config: configManager.engineConfig() });
    renderConfigPanel(container, ctx);
    toast('Đã khôi phục toàn bộ giá trị mặc định.', 'ok');
  }));
  tools.appendChild(mkBtn('Kiểm tra cấu hình', '', async () => {
    const issues = configManager.validate();
    await host.call('setConfig', { config: configManager.engineConfig() });
    const probe = await host.call('validateConfig', {});
    const bad = issues.filter((i) => i.level === 'error');
    if (!probe.ok) {
      toast('Cấu hình có vấn đề: một câu hỏi kiểm chứng không chạy được. Xem console.', 'err', 5000);
      console.error('validateConfig', probe);
      return;
    }
    toast(bad.length
      ? `Đã sửa ${bad.length} giá trị sai phạm (kẹp lại giới hạn). Pipeline chạy tốt.`
      : issues.length
        ? `Cấu hình hợp lệ với ${issues.length} lưu ý. Pipeline chạy tốt.`
        : 'Cấu hình hợp lệ hoàn toàn, pipeline chạy tốt.', bad.length ? 'warn' : 'ok', 5000);
    renderConfigPanel(container, ctx);
  }));
  tools.appendChild(mkBtn('Tối ưu tự động (benchmark thật)', 'primary', async () => {
    toast('Đang chạy benchmark với 3 preset… (mỗi preset trả lời 10 câu hỏi thật)', 'info', 4000);
    try {
      const res = await host.call('optimize', {});
      configManager.values = { ...configManager.values, ...res.appliedConfig };
      configManager.save();
      renderOptimizeReport(container, ctx, res);
      toast(`Đã áp dụng preset tốt nhất: ${res.best}.`, 'ok', 5000);
    } catch (e) {
      toast('Tối ưu thất bại: ' + e.message, 'err');
    }
  }));
  container.appendChild(tools);

  // preset nhanh
  const presetRow = el('div', { class: 'row', style: 'margin-bottom:18px;' });
  for (const [key, preset] of Object.entries(PRESETS)) {
    presetRow.appendChild(el('button', {
      class: 'btn',
      title: preset.desc,
      onclick: async () => {
        configManager.applyPreset(key);
        await host.call('setConfig', { config: configManager.engineConfig() });
        renderConfigPanel(container, ctx);
        toast(`Đã áp preset "${preset.name}".`, 'ok');
      },
    }, [el('b', { text: preset.name }), document.createTextNode(' — ' + preset.desc.slice(0, 60) + '…')]));
  }
  container.appendChild(presetRow);

  // các nhóm tham số
  for (const group of ['nlp', 'reasoning', 'knowledge', 'response', 'performance']) {
    const meta = GROUP_META[group];
    const defs = PARAM_DEFS.filter((d) => d.group === group);
    container.appendChild(el('div', { class: 'section' }, [
      el('h3', { text: meta.label, style: 'margin-top:8px;' }),
      el('p', { class: 'sub', text: meta.desc }),
      el('div', { class: 'card' }, defs.map((def) => renderParam(def, configManager, ctx, container, ctx))),
    ]));
  }

  // xem thử chuẩn hóa (thấy tham số NLP tác động thật)
  container.appendChild(el('div', { class: 'section' }, [
    el('h3', { text: 'Xem thử bộ xử lý ngôn ngữ' }),
    el('p', { class: 'sub', text: 'Nhập một câu bất kỳ để xem tham số NLP hiện tại tác động thật tới chuẩn hóa + tách từ (dịch teencode, sửa lỗi chính tả, tách từ tiếng Việt).' }),
    el('div', { class: 'card' }, [
      previewBox(host, configManager, refreshPreview),
    ]),
  ]));
}

function previewBox(host, configManager) {
  const input = el('input', { class: 'input', placeholder: 'vd: thu do vn la gi / chào bạn nhé / lit ke...', value: 'Ha Noi co bn dan?' });
  const out = el('div', { class: 'help', style: 'margin-top:10px; line-height:1.7;' });
  const run = async () => {
    try {
      const res = await host.call('previewNormalization', { text: input.value });
      out.innerHTML = '';
      out.appendChild(el('div', {}, [el('b', { text: 'Đã dịch: ' }), document.createTextNode(res.fixes.length ? res.fixes.map((f) => `${f.from}→${f.to}`).join(', ') || '(không có)' : '(không có)')]));
      out.appendChild(el('div', {}, [el('b', { text: 'Chuẩn hóa: ' }), document.createTextNode(res.stripped)]));
      out.appendChild(el('div', {}, [el('b', { text: 'Tách từ: ' }), document.createTextNode(res.tokens.join(' | '))]));
    } catch (e) {
      out.textContent = 'Lỗi: ' + e.message;
    }
  };
  input.addEventListener('input', run);
  setTimeout(run, 60);
  return el('div', {}, [input, out]);
}

function renderParam(def, configManager, ctx, container) {
  const value = configManager.get(def.key);
  const row = el('div', { class: 'param' });

  const head = el('div', { class: 'param-head' }, [
    el('span', { class: 'param-name', text: def.label }),
    el('span', { class: 'param-value', text: formatValue(def, value) }),
    el('span', { class: 'help', text: `mặc định: ${formatValue(def, def.def)}` }),
  ]);
  row.appendChild(head);
  row.appendChild(el('div', { class: 'param-desc', text: def.desc }));
  row.appendChild(el('div', { class: 'param-effect' }, [
    el('b', { text: 'Ảnh hưởng thật: ' }),
    document.createTextNode(def.effect),
  ]));
  row.appendChild(el('div', { class: 'param-effect' }, [
    el('b', { text: 'Cách điều chỉnh: ' }),
    document.createTextNode(def.howTo),
  ]));

  const apply = async (v) => {
    configManager.set(def.key, v);
    head.querySelector('.param-value').textContent = formatValue(def, v);
    await ctx.host.call('setConfig', { config: configManager.engineConfig() });
  };

  if (def.type === 'slider') {
    const slider = el('input', { type: 'range', min: def.min, max: def.max, step: def.step, value });
    const minmax = el('span', { class: 'param-minmax', text: `${def.min} – ${def.max}${def.unit ? ' ' + def.unit : ''}` });
    slider.addEventListener('input', () => {
      head.querySelector('.param-value').textContent = formatValue(def, slider.value);
    });
    slider.addEventListener('change', () => apply(Number(slider.value)));
    row.appendChild(el('div', { class: 'param-slider-row' }, [slider, minmax]));
  } else if (def.type === 'toggle') {
    const wrap = el('label', { class: 'toggle-switch' });
    const input = el('input', { type: 'checkbox' });
    input.checked = !!value;
    input.addEventListener('change', () => apply(input.checked));
    wrap.appendChild(input);
    wrap.appendChild(el('span', { class: 'toggle-slider' }));
    row.appendChild(wrap);
  } else if (def.type === 'select') {
    const select = el('select', { class: 'select' }, def.options.map((o) => el('option', { value: String(o.value), text: o.label })));
    select.value = String(value);
    select.addEventListener('change', () => apply(def.options[0].value === 'number' || typeof def.options[0].value === 'number' ? Number(select.value) : select.value));
    row.appendChild(select);
  }
  return row;
}

function formatValue(def, v) {
  if (def.type === 'toggle') return v ? 'Bật' : 'Tắt';
  if (def.type === 'slider') return `${v}${def.unit ? ' ' + def.unit : ''}`;
  const opt = def.options?.find((o) => String(o.value) === String(v));
  return opt ? opt.label : String(v);
}

function renderOptimizeReport(container, ctx, res) {
  const old = $('#optimize-report');
  if (old) old.remove();
  const box = el('div', { class: 'card', id: 'optimize-report', style: 'margin-top:14px;' });
  box.appendChild(el('h3', { text: 'Báo cáo tối ưu tự động', style: 'font-size:14px;' }));
  box.appendChild(el('p', { class: 'sub', text: 'Mỗi preset đã trả lời 10 câu hỏi thật. Điểm = 55% độ tin cậy trung bình + 45% tốc độ. Preset tốt nhất đã được áp dụng.' }));
  const table = el('table', { class: 'table' }, [
    el('tr', {}, [el('th', { text: 'Preset' }), el('th', { text: 'Tổng thời gian' }), el('th', { text: 'Tin cậy TB' }), el('th', { text: 'Điểm' })]),
  ]);
  for (const r of res.results) {
    table.appendChild(el('tr', {}, [
      el('td', {}, [el('b', { text: r.name }), document.createTextNode(` — ${r.desc}`)]),
      el('td', { text: `${r.ms} ms` }),
      el('td', { text: `${r.avgConfidence}%` }),
      el('td', {}, [el('b', { text: String(r.score), style: r.preset === res.best ? 'color:var(--ok)' : '' })]),
    ]));
  }
  box.appendChild(table);
  container.insertBefore(box, container.querySelector('.section'));
}
