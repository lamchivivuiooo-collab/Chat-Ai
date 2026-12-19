// ============================================================
// TIỆN ÍCH XỬ LÝ CHỮ - dùng chung cho mọi module (chạy được cả Node lẫn trình duyệt)
// ============================================================

/** Chuẩn hóa Unicode NFC (dấu tổ hợp về dạng dựng sẵn) */
export function nfc(s) {
  return String(s ?? '').normalize('NFC');
}

/** Bỏ dấu tiếng Việt: "Thủ đô" -> "thu do", "đ" -> "d" */
export function stripDiacritics(s) {
  if (!s) return '';
  let out = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Các ký tự đ/Đ riêng biệt không tách được bằng NFD
  out = out.replace(/đ/g, 'd').replace(/Đ/g, 'D');
  return out.normalize('NFC');
}

/** Chữ thường, gọn khoảng trắng */
export function lowerClean(s) {
  return nfc(s).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Chuẩn hóa sâu: thường + bỏ dấu + gọn khoảng trắng (dùng để so khớp) */
export function deepNorm(s) {
  return stripDiacritics(lowerClean(s));
}

/** Tách câu theo dấu chấm/!/?/; và xuống dòng */
export function splitSentences(text) {
  const t = nfc(text).replace(/\r/g, '');
  const parts = [];
  let cur = '';
  for (const ch of t) {
    cur += ch;
    if ('.!?;\n'.includes(ch)) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.filter((p) => p.length > 1);
}

/**
 * Khoảng cách Levenshtein có chặn sớm (bounded).
 * Trả về số bước chỉnh sửa nhỏ nhất, tối đa `max`; vượt max trả về max+1.
 */
export function levenshtein(a, b, max = Infinity) {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;
  let prev = new Array(lb + 1);
  let cur = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[lb];
}

/** Độ tương tự 0..1 dựa trên Levenshtein */
export function similarityRatio(a, b) {
  if (!a && !b) return 1;
  const m = Math.max(a.length, b.length) || 1;
  const d = levenshtein(a, b, m);
  return Math.max(0, 1 - d / m);
}

/** Jaccard giữa hai tập hợp 0..1 */
export function jaccard(setA, setB) {
  if (!setA.size && !setB.size) return 0;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const uni = setA.size + setB.size - inter;
  return uni === 0 ? 0 : inter / uni;
}

/** Tỉ lệ A được chứa trong B 0..1 */
export function containment(setA, setB) {
  if (!setA.size) return 0;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  return inter / setA.size;
}

const NUM_WORD = { 'một': 1, 'hai': 2, 'ba': 3, 'bốn': 4, 'năm': 5, 'sáu': 6, 'bảy': 7, 'tám': 8, 'chín': 9, 'mười': 10, 'trăm': 100, 'nghìn': 1000, 'ngàn': 1000, 'triệu': 1e6, 'tỷ': 1e9, 'tỉ': 1e9 };
const SUFFIX = { 'nghìn': 1e3, 'ngàn': 1e3, 'triệu': 1e6, 'tỷ': 1e9, 'tỉ': 1e9 };

/**
 * Trích số từ văn bản: "8,5 triệu", "3.360 km²", "năm 1975", "mười nghìn".
 * Trả về mảng { value, raw } đã sắp theo vị trí xuất hiện.
 */
export function extractNumbers(text) {
  const out = [];
  const s = lowerClean(text);
  // Số dạng 3.360 / 8,5 / 331,212 / 100
  const numRe = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;
  let m;
  while ((m = numRe.exec(s)) !== null) {
    let raw = m[0];
    let value;
    // 3.360 hoặc 331.212: dấu . là ngăn cách nghìn; 8,5: dấu , là thập phân
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(raw)) {
      value = parseFloat(raw.replace(/\./g, '').replace(',', '.'));
    } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(raw)) {
      value = parseFloat(raw.replace(/,/g, ''));
    } else {
      value = parseFloat(raw.replace(',', '.'));
    }
    if (Number.isNaN(value)) continue;
    // nhân theo hậu tố phía sau (khoảng 8,5 triệu)
    const tail = s.slice(m.index + raw.length, m.index + raw.length + 12).trim();
    for (const suf of ['triệu', 'tỷ', 'tỉ', 'nghìn', 'ngàn']) {
      if (tail.startsWith(suf)) { value *= SUFFIX[suf]; raw += ' ' + suf; break; }
    }
    out.push({ value, raw });
  }
  // Số bằng chữ: "mười nghìn", "hai trăm"
  const wordRe = /(một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(trăm|nghìn|ngàn|triệu|tỷ|tỉ)/g;
  while ((m = wordRe.exec(s)) !== null) {
    const v = (NUM_WORD[m[1]] || 1) * (NUM_WORD[m[2]] || 1);
    out.push({ value: v, raw: m[0] });
  }
  return out;
}

/** Năm 4 chữ số trong văn bản */
export function extractYears(text) {
  const s = lowerClean(text);
  const out = [];
  const re = /\b(1[5-9]\d{2}|20\d{2})\b/g;
  let m;
  while ((m = re.exec(s)) !== null) out.push({ value: parseInt(m[1], 10), raw: m[1] });
  return out;
}

/** Tạo id ngắn cho bản ghi tri thức */
let idCounter = 0;
export function uid(prefix = 'k') {
  idCounter++;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${rand}`;
}

/** Cắt chuỗi an toàn: bỏ ký tự điều khiển, giới hạn độ dài */
export function sanitizeText(s, maxLen = 20000) {
  if (s == null) return '';
  let out = String(s)
    .normalize('NFC')
    // bỏ ký tự điều khiển ngoài \n \t
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\uFEFF/g, '');
  if (out.length > maxLen) out = out.slice(0, maxLen);
  return out;
}

/** So khớp mờ 1 từ với danh sách ứng viên, trả về từ tốt nhất nếu đạt ngưỡng */
export function bestFuzzyMatch(word, candidates, minRatio, maxDistance) {
  let best = null, bestScore = 0;
  for (const c of candidates) {
    if (Math.abs(c.length - word.length) > maxDistance) continue;
    const d = levenshtein(word, c, maxDistance);
    if (d > maxDistance) continue;
    const score = 1 - d / (Math.max(word.length, c.length) || 1);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return bestScore >= minRatio ? { word: best, score: bestScore } : null;
}

/** Chuẩn hóa chuỗi để so đáp án test (thường + bỏ dấu + bỏ khoảng trắng thừa) */
export function answerKey(s) {
  return deepNorm(s).replace(/[.,;:!?"'`()\-]/g, ' ').replace(/\s+/g, ' ').trim();
}
