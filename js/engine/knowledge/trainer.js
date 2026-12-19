// ============================================================
// KNOWLEDGE ENGINE - TRAINER (kiểm soát chất lượng tri thức)
// - Phát hiện TRÙNG LẶP: Jaccard + containment trên bộ token chuẩn hóa
// - Phát hiện MÂU THUẪN: cùng chủ thể + cùng quan hệ nhưng khác đối tượng
//   (có so sánh số: 8,5 triệu vs 8 triệu được coi là khác dữ kiện)
// - Hỗ trợ SỬA THÔNG TIN: cập nhật dữ kiện cũ khi người dùng đính chính
// Tất cả đều chạy thật trên dữ liệu, không phải nhãn hiển thị cho đẹp.
// ============================================================

import { deepNorm, stripDiacritics, lowerClean, extractNumbers } from '../util/text-utils.js';
import { tokenize } from '../nlp/tokenizer.js';

/** Bộ token nội dung của một bản ghi */
function entryTokenSet(entry) {
  const text = entry.type === 'qa'
    ? entry.question + ' ' + entry.answer
    : entry.type === 'rule'
      ? (entry.match?.value || '') + ' ' + (entry.content || '')
      : [entry.subject, entry.predicate, entry.object, entry.text].filter(Boolean).join(' ');
  const toks = tokenize(deepNorm(text)).filter((t) => !['la', 'va', 'cua', 'co', 'thi', 'ma'].includes(t));
  return new Set(toks);
}

/** Điểm giống nhau giữa 2 bản ghi (0..1) */
export function similarityBetween(a, b) {
  const sa = entryTokenSet(a), sb = entryTokenSet(b);
  let inter = 0;
  for (const x of sa) if (sb.has(x)) inter++;
  const j = inter / (sa.size + sb.size - inter || 1);
  const c = inter / Math.min(sa.size, sb.size) || 0;
  return Math.max(j, c * 0.85);
}

/** Quan hệ cùng "họ": 'có dân số' ~ 'dân số'; bỏ từ đệm */
function predicateFamily(p) {
  const n = stripDiacritics(lowerClean(p || ''));
  return n.replace(/\b(co|la|khoang|vao|dua tren|theo)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

// Quan hệ đa trị: một đối tượng thuộc nhiều vùng là hợp lệ, không phải mâu thuẫn
const MULTI_VALUED = new Set(['thuoc', 'nam o', 'nam trong', 'quay quanh']);

/** Tìm các bản ghi trùng với bản ghi cho trước (trong danh sách có sẵn) */
export function findDuplicates(candidate, existing, threshold = 0.82) {
  const out = [];
  for (const e of existing) {
    if (e.id === candidate.id) continue;
    const sim = similarityBetween(candidate, e);
    if (sim >= threshold) out.push({ entry: e, score: Math.round(sim * 100) / 100 });
  }
  return out;
}

/** Phát hiện mâu thuẫn của 1 fact với dữ kiện sẵn có */
export function findConflicts(candidate, existing) {
  if (candidate.type !== 'fact' || !candidate.subject) return [];
  const candSubj = deepNorm(candidate.subject);
  const candPred = predicateFamily(candidate.predicate);
  const out = [];
  for (const e of existing) {
    if (e.id === candidate.id || e.type !== 'fact' || !e.subject) continue;
    if (deepNorm(e.subject) !== candSubj) continue;
    const ePred = predicateFamily(e.predicate);
    if (ePred !== candPred) continue;
    if (MULTI_VALUED.has(candPred)) continue;
    const o1 = stripDiacritics(lowerClean(candidate.object || ''));
    const o2 = stripDiacritics(lowerClean(e.object || ''));
    if (!o1 || !o2) continue;
    if (o1 === o2) continue;
    // số gần nhau (chênh < 5% và cùng cỡ) coi như đồng nhất ("khoảng 8,5 triệu" vs "8,5 triệu")
    const n1 = extractNumbers(candidate.object), n2 = extractNumbers(e.object);
    if (n1.length && n2.length && nearlySame(n1.map((x) => x.value), n2.map((x) => x.value))) continue;
    if (o1.includes(o2) || o2.includes(o1)) continue;
    out.push(e);
  }
  return out;
}

function nearlySame(arr1, arr2) {
  if (arr1.length !== arr2.length) return false;
  const a = [...arr1].sort((x, y) => y - x), b = [...arr2].sort((x, y) => y - x);
  return a.every((v, i) => {
    const m = Math.max(Math.abs(v), Math.abs(b[i]), 1);
    return Math.abs(v - b[i]) / m < 0.05;
  });
}

/** Quét toàn bộ kho: trả về cặp trùng + nhóm mâu thuẫn */
export function scanAll(entries, { duplicateThreshold = 0.82, enableConflict = true } = {}) {
  const dupPairs = [];
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const sim = similarityBetween(entries[i], entries[j]);
      if (sim >= duplicateThreshold) dupPairs.push({ a: entries[i], b: entries[j], score: Math.round(sim * 100) / 100 });
    }
  }
  const conflicts = [];
  if (enableConflict) {
    const groups = new Map();
    for (const e of entries) {
      if (e.type !== 'fact' || !e.subject) continue;
      const key = deepNorm(e.subject) + '::' + predicateFamily(e.predicate);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    for (const [, list] of groups) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const o1 = stripDiacritics(lowerClean(list[i].object || ''));
          const o2 = stripDiacritics(lowerClean(list[j].object || ''));
          if (!o1 || !o2 || o1 === o2 || o1.includes(o2) || o2.includes(o1)) continue;
          const n1 = extractNumbers(list[i].object), n2 = extractNumbers(list[j].object);
          if (n1.length && n2.length && nearlySame(n1.map((x) => x.value), n2.map((x) => x.value))) continue;
          conflicts.push({ subject: list[i].subject, predicate: list[i].predicate, a: list[i], b: list[j] });
        }
      }
    }
  }
  return { dupPairs, conflicts };
}
