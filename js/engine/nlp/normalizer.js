// ============================================================
// VIETNAMESE NLP - BỘ CHUẨN HÓA (NORMALIZER)
// - Chuẩn hóa Unicode, chữ thường, khoảng trắng
// - Dịch teencode/viết tắt Internet tiếng Việt (bật/tắt được)
// - Sửa lỗi chính tả AN TOÀN: chỉ sửa từ KHÔNG có trong tập từ đã biết,
//   ứng viên duy nhất ở khoảng cách nhỏ nhất, similarity đạt ngưỡng.
// - Xóa đuôi lịch sự "ạ/nhé" để phân tích sạch hơn.
// Mọi tham số đều lấy từ cấu hình thật (config).
// ============================================================

import { nfc, lowerClean, stripDiacritics, levenshtein, sanitizeText } from '../util/text-utils.js';
import { TEENCODE } from '../../../data/lexicon.js';
import { isKnownWord, knownWordList } from './known-words.js';

const TEEN_KEYS = Object.keys(TEENCODE).filter((k) => TEENCODE[k] !== '');

// Các đuôi lịch sự/khoảng lặng có thể tách để phân tích (không đổi ý nghĩa)
const NOISE_TAILS = ['ạ', 'nhé', 'nhe', 'nha', 'dùm', 'giùm', 'được không', 'dc khong', 'thôi', 'thoi'];

let fixCache = new Map();

/**
 * Chuẩn hóa đầu vào.
 * @param {string} text - tin nhắn thô của người dùng
 * @param {object} cfg - tham số nhóm NLP: abbreviationHandling, spellingSensitivity, fuzzyThreshold
 * @returns {{raw, clean, stripped, teencoded, fixes: Array<{from,to}>}}
 */
export function normalizeInput(text, cfg) {
  const raw = sanitizeText(text, 2000);
  let clean = lowerClean(raw);

  // 1. Dịch teencode theo ranh giới từ
  let teencoded = clean;
  const fixes = [];
  if (cfg && cfg.abbreviationHandling !== false) {
    teencoded = teencoded.replace(/[a-zà-ỹđ]+/g, (w) => {
      const hit = TEENCODE[w];
      if (hit === undefined) return w;
      if (hit === '') { fixes.push({ from: w, to: '(bỏ)' }); return ''; }
      if (hit !== w) fixes.push({ from: w, to: hit });
      return hit;
    }).replace(/\s+/g, ' ').trim();
  }

  // 2. Bỏ đuôi lịch sự ở cuối câu (chỉ khi câu dài hơn đuôi + 1 từ)
  let work = teencoded;
  for (const tail of NOISE_TAILS) {
    if (work.endsWith(' ' + tail) && work.split(' ').length > 3) {
      work = work.slice(0, -tail.length - 1);
      break; // chỉ bỏ 1 đuôi
    }
  }

  // 3. Dạng bỏ dấu để so khớp
  let stripped = stripDiacritics(work);

  // 4. Sửa lỗi chính tả (mức độ theo spellingSensitivity: 0=tắt, 1=cân bằng, 2=nới)
  if (cfg && cfg.spellingSensitivity > 0) {
    const sens = cfg.spellingSensitivity;
    const minRatio = Math.max(0.75, cfg.fuzzyThreshold ?? 0.72);
    stripped = fixTypos(stripped, sens, minRatio, fixes);
  }

  return { raw: nfc(raw), clean, stripped, teencoded: work, fixes };
}

/**
 * Sửa lỗi chính tả AN TOÀN từng âm tiết:
 *  - Từ đã biết (lexicon hoặc kho tri thức) -> giữ nguyên tuyệt đối
 *  - Số, từ ngắn (<3) -> giữ nguyên
 *  - Tìm ứng viên trong tập từ đã biết: khoảng cách <= maxDist,
 *    chọn khoảng cách nhỏ nhất; nếu có >=2 ứng viên cùng khoảng cách
 *    (mơ hồ) -> KHÔNG sửa; similarity >= minRatio mới sửa.
 */
function fixTypos(stripped, sensitivity, minRatio, fixes) {
  if (fixCache.size > 8000) fixCache = new Map();
  const words = stripped.split(' ');
  const out = [];
  const maxDist = sensitivity >= 2 ? 2 : 1;
  for (const w of words) {
    const bare = w.replace(/[?.,!;:]+$/, ''); // bỏ dấu câu đuôi để xét
    const tail = w.slice(bare.length);
    if (!bare) { out.push(w); continue; }
    if (/^\d+$/.test(bare) || bare.length < 3) { out.push(bare + tail); continue; }
    if (isKnownWord(bare)) { out.push(bare + tail); continue; }

    const key = bare + '|' + sensitivity;
    let hit = fixCache.get(key);
    if (hit === undefined) {
      hit = bestSafeCorrection(bare, maxDist, minRatio) || bare;
      fixCache.set(key, hit);
    }
    if (hit !== bare) fixes.push({ from: bare, to: hit });
    out.push(hit + tail);
  }
  return out.join(' ');
}

function bestSafeCorrection(word, maxDist, minRatio) {
  let best = null, bestDist = maxDist + 1, bestCount = 0;
  for (const c of knownWordList()) {
    if (Math.abs(c.length - word.length) > maxDist) continue;
    const d = levenshtein(word, c, maxDist);
    if (d > maxDist) continue;
    if (d < bestDist) { bestDist = d; best = c; bestCount = 1; }
    else if (d === bestDist) bestCount++;
  }
  if (!best || bestDist === 0) return null;
  if (bestCount >= 2) return null; // mơ hồ: nhiều ứng viên ngang điểm -> không dám sửa
  const ratio = 1 - bestDist / (Math.max(word.length, best.length) || 1);
  if (ratio < minRatio) return null;
  return best;
}
