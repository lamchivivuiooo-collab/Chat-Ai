// ============================================================
// VIETNAMESE NLP - TRÍCH XUẤT THỰC THỂ (ENTITY EXTRACTION)
// - Chủ thể: khớp với danh sách chủ thể trong kho tri thức (ưu tiên
//   khớp dài), hoặc từ viết hoa trong câu (trừ đầu câu).
// - Số liệu, năm, chuỗi trong ngoặc kép.
// Kết quả dùng cho Context Engine (chủ thể) và Reasoning (so sánh).
// ============================================================

import { stripDiacritics, lowerClean, extractNumbers, extractYears } from '../util/text-utils.js';

/**
 * @param {string} raw - văn bản gốc (giữ nguyên hoa/thường, dấu)
 * @param {string} stripped - văn bản đã chuẩn hóa bỏ dấu
 * @param {string[]} kbSubjects - các chủ thể trong kho tri thức (chuỗi gốc)
 * @returns {{subjects: string[], mainSubject: string|null, numbers: Array, years: Array, quoted: string[]}}
 */
export function extractEntities(raw, stripped, kbSubjects = []) {
  const res = { subjects: [], mainSubject: null, numbers: [], years: [], quoted: [] };

  // 1. Khớp chủ thể đã biết (không phân biệt hoa/thường, dấu)
  const strippedLower = ' ' + stripped + ' ';
  const known = [];
  for (const subj of kbSubjects) {
    const sNorm = stripDiacritics(lowerClean(subj));
    if (!sNorm || sNorm.length < 2) continue;
    // khớp nguyên cụm ở dạng bỏ dấu (biên từ)
    const re = new RegExp('(^|\\s)' + escapeReg(sNorm) + '($|\\s|\\?|\\.|,|!)', 'i');
    if (re.test(stripped)) known.push({ subj, len: sNorm.length });
  }
  known.sort((a, b) => b.len - a.len);
  for (const k of known) {
    if (!res.subjects.some((s) => stripDiacritics(lowerClean(s)) === stripDiacritics(lowerClean(k.subj)))) {
      res.subjects.push(k.subj);
    }
  }

  // 2. Từ viết hoa giữa câu (tên riêng tiềm năng) - chỉ dùng khi chưa có chủ thể biết trước
  const rawWords = raw.split(/\s+/);
  const capPhrases = [];
  let cur = [];
  rawWords.forEach((w, idx) => {
    const bare = w.replace(/[.,;:!?()"']/g, '');
    // chữ hoa ĐÚNG nghĩa: so sánh hoa/thường của ký tự đầu (tránh bug
    // khoảng ký tự Unicode làm "đâu" bị coi là chữ hoa)
    const first = bare.charAt(0);
    const isCap = first !== '' && first === first.toUpperCase() && first !== first.toLowerCase();
    const isLowerFn = /^(và|của|thuộc|nằm|ở|có|là|các|những|cho|từ|theo|về|trong|ngoài|trên|giữa|với|hay|hoặc|và)$/.test(lowerClean(bare));
    if (isCap && idx > 0 && !isLowerFn) {
      cur.push(bare);
    } else {
      if (cur.length >= 1) capPhrases.push(cur.join(' '));
      cur = [];
    }
  });
  if (cur.length) capPhrases.push(cur.join(' '));
  // loại cụm đã khớp với chủ thể biết trước
  for (const p of capPhrases) {
    const pN = stripDiacritics(lowerClean(p));
    const already = res.subjects.some((s) => stripDiacritics(lowerClean(s)).includes(pN));
    if (!already && p.length >= 2 && !res.subjects.includes(p)) res.subjects.push(p);
  }

  res.mainSubject = res.subjects[0] || null;

  // 3. Số & năm
  res.numbers = extractNumbers(raw);
  res.years = extractYears(raw);

  // 4. Chuỗi trong ngoặc kép
  const qRe = /["“”'']([^"“”'']{2,120})["“”'']/g;
  let m;
  while ((m = qRe.exec(raw)) !== null) res.quoted.push(m[1].trim());

  return res;
}

function escapeReg(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
