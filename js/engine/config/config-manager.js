// ============================================================
// QUẢN LÝ CẤU HÌNH
// - Nạp/lưu localStorage (gọn, đồng bộ trên luồng UI)
// - Kiểm tra hợp lệ (validate): báo từng tham số sai phạm
// - Đặt lại mặc định / áp preset / tối ưu tự động (benchmark thật)
// ============================================================

import { PARAM_DEFS, DEFAULT_CONFIG, PRESETS } from './params.js';

const STORAGE_KEY = 'triviet.config.v1';

export class ConfigManager {
  constructor() {
    this.values = { ...DEFAULT_CONFIG };
    this.listeners = new Set();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        for (const def of PARAM_DEFS) {
          if (saved[def.key] !== undefined) {
            this.values[def.key] = clampTo(def, saved[def.key]);
          }
        }
      }
    } catch (e) { /* cấu hình hỏng -> dùng mặc định */ }
    return this.values;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.values));
      return true;
    } catch (e) { return false; }
  }

  get(key) { return this.values[key]; }

  set(key, value) {
    const def = PARAM_DEFS.find((p) => p.key === key);
    if (!def) return false;
    this.values[key] = clampTo(def, value);
    this.listeners.forEach((fn) => fn(this.values));
    return true;
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  resetAll() {
    this.values = { ...DEFAULT_CONFIG };
    this.save();
    this.listeners.forEach((fn) => fn(this.values));
    return this.values;
  }

  applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return false;
    for (const [k, v] of Object.entries(preset.values)) this.set(k, v);
    this.save();
    return true;
  }

  /** Kiểm tra toàn bộ cấu hình, trả về danh sách vấn đề + thông tin sửa */
  validate() {
    const issues = [];
    for (const def of PARAM_DEFS) {
      const v = this.values[def.key];
      if (v === undefined || v === null || v === '') {
        issues.push({ key: def.key, label: def.label, level: 'warn', msg: 'Chưa đặt giá trị, sẽ dùng mặc định.' });
        this.values[def.key] = def.def;
        continue;
      }
      const num = Number(v);
      if (def.type === 'slider' && (!Number.isFinite(num) || num < def.min || num > def.max)) {
        issues.push({ key: def.key, label: def.label, level: 'error', msg: `Giá trị ${v} ngoài khoảng cho phép [${def.min} – ${def.max}], đã kẹp lại.` });
        this.values[def.key] = clampTo(def, num);
      }
      if (def.type === 'select' && !def.options.some((o) => String(o.value) === String(v))) {
        issues.push({ key: def.key, label: def.label, level: 'error', msg: `Giá trị "${v}" không hợp lệ, đã trả về mặc định.` });
        this.values[def.key] = def.def;
      }
    }
    // cảnh báo chéo có ý nghĩa thực tế
    if (this.values.relevanceThreshold > 0.3 && this.values.retrieveCount <= 2) {
      issues.push({ key: 'relevanceThreshold', label: 'Ngưỡng liên quan tri thức', level: 'warn', msg: 'Ngưỡng cao + số bản ghi truy hồi thấp có thể khiến AI trả lời "chưa biết" rất nhiều.' });
    }
    if (this.values.maxProcessingTime < 1000 && this.values.retrieveCount >= 8) {
      issues.push({ key: 'maxProcessingTime', label: 'Thời gian xử lý tối đa', level: 'warn', msg: 'Ngân sách thời gian ngắn nhưng truy hồi nhiều: câu trả lời có thể bị dừng giữa chừng.' });
    }
    if (this.values.exampleFrequency > 0 && this.values.explanationDepth < 2) {
      issues.push({ key: 'exampleFrequency', label: 'Tần suất kèm ví dụ', level: 'info', msg: 'Ví dụ chỉ xuất hiện khi "Độ sâu giải thích" ≥ 2.' });
    }
    this.save();
    return { ok: !issues.some((i) => i.level === 'error'), issues };
  }

  /** Cấu hình cho engine (truyền vào worker mỗi lần chạy) */
  engineConfig() {
    return { ...this.values };
  }
}

function clampTo(def, v) {
  if (def.type === 'toggle') return !!v;
  if (def.type === 'select') {
    return def.options.some((o) => String(o.value) === String(v)) ? (typeof def.options[0].value === 'number' ? Number(v) : v) : def.def;
  }
  const num = Number(v);
  if (!Number.isFinite(num)) return def.def;
  return Math.max(def.min, Math.min(def.max, def.step ? Math.round(num / def.step) * def.step : num));
}

/** Snapshot cấu hình dạng dễ đọc cho báo cáo xuất file */
export function describeConfig(values) {
  return PARAM_DEFS.map((d) => ({ key: d.key, label: d.label, value: values[d.key], min: d.min, max: d.max, effect: d.effect }));
}
