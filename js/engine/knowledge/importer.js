// ============================================================
// KNOWLEDGE ENGINE - NHẬP DỮ LIỆU (IMPORTER)
// Chuyển văn bản / JSON / TXT / Markdown / CSV thành bản ghi tri thức.
// Phân tích câu tiếng Việt theo mẫu S-V-O phổ biến, tạo cả chiều
// thuận và chiều ngược cho vài quan hệ (giúp tra từ 2 phía).
// KHÔNG dùng eval/Function: dữ liệu tải lên không bao giờ được thực thi.
// ============================================================

import { splitSentences, lowerClean, stripDiacritics, extractNumbers } from '../util/text-utils.js';

const MAX_ITEMS = 3000;

// ---------------- Phân tích câu thành bộ ba ----------------
const TEACH_MARKER_RE = /^\s*(?:ghi\s+nho|ghi\s+nhớ|ghi\s+lai|ghi\s+lại|hay\s+nho|hay\s+nhớ|nho\s+rang|nhớ\s+rằng|nho\s+la|nhớ\s+là|luu\s+lai|lưu\s+lại|luu\s+y|lưu\s+y)\s*[:：,]?\s*/i;

const PROPERTY_PATTERNS = [
  { re: /^dân\s+số\s+(?:của\s+)?(.{2,80}?)\s+(?:là|khoảng|vào khoảng|đạt|hiện là|đang là)\s*(.{2,300})$/i, p: 'có dân số' },
  { re: /^diện\s+tích\s+(?:của\s+)?(.{2,80}?)\s+(?:là|khoảng|vào khoảng|bằng|hiện là)\s*(.{2,300})$/i, p: 'có diện tích' },
  { re: /^(.{2,80}?)\s+(?:có\s+)?dân\s+số\s+(?:là|khoảng|vào khoảng|đạt|đang là|hiện là|hiện tại là)?\s*(.{2,300})$/i, p: 'có dân số' },
  { re: /^(.{2,80}?)\s+(?:có\s+)?diện\s+tích\s+(?:là|khoảng|vào khoảng|bằng|hiện là)?\s*(.{2,300})$/i, p: 'có diện tích' },
  { re: /^thủ\s+đô\s+(?:của)\s+(.{2,80}?)\s+(?:là|chính là)\s+(.{2,200})$/i, p: '__CAPITAL__' },
  { re: /^(.{2,80}?)\s+(?:có\s+)?thủ\s+đô\s+(?:là|chính là|gồm)?\s*(.{2,200})$/i, p: 'có thủ đô' },
  { re: /^(.{2,80}?)\s+(?:có\s+)?ngôn\s+ngữ\s+(?:chính\s+thức|thông\s+dụng)?\s+(?:là|là gì)?\s*(.{2,200})$/i, p: 'có ngôn ngữ chính thức' },
  { re: /^(.{2,80}?)\s+(?:có\s+)?đơn\s+vị\s+tiền\s+tệ\s+(?:là|gồm)?\s*(.{2,200})$/i, p: 'có đơn vị tiền tệ' },
  { re: /^(.{2,80}?)\s+được\s+thành\s+lập\s+(?:năm|vào năm|tháng)?\s*(.{2,120})$/i, p: 'được thành lập năm' },
  { re: /^(.{2,80}?)\s+ra\s+đời\s+(?:năm|vào năm)\s*(.{2,120})$/i, p: 'được thành lập năm' },
  { re: /^(.{2,80}?)\s+(?:chảy\s+qua|chạy\s+qua)\s+(.{2,200})$/i, p: 'chảy qua' },
  { re: /^(.{2,80}?)\s+nằm\s+(?:ở|trong|giữa)\s+(.{2,200})$/i, p: 'nằm ở' },
  { re: /^(.{2,80}?)\s+(?:thuộc|trực\s+thuộc)\s+(.{2,200})$/i, p: 'thuộc' },
];

/**
 * Phân tích 1 câu -> danh sách fact. Nếu không khớp mẫu nào -> null.
 */
export function sentenceToFact(sentence) {
  const s = sentence.trim().replace(/[.。]+$/, '');
  if (!s || s.length < 6 || s.length > 500) return null;
  // bỏ câu hỏi
  if (s.includes('?') || /\b(gì|bao nhiêu|thế nào|ai|đâu|khi nào|vì sao)\b/i.test(lowerClean(s))) return null;

  for (const pat of PROPERTY_PATTERNS) {
    const m = s.match(pat.re);
    if (m) {
      const subject = cleanSubject(m[1]);
      const obj = cleanObject(m[2]);
      if (!subject || !obj) return null;
      if (pat.p === '__CAPITAL__') {
        // tạo cả 2 chiều: "Việt Nam có thủ đô Hà Nội" + "Hà Nội là thủ đô của Việt Nam"
        return [
          { subject, predicate: 'có thủ đô', object: obj },
          { subject: obj, predicate: 'là thủ đô của', object: subject },
        ];
      }
      return [{ subject, predicate: pat.p, object: obj }];
    }
  }

  // Mẫu tổng quát: "X là Y" / "X có Y"
  let m = s.match(/^(.{2,80}?)\s+(?:chính\s+là|thường\s+là|được\s+gọi\s+là|là)\s+(.{2,400})$/i);
  if (m) {
    const subject = cleanSubject(m[1]);
    const obj = cleanObject(m[2]);
    if (subject && obj) return [{ subject, predicate: 'là', object: obj }];
  }
  m = s.match(/^(.{2,80}?)\s+có\s+(.{3,300})$/i);
  if (m) {
    const subject = cleanSubject(m[1]);
    const obj = cleanObject(m[2]);
    if (subject && obj) {
      // "có dân số..." chưa khớp pattern riêng thì đặt 'có' chung
      return [{ subject, predicate: 'có', object: obj }];
    }
  }
  return null;
}

function cleanSubject(s) {
  const t = s.trim()
    .replace(/^(còn|về|tuy nhiên|thật vậy|bởi vì|ngoài ra|hiện nay)[,\s]+/i, '')
    // gỡ dấu hai chấm / gạch đầu còn sót từ "Ghi nhớ:"
    .replace(/^[:：\-–,.\s"']+/, '')
    .replace(/["']+$/, '')
    .trim();
  return t.length >= 2 && t.length <= 80 ? t : null;
}
function cleanObject(s) {
  const t = s.trim().replace(/[;]+$/, '').trim();
  return t.length >= 1 && t.length <= 300 ? t : null;
}

// ---------------- Văn bản thuần (TXT / khối văn bản) ----------------
export function parsePlainText(text, { topic = 'Chung', source = 'user' } = {}) {
  const sentences = splitSentences(text);
  const items = [];
  let paraText = [];
  for (const sen0 of sentences) {
    // gỡ từ dẫn "ghi nhớ:" nếu người dùng dán cả cụm vào khối văn bản
    const sen = sen0.replace(TEACH_MARKER_RE, '').trim();
    const facts = sentenceToFact(sen);
    if (facts) {
      for (const f of facts) items.push({ type: 'fact', subject: f.subject, predicate: f.predicate, object: f.object, topic, source, text: sen });
    } else if (sen.length >= 15) {
      paraText.push(sen);
    }
  }
  // Câu không phân tích được -> gom thành bản ghi 'doc' để tìm kiếm/tóm tắt
  if (paraText.length) {
    for (const chunk of groupSentences(paraText, 3)) {
      items.push({ type: 'doc', text: chunk, topic, source, subject: guessSubject(chunk) || '' });
    }
  }
  return items.slice(0, MAX_ITEMS);
}

function groupSentences(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size).join(' '));
  return out;
}

function guessSubject(text) {
  // lấy cụm đầu câu (trước "là"/"có") làm chủ đề thô
  const m = text.match(/^(.{4,60}?)\s+(?:là|có|thuộc)\s+/);
  return m ? m[1].trim() : '';
}

// ---------------- JSON ----------------
export function parseJSON(text, { source = 'import' } = {}) {
  const errors = [];
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { items: [], errors: [`JSON không hợp lệ: ${e.message}`], warnings: [] };
  }
  const items = [];
  const warnings = [];
  const walk = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const it of arr.slice(0, MAX_ITEMS)) {
      if (it == null) continue;
      if (typeof it === 'string') {
        const facts = parsePlainText(it, { source });
        items.push(...facts);
        continue;
      }
      if (typeof it !== 'object') continue;
      if (it.q || it.question) {
        items.push({ type: 'qa', question: it.q || it.question, answer: it.a || it.answer || it.reply || '', topic: it.topic || it.chu_de || 'Chung', source });
      } else if (it.subject || it.chu_the || it.chuThe) {
        items.push({
          type: 'fact',
          subject: it.subject || it.chu_the || it.chuThe,
          predicate: it.predicate || it.quan_he || it.quanHe || 'là',
          object: it.object || it.doituong || it.doi_tuong || it.value || '',
          topic: it.topic || it.chu_de || 'Chung',
          source,
        });
      } else if (it.text || it.noi_dung || it.content) {
        const facts = parsePlainText(it.text || it.noi_dung || it.content, { topic: it.topic || 'Chung', source });
        items.push(...facts);
      } else if (Array.isArray(it.items) || Array.isArray(it.knowledge) || Array.isArray(it.facts)) {
        walk(it.items || it.knowledge || it.facts);
      } else if (it.rules && Array.isArray(it.rules)) {
        for (const r of it.rules) {
          items.push({ type: 'rule', match: r.match || { kind: 'contains', value: String(r.when || '') }, action: r.action || 'answer', content: String(r.answer || r.content || ''), topic: 'Quy tắc', source });
        }
      } else {
        warnings.push(`Bỏ qua một mục JSON không nhận dạng được mẫu: ${JSON.stringify(it).slice(0, 80)}`);
      }
    }
  };
  if (Array.isArray(data)) walk(data);
  else if (data && Array.isArray(data.items)) walk(data.items);
  else if (data && Array.isArray(data.knowledge)) walk(data.knowledge);
  else if (data && Array.isArray(data.qa)) walk(data.qa);
  else if (data && typeof data === 'object') walk([data]);
  else errors.push('JSON phải là mảng hoặc object có trường "items"/"knowledge"/"qa".');

  return { items: items.slice(0, MAX_ITEMS), errors, warnings: warnings.slice(0, 10) };
}

// ---------------- CSV ----------------
export function parseCSV(text, { source = 'import' } = {}) {
  const errors = [], warnings = [], items = [];
  const rows = splitCSVRows(text);
  if (!rows.length) return { items, errors: ['CSV trống.'], warnings };
  if (rows.length > MAX_ITEMS + 1) warnings.push('CSV quá lớn, chỉ lượng dữ liệu đầu tiên được nhập.');

  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));
  const norm = header.map((h) => stripDiacritics(h));
  const find = (...names) => norm.findIndex((h) => names.includes(h));

  let qI = find('question', 'q', 'cau hoi', 'cauhoi');
  let aI = find('answer', 'a', 'reply', 'cau tra loi', 'cautraloi');
  let sI = find('subject', 'chu the', 'chuthe', 'title', 'name');
  let pI = find('predicate', 'quan he', 'quanhe', 'relation');
  let oI = find('object', 'doi tuong', 'doituong', 'value', 'noi dung', 'noidung', 'content', 'text');
  let tI = find('topic', 'chu de', 'chude', 'category');

  let hasHeader = false;
  if ((qI >= 0 && aI >= 0) || (sI >= 0 && oI >= 0)) hasHeader = true;

  let start = 1;
  if (!hasHeader) {
    // đoán theo số cột của dòng đầu
    start = 0;
    const c = rows[0].length;
    if (c === 2) { qI = 0; aI = 1; }
    else if (c === 3) { sI = 0; pI = 1; oI = 2; }
    else if (c === 1) { oI = 0; }
    else { qI = 0; aI = 1; } // mặc định: cột đầu câu hỏi, cột sau đáp án
  } else if (tI < 0 && norm.includes('chu de')) tI = norm.indexOf('chu de');

  for (let i = start; i < rows.length && items.length < MAX_ITEMS; i++) {
    const cells = rows[i];
    if (!cells.length || cells.every((c) => !c.trim())) continue;
    const topic = tI >= 0 ? (cells[tI] || 'Chung').trim() : 'Chung';
    if (qI >= 0 && aI >= 0 && cells[qI]?.trim()) {
      items.push({ type: 'qa', question: cells[qI].trim(), answer: (cells[aI] || '').trim(), topic, source });
    } else if (sI >= 0 && cells[sI]?.trim()) {
      items.push({ type: 'fact', subject: cells[sI].trim(), predicate: pI >= 0 ? (cells[pI] || 'là').trim() : 'là', object: (cells[oI] || '').trim(), topic, source });
    } else if (oI >= 0 && cells[oI]?.trim()) {
      const facts = parsePlainText(cells[oI], { topic, source });
      items.push(...facts);
    } else {
      errors.push(`Dòng ${i + 1}: không nhận ra cột dữ liệu.`);
    }
  }
  if (errors.length > 10) errors.length = 10;
  return { items, errors, warnings: [] };
}

function splitCSVRows(text) {
  const rows = [];
  let row = [], cell = '', inQ = false;
  const delim = detectDelimiter(text);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch === '\r') { /* bỏ qua */ }
    else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length);
}

function detectDelimiter(text) {
  const first = text.split('\n')[0] || '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQ = false;
  for (const ch of first) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && counts[ch] !== undefined) counts[ch]++;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] || ',';
}

// ---------------- Markdown ----------------
export function parseMarkdown(text, { source = 'import' } = {}) {
  const items = [], warnings = [];
  const lines = text.split('\n');
  let topic = 'Chung';
  let pendingQ = null;
  let inCode = false;

  for (let i = 0; i < lines.length && items.length < MAX_ITEMS; i++) {
    let line = lines[i].trim();
    if (/^```/.test(line)) { inCode = !inCode; continue; } // bỏ khối code (an toàn)
    if (inCode) continue;
    if (!line) continue;

    // heading -> đổi chủ đề
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) {
      topic = h[1].replace(/[#*`]/g, '').trim().slice(0, 80) || 'Chung';
      continue;
    }
    // mẫu Q/A
    const qm = line.match(/^\*?\*?(?:Q|Câu hỏi|Câu hỏi)\*?\*?\s*[:：]\s*(.+)$/i) || line.match(/^\*?\*?Q\*?\*?\s*[:：]\s*(.+)$/i);
    if (qm) { pendingQ = qm[1].trim(); continue; }
    const am = line.match(/^\*?\*?(?:A|Đáp án|Trả lời|Answer)\*?\*?\s*[:：]\s*(.+)$/i);
    if (am && pendingQ) {
      items.push({ type: 'qa', question: pendingQ, answer: am[1].trim(), topic, source });
      pendingQ = null;
      continue;
    }
    // bullet / số thứ tự -> phân tích như câu
    line = line.replace(/^[-*•]\s+/, '').replace(/^\d+[.)]\s+/, '');
    // "**X** là Y" hoặc "X là Y"
    line = line.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1');
    if (!line) continue;
    const facts = sentenceToFact(line) ? [{ s: null }] : null;
    if (facts) {
      const parsed = sentenceToFact(line);
      for (const f of parsed) items.push({ type: 'fact', subject: f.subject, predicate: f.predicate, object: f.object, topic, source });
    } else if (line.length >= 12) {
      const more = parsePlainText(line, { topic, source });
      if (more.length) items.push(...more);
      else if (line.length >= 20) items.push({ type: 'doc', text: line, topic, source, subject: guessSubject(line) || '' });
    }
  }
  if (pendingQ) warnings.push('Có một câu hỏi chưa có đáp án đi kèm nên bị bỏ qua.');
  return { items, errors: [], warnings };
}

/** Điều phối theo phần mở rộng / kiểu */
export function parseAuto(text, kind, opts = {}) {
  switch (kind) {
    case 'json': return parseJSON(text, opts);
    case 'csv': return parseCSV(text, opts);
    case 'markdown': case 'md': return parseMarkdown(text, opts);
    case 'txt': case 'text': return { items: parsePlainText(text, opts), errors: [], warnings: [] };
    default: return { items: parsePlainText(text, opts), errors: [], warnings: [] };
  }
}
