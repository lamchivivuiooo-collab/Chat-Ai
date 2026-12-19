// ============================================================
// TẬP TỪ ĐÃ BIẾT (KNOWN WORDS)
// Cơ chế chống "sửa nhầm từ đúng": một âm tiết chỉ bị coi là lỗi chính
// tả khi nó KHÔNG có trong tập từ đã biết. Tập này gồm:
//   1) Âm tiết từ lexicon tĩnh (từ ghép + từ đơn + teencode)
//   2) Âm tiết từ TOÀN BỘ kho tri thức (nạp động khi rebuild) - nên
//      tên riêng bạn dạy (sông Cầu, Nam Cao...) không bao giờ bị "sửa"
// Kèm cơ chế CHỐNG MƠ HỒ: nếu một từ có >=2 ứng viên sửa cùng khoảng
// cách nhỏ nhất -> không dám sửa (tránh nhầm như "nong"~"nang"/"dong").
// ============================================================

import { stripDiacritics, lowerClean } from '../util/text-utils.js';
import { COMPOUNDS, SINGLE_WORDS, TEENCODE } from '../../../data/lexicon.js';

const STATIC_KNOWN = new Set();
const DYNAMIC_KNOWN = new Set();
const DYNAMIC_LIMIT = 20000;

function addWord(w) {
  const t = stripDiacritics(lowerClean(w));
  if (t && t.length >= 2) STATIC_KNOWN.add(t);
}

// Khởi tạo tập tĩnh: từng âm tiết của từ ghép + từ đơn + giá trị teencode
for (const c of COMPOUNDS) for (const syl of c.split(' ')) addWord(syl);
for (const w of SINGLE_WORDS) addWord(w);
for (const v of Object.values(TEENCODE)) if (v) for (const syl of v.split(' ')) addWord(syl);

/** Thêm từ (hoặc cụm - sẽ tách thành âm tiết) vào tập động */
export function addToKnown(phrase) {
  if (!phrase) return;
  const norm = stripDiacritics(lowerClean(phrase));
  if (!norm) return;
  for (const syl of norm.split(' ')) {
    if (syl.length >= 2 && DYNAMIC_KNOWN.size < DYNAMIC_LIMIT) DYNAMIC_KNOWN.add(syl);
  }
}

export function isKnownWord(word) {
  const t = stripDiacritics(lowerClean(word));
  return STATIC_KNOWN.has(t) || DYNAMIC_KNOWN.has(t);
}

export function knownSize() { return STATIC_KNOWN.size + DYNAMIC_KNOWN.size; }

/** Danh sách ứng viên cho sửa lỗi: chỉ từ tập đã biết */
export function knownWordList() {
  // duyệt cả hai tập (Set spread ghép mảng khi cần)
  return [...STATIC_KNOWN, ...DYNAMIC_KNOWN];
}
