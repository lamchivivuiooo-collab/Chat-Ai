// ============================================================
// KNOWLEDGE ENGINE - LỚP LƯU TRỮ (STORAGE ADAPTER)
// Hai adapter cùng một giao diện:
//   - MemoryAdapter: trong RAM (dùng cho Web Worker test, Node test)
//   - IndexedDBAdapter (file riêng, trình duyệt): bền vững giữa các phiên
// KnowledgeStore quản lý bản ghi tri thức + rebuild chỉ mục khi thay đổi.
// Giới hạn bộ nhớ (memoryLimit) được kiểm soát thật: đầy thì từ chối thêm.
// ============================================================

import { uid, sanitizeText, lowerClean } from '../util/text-utils.js';
import { normalizeTextForIndex } from './indexer.js';

/** Chuẩn hóa một bản ghi tri thức thô thành định dạng chuẩn */
export function buildEntry(input, defaults = {}) {
  const now = Date.now();
  const type = ['fact', 'qa', 'rule', 'doc', 'example'].includes(input.type) ? input.type : 'doc';
  const entry = {
    id: input.id || uid(type === 'qa' ? 'qa' : type === 'rule' ? 'rule' : 'k'),
    type,
    subject: sanitizeText(input.subject || '', 200),
    predicate: sanitizeText(input.predicate || '', 120),
    object: sanitizeText(input.object || '', 1200),
    text: sanitizeText(input.text || '', 4000),
    question: sanitizeText(input.question || '', 400),
    answer: sanitizeText(input.answer || '', 4000),
    topic: sanitizeText(input.topic || '', 80) || 'Chung',
    tags: Array.isArray(input.tags) ? input.tags.slice(0, 12).map((t) => sanitizeText(t, 40)) : [],
    source: ['seed', 'user', 'import', 'correction'].includes(input.source) ? input.source : 'user',
    confidence: clamp01(Number.isFinite(input.confidence) ? input.confidence : defaults.confidence ?? 0.8),
    conflictWith: Array.isArray(input.conflictWith) ? input.conflictWith.slice(0, 20) : [],
    evalTemp: !!input.evalTemp,
    createdAt: input.createdAt || now,
    updatedAt: now,
    usageCount: input.usageCount || 0,
    lastUsedAt: input.lastUsedAt || 0,
  };
  if (type === 'rule') {
    entry.match = {
      kind: ['contains', 'intent', 'exact'].includes(input.match?.kind) ? input.match.kind : 'contains',
      value: sanitizeText(input.match?.value || '', 200),
    };
    entry.action = input.action === 'prepend' ? 'prepend' : input.action === 'append' ? 'append' : 'answer';
    entry.content = sanitizeText(input.content || '', 4000);
  }
  if (type === 'qa' && !entry.question) {
    entry.question = entry.text; entry.text = '';
  }
  // Token dùng cho tìm kiếm
  entry._indexText = normalizeTextForIndex(entry);
  return entry;
}

function clamp01(x) { return Math.max(0, Math.min(1, x)); }

// ------------------------------------------------------------------
export class MemoryAdapter {
  constructor() { this.map = new Map(); }
  async init() { return true; }
  async getAll() { return [...this.map.values()]; }
  async put(entry) { this.map.set(entry.id, entry); return entry.id; }
  async putMany(entries) { for (const e of entries) this.map.set(e.id, e); return entries.length; }
  async delete(id) { this.map.delete(id); }
  async deleteMany(ids) { for (const id of ids) this.map.delete(id); }
  async clear() { this.map.clear(); }
  async count() { return this.map.size; }
  async close() {}
}

// ------------------------------------------------------------------
export class KnowledgeStore {
  constructor(adapter) {
    this.adapter = adapter;
    this.entries = new Map();
    this.memoryLimit = 3000;
    this.onChanged = null; // callback sau mỗi thay đổi (để rebuild index)
    this._pending = []; // batch ghi lùi xuống DB
  }

  async init({ memoryLimit = 3000 } = {}) {
    this.memoryLimit = memoryLimit;
    await this.adapter.init();
    const all = await this.adapter.getAll();
    for (const e of all.slice(0, memoryLimit)) {
      e._indexText = normalizeTextForIndex(e);
      this.entries.set(e.id, e);
    }
    return this.entries.size;
  }

  get size() { return this.entries.size; }

  get(id) { return this.entries.get(id); }

  /** Danh sách chủ thể (cho entity extraction + lexicon động) */
  subjects() {
    const out = [];
    for (const e of this.entries.values()) {
      if (e.type === 'fact' && e.subject) out.push(e.subject);
      else if (e.type === 'qa' && e.question) { /* không lấy câu hỏi làm chủ thể */ }
    }
    return out;
  }

  topics() {
    const map = new Map();
    for (const e of this.entries.values()) {
      if (!e.topic) continue;
      map.set(e.topic, (map.get(e.topic) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([topic, count]) => ({ topic, count }));
  }

  /** Thêm một bản ghi (đã build). Đầy bộ nhớ -> từ chối rõ ràng */
  async add(entry) {
    if (this.entries.size >= this.memoryLimit && !this.entries.has(entry.id)) {
      const err = new Error(`Kho kiến thức đã đạt giới hạn bộ nhớ (${this.memoryLimit} bản ghi). Hãy tăng "Giới hạn bộ nhớ" trong Cấu hình, xóa bớt dữ liệu hoặc xuất sao lưu.`);
      err.code = 'MEMORY_FULL';
      throw err;
    }
    const built = entry.id && this.entries.has(entry.id) ? entry : buildEntry(entry);
    if (entry.id && entry._indexText) built._indexText = entry._indexText;
    this.entries.set(built.id, built);
    this._queueSave(built);
    return built;
  }

  /** Thêm nhiều bản ghi (import). Trả về {added, rejected} */
  async addMany(list, { skipDuplicateFn = null } = {}) {
    let added = [], rejected = [];
    for (const raw of list) {
      if (this.entries.size >= this.memoryLimit) {
        rejected.push({ raw, reason: 'Đã đạt giới hạn bộ nhớ.' });
        break;
      }
      const built = buildEntry(raw);
      if (skipDuplicateFn && skipDuplicateFn(built, added)) {
        rejected.push({ raw: built, reason: 'Trùng lặp với bản ghi có sẵn.' });
        continue;
      }
      await this.add(built);
      added.push(built);
    }
    await this.flush();
    return { added, rejected };
  }

  async update(id, patch) {
    const e = this.entries.get(id);
    if (!e) return null;
    const merged = { ...e, ...patch, id, updatedAt: Date.now() };
    const built = buildEntry(merged);
    this.entries.set(id, built);
    this._queueSave(built);
    await this.flush();
    return built;
  }

  async delete(id) {
    this.entries.delete(id);
    await this.adapter.delete(id);
  }

  async deleteMany(ids) {
    for (const id of ids) this.entries.delete(id);
    await this.adapter.deleteMany(ids);
  }

  async clear() {
    this.entries.clear();
    await this.adapter.clear();
  }

  async exportAll() {
    return [...this.entries.values()].map((e) => {
      const { _indexText, ...clean } = e;
      return clean;
    });
  }

  _queueSave(entry) {
    const { _indexText, ...clean } = entry;
    this._pending.push(clean);
    if (this._pending.length >= 50) this.flush();
  }

  async flush() {
    if (!this._pending.length) return;
    const batch = this._pending.splice(0, this._pending.length);
    await this.adapter.putMany(batch);
    if (this.onChanged) this.onChanged();
  }
}
