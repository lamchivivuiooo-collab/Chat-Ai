// ============================================================
// KNOWLEDGE ENGINE - CHỈ MỤC (INDEXER)
// Xây dựng chỉ mục đảo (inverted index) + thống kê IDF trong bộ nhớ.
// Chạy lại nhanh khi thêm/xóa tri thức -> kiến thức mới dùng được NGAY
// ở câu hỏi tiếp theo mà không cần tải lại trang.
// ============================================================

import { stripDiacritics, lowerClean } from '../util/text-utils.js';
import { tokenize } from '../nlp/tokenizer.js';
import { STOPWORDS, LIGHT_WORDS } from '../../../data/lexicon.js';

export const STOP_SET = new Set(STOPWORDS);
export const LIGHT_SET = new Set(LIGHT_WORDS);

/** Chuỗi dùng để đánh chỉ mục cho một bản ghi */
export function normalizeTextForIndex(entry) {
  let parts = [];
  if (entry.type === 'fact') {
    parts = [entry.subject, entry.predicate, entry.object, entry.topic, entry.tags.join(' ')];
  } else if (entry.type === 'qa') {
    parts = [entry.question, entry.answer, entry.topic, entry.tags.join(' ')];
  } else if (entry.type === 'rule') {
    parts = [entry.match?.value || '', entry.content, 'quy tắc', entry.topic];
  } else if (entry.type === 'example') {
    parts = [entry.subject, entry.predicate, entry.object, 'ví dụ', entry.topic];
  } else {
    parts = [entry.subject, entry.text, entry.object, entry.topic, entry.tags.join(' ')];
  }
  return stripDiacritics(lowerClean(parts.filter(Boolean).join(' ')));
}

export class Indexer {
  constructor() {
    this.inverted = new Map();   // token -> Map(entryId -> tf)
    this.docTokens = new Map();  // entryId -> Map(token -> tf)
    this.docLen = new Map();     // entryId -> số token nội dung
    this.idf = new Map();        // token -> idf
    this.N = 0;
  }

  /** Xây lại chỉ mục từ toàn bộ bản ghi (nhanh, chỉ trong RAM) */
  rebuild(entries) {
    this.inverted = new Map();
    this.docTokens = new Map();
    this.docLen = new Map();
    this.idf = new Map();
    this.N = entries.length;
    const df = new Map();

    for (const e of entries) {
      const raw = e._indexText || normalizeTextForIndex(e);
      e._indexText = raw;
      const toks = tokenize(raw);
      const tf = new Map();
      for (const t of toks) {
        if (STOP_SET.has(t)) continue; // bỏ hoàn toàn đồ từ
        tf.set(t, (tf.get(t) || 0) + 1);
      }
      this.docTokens.set(e.id, tf);
      this.docLen.set(e.id, tf.size || 1);
      for (const t of tf.keys()) {
        df.set(t, (df.get(t) || 0) + 1);
        if (!this.inverted.has(t)) this.inverted.set(t, new Map());
        this.inverted.get(t).set(e.id, tf.get(t));
      }
    }
    for (const [t, d] of df) {
      // IDF mượt: từ hiếm điểm cao, từ phổ biến điểm thấp, không âm
      this.idf.set(t, Math.log(1 + this.N / (1 + d)) + 0.1);
    }
    return this;
  }

  /** IDF của token; token lạ trả về giá trị cao (từ mới có giá trị tìm kiếm) */
  getIdf(t) {
    return this.idf.get(t) ?? Math.log(1 + this.N) + 0.1;
  }

  /** Trọng số loại token khi truy vấn */
  tokenQueryWeight(token, keywordImportance) {
    if (STOP_SET.has(token)) return 0;
    if (LIGHT_SET.has(token)) return 0.25;
    const base = 1;
    return base * keywordImportance;
  }

  /** Danh sách ứng viên chứa ít nhất 1 token (giới hạn searchLimit) */
  candidates(tokens, searchLimit = 120) {
    const seen = new Map(); // id -> số token khớp
    for (const t of tokens) {
      const postings = this.inverted.get(t);
      if (!postings) continue;
      for (const id of postings.keys()) seen.set(id, (seen.get(id) || 0) + 1);
    }
    // ưu tiên id khớp nhiều token nhất
    return [...seen.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, searchLimit)
      .map(([id]) => id);
  }
}
