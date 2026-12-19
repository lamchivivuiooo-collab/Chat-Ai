// ============================================================
// VIETNAMESE NLP - TÁCH TỪ (TOKENIZER)
// Tiếng Việt viết bằng âm tiết cách nhau bởi dấu cách, nên tách từ
// đúng nghĩa phải gộp âm tiết thành từ ghép. Thuật toán:
//   1. Tách văn bản thành dãy âm tiết (bỏ dấu câu)
//   2. Quét trái -> phải, ưu tiên cụm dài nhất có trong từ điển (max 4 âm tiết)
//   3. Âm tiết lẻ không có trong từ điển vẫn giữ nguyên (chủ thể riêng có)
// Từ điển = lexicon tĩnh + chủ thể/sự kiện trong kho tri thức (LEXICON ĐỘNG).
// Toàn bộ thao tác trên dạng ĐÃ BỎ DẤU để hiểu cả câu không dấu.
// ============================================================

import { stripDiacritics, lowerClean } from '../util/text-utils.js';
import { COMPOUNDS, SINGLE_WORDS } from '../../../data/lexicon.js';
import { addToKnown } from './known-words.js';

const MAX_PHRASE = 4; // độ dài cụm dài nhất (âm tiết)

// Từ điển tĩnh: cụm ghép + từ đơn, dạng bỏ dấu
const STATIC_LEXICON = new Set();
for (const w of COMPOUNDS) STATIC_LEXICON.add(stripDiacritics(lowerClean(w)));
for (const w of SINGLE_WORDS) STATIC_LEXICON.add(stripDiacritics(lowerClean(w)));

// Từ điển động: chủ thể trong kho tri thức được nạp thêm để tách từ chính xác hơn
const DYNAMIC_LEXICON = new Set();

export function addToLexicon(phrase) {
  if (!phrase) return;
  const norm = stripDiacritics(lowerClean(phrase));
  if (!norm) return;
  // chỉ thêm cụm >= 2 âm tiết (từ đơn đã có sẵn)
  if (norm.split(' ').length >= 2) DYNAMIC_LEXICON.add(norm);
  // đồng thời đưa các âm tiết vào tập từ đã biết (chống sửa nhầm tên riêng)
  addToKnown(norm);
}

export function lexiconSize() {
  return STATIC_LEXICON.size + DYNAMIC_LEXICON.size;
}

/** Kiểm tra một cụm (đã bỏ dấu) có trong từ điển không */
function inLexicon(phrase) {
  return STATIC_LEXICON.has(phrase) || DYNAMIC_LEXICON.has(phrase);
}

/** Dãy âm tiết đã bỏ dấu câu */
function syllables(stripped) {
  return stripped
    .replace(/[.,;:!?()"'`\-–—/\\|+*=<>#@$%^&~\[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/**
 * Tách từ. Đầu vào: chuỗi ĐÃ BỎ DẤU.
 * @returns {string[]} mảng token (từ/cụm)
 */
export function tokenize(strippedText) {
  const syls = syllables(strippedText);
  const tokens = [];
  let i = 0;
  while (i < syls.length) {
    let matched = null;
    // thử cụm dài nhất trước: 4, 3, 2 âm tiết
    for (let len = Math.min(MAX_PHRASE, syls.length - i); len >= 2; len--) {
      const cand = syls.slice(i, i + len).join(' ');
      if (inLexicon(cand)) { matched = cand; i += len; break; }
    }
    if (!matched) { matched = syls[i]; i++; }
    tokens.push(matched);
  }
  return tokens;
}

/** Tách token nhưng giữ trọng số loại từ (để chấm điểm tìm kiếm):
 *  loại 'stop' (đồ từ), 'light' (từ câu hỏi), 'content' (nội dung) */
export function tokenizeWeighted(strippedText, stopwords, lightWords) {
  const tokens = tokenize(strippedText);
  const out = [];
  for (const t of tokens) {
    let kind = 'content';
    if (stopwords && stopwords.has(t)) kind = 'stop';
    else if (lightWords && lightWords.has(t)) kind = 'light';
    else if (t.length === 1 && !/\d/.test(t)) kind = 'light';
    out.push({ t, kind });
  }
  return out;
}

/** Bộ token (Set) bỏ từ chức năng - dùng cho so trùng ngữ cảnh */
export function contentTokenSet(strippedText, stopwords, lightWords) {
  const toks = tokenizeWeighted(strippedText, stopwords, lightWords)
    .filter((x) => x.kind === 'content')
    .map((x) => x.t);
  return new Set(toks);
}
