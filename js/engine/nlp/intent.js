// ============================================================
// VIETNAMESE NLP - NHẬN DIỆN Ý ĐỊNH (INTENT DETECTION)
// Không dừng ở từ khóa đơn lẻ: mỗi ý định nhận điểm từ NHIỀU tín hiệu
// (câu hỏi từ + vị trí xuất hiện + dấu hỏi + cấu trúc câu + độ dài).
// Điểm >= intentThreshold mới chấp nhận; thấp hơn thì phân loại an toàn
// là phát biểu/không rõ - AI thà hỏi lại còn hơn đoán bừa.
// ============================================================

import { stripDiacritics, lowerClean } from '../util/text-utils.js';

export const INTENT_LABELS = {
  question_what: 'Câu hỏi "là gì"',
  question_how: 'Câu hỏi "thế nào / cách"',
  question_why: 'Câu hỏi "vì sao"',
  question_where: 'Câu hỏi "ở đâu / thuộc đâu"',
  question_when: 'Câu hỏi "khi nào / năm nào"',
  question_who: 'Câu hỏi "ai"',
  question_count: 'Câu hỏi số lượng',
  command_define: 'Yêu cầu định nghĩa',
  command_explain: 'Yêu cầu giải thích',
  command_list: 'Yêu cầu liệt kê',
  command_compare: 'Yêu cầu so sánh',
  command_summarize: 'Yêu cầu tóm tắt',
  command_example: 'Yêu cầu ví dụ',
  teaching: 'Dạy kiến thức mới',
  correction: 'Sửa thông tin trước đó',
  rephrase: 'Nói lại ý',
  greeting: 'Lời chào',
  thanks: 'Lời cảm ơn',
  bye: 'Lời tạm biệt',
  about_self: 'Hỏi về AI',
  about_knowledge: 'Hỏi về kiến thức AI có',
  ack_yes: 'Đồng ý',
  ack_no: 'Phủ định',
  statement: 'Phát biểu / kể',
  unknown: 'Không rõ ý định',
};

// Bảng tín hiệu: regex chạy trên dạng ĐÃ BỎ DẤU, weight là trọng số.
// sig.pos=true nghĩa là khi khớp ở ĐẦU câu thì điểm x1.5.
const SIGNALS = [
  // ---- Lời xã giao (yêu cầu câu ngắn) ----
  { re: /^(xin chao|chao ban|chao anh|chao chi|chao em|chao|hello|hi|alo|hay day)\b/, w: 1.0, intent: 'greeting' },
  { re: /(cam on|thanks|thank you|tks|tkm)/, w: 1.0, intent: 'thanks' },
  { re: /(tam biet|goodbye|bye|hen gap lai|ngu ngon)/, w: 1.0, intent: 'bye' },

  // ---- Hỏi về chính AI ----
  { re: /(ban la ai|ban la gi|ban ten gi|gioi thieu ban than|nguoi tao ban la ai|ban la ai vay|ban la con gi)/, w: 1.2, intent: 'about_self' },
  { re: /(ban co the lam gi|ban lam duoc gi|ban giup gi duoc|chuc nang cua ban|ban hoat dong the nao|ban chay o dau|ban dung api khong|ban co dung api|ban la chatgpt khong|ban co phai chatgpt|ban co phai la ai nao|ban co phai la gpt|ban su dung mo hinh nao|ban hoc bang cach nao|ban co hoc duoc khong)/, w: 1.2, intent: 'about_self' },

  // ---- Hỏi về kho kiến thức của AI ----
  { re: /(ban biet gi|ban hoc duoc gi|kien thuc cua ban|ban nho gi|ban co nho khong|kho kien thuc co gi|ban da hoc gi|ban biet nhung gi|ban biet ve gi)/, w: 1.2, intent: 'about_knowledge' },

  // ---- Dạy kiến thức / sửa thông tin / nói lại ý ----
  { re: /^(ghi nho|hay ghi nho|ghi lai|luu lai|hay nho|nho giup|nho rang|nho la|hoi giup|cho minh biet rang|cho toi biet rang|luu y rang|luu y|toi muon day|minh muon day|day minh|teach|thong tin moi|co mot dieu|dung de moi ban|nhac ban)/, w: 1.3, intent: 'teaching', extract: true },
  { re: /(ghi nho|ghi lai|luu lai|nho rang|nho la|hoi giup|day minh rang|day minh la)/, w: 0.7, intent: 'teaching', extract: true },
  { re: /^(khong phai|sai roi|sai mat roi|nham roi|nham mat roi|khong dung roi|chua dung|khong chinh xac|sai|nham)/, w: 1.1, intent: 'correction' },
  { re: /(y toi la|y minh la|y cua toi la|y ban la|y em la|y minh muon hoi la|y cua minh la|y la|chinh la|y dang la|toan la|tac la|khoang la)/, w: 0.9, intent: 'rephrase', extract: true },
  { re: /^(khong,|khong |sai)/, w: 0.4, intent: 'correction' },

  // ---- Nhóm câu hỏi: là gì ----
  { re: /(la gi|nghia la gi|noi gi|co gi|gom nhung gi|cais gi|caisg|cai gi)/, w: 0.95, intent: 'question_what', pos: true },
  { re: /\bgi\b/, w: 0.4, intent: 'question_what', pos: true },
  { re: /\bgì\b/, w: 0.4, intent: 'question_what', pos: true },

  // ---- Nhóm câu hỏi khác ----
  { re: /(the nao|tnao|nhu the nao|cach nao|lam sao|lam sao de|bang cach nao|su dung the nao|hoat dong nhu the nao|tnao de)/, w: 1.0, intent: 'question_how', pos: true },
  { re: /(vi sao|tai sao|vi dau|do dau|ly do gi|vi ly do nao)/, w: 1.1, intent: 'question_why', pos: true },
  { re: /(o dau|odau|o cho nao|cho nao|noi nao|o noi nao|nam o|thuoc dau|thuoc noi|o khu vuc nao|o mien nao|chau luc nao|quoc gia nao|tinh nao|qua dau|chay qua dau|o dau vay)/, w: 1.0, intent: 'question_where', pos: true },
  { re: /\bdau\b/, w: 0.45, intent: 'question_where', pos: true },
  { re: /(khi nao|khi nao thi|bao gio|hox nao|hom nao|nam nao|ngay nao|thang nao|thoi gian nao|the ki nao|nam nao thi)/, w: 1.0, intent: 'question_when', pos: true },
  { re: /(la ai|cua ai|ai la|la ai vay|nguoi nao|do ai|boi ai|ten gi|ten la gi|ten cua ai)/, w: 1.0, intent: 'question_who', pos: true },
  { re: /(bao nhieu|bnhieu|bn la|mieu la|mieu|may con|may nguoi|may nam|may tuoi|bao lau|du bao nhieu|co bao nhieu|so luong bao nhieu|la may|bao nhieu km|bao nhieu nguoi)/, w: 1.0, intent: 'question_count', pos: true },

  // ---- Yêu cầu hành động ----
  { re: /(dinh nghia|dinh nghia la gi|khai niem la gi|noi ro khai niem)/, w: 1.05, intent: 'command_define', pos: true },
  { re: /(giai thich|giai thich ky|phan tich|noi ro|noi ky|chi tiet hon|ke cho minh|ke nghe|giai dam)/, w: 1.0, intent: 'command_explain', pos: true },
  { re: /(liet ke|ke ten|kể ten|nhung cai nao|co nhung loai nao|danh sach|nhung nao|cac loai nao|co nhung gi)/, w: 1.0, intent: 'command_list', pos: true },
  { re: /(so sanh|so sanh giua|khac nhau|khac gi|giong nhau|hon hay|tot hon hay|dung nao hon)/, w: 1.05, intent: 'command_compare', pos: true },
  { re: /(tom tat|tom lai|tom tat lai|y chinh|ngan gon lai|noi ngan gon|co tom tat)/, w: 1.05, intent: 'command_summarize', pos: true },
  { re: /(vi du|cho vi du|vi du ve|co vi du nao|vi du thuc te|minh hoa)/, w: 1.0, intent: 'command_example', pos: true },

  // ---- Lời dẫn "cho/muốn" (yếu, bổ trợ yêu cầu) ----
  { re: /^(cho minh|cho toi|cho em|minh muon|toi muon|em muon|ban cho|lam on cho|hoi cho|hoi ve)\b/, w: 0.25, intent: null, boost: 'request' },
];

// Từ hỏi chủ đề (gợi ý thuộc tính cần tra - dùng cho Reasoning Engine)
const PROPERTY_HINTS = [
  { re: /(dan so|bnhieu nguoi|so nguoi|dan\b)/, p: ['có dân số'] },
  { re: /(dien tich)/, p: ['có diện tích'] },
  { re: /(thu do)/, p: ['có thủ đô', 'là thủ đô của'] },
  { re: /(ngon ngu|chu viet|chu gi|chu quoc ngu)/, p: ['có ngôn ngữ chính thức', 'được viết bằng'] },
  { re: /(tien te|tien gi|dong tien)/, p: ['có đơn vị tiền tệ'] },
  { re: /(quanh|quay quanh|vi tinh)/, p: ['quay quanh'] },
  { re: /(chay qua|chay qua dau|song nao)/, p: ['chảy qua'] },
  { re: /(diem tham quan|cho choi|noi choi|diem noi tieng|noi tieng)/, p: ['có điểm tham quan nổi tiếng'] },
  { re: /(cong thuc hoa hoc|cong thuc)/, p: ['có công thức hóa học'] },
  { re: /(hinh dang|hinh gi)/, p: ['có hình dạng'] },
  { re: /(nhiet do|\bnong\b|\blanh\b|do may do|bao nhieu do|\bdo c\b)/, p: ['có nhiệt độ', 'sôi ở nhiệt độ'] },
  { re: /(vi du)/, p: ['có ví dụ'] },
  { re: /(tom tat|tom lai|tai lieu|y chinh|ngan gon|tong quan)/, p: ['tài liệu'] },
  { re: /(quoc khanh|le gi|ngay gi)/, p: ['có ngày Quốc khánh'] },
  { re: /(ve sit tinh|ve sinh tinh|nguoi tho bang gi|tho bang gi)/, p: ['thở bằng'] },
  { re: /(day nui|nui nao)/, p: ['có dãy núi lớn nhất'] },
  { re: /(song dai|song nao)/, p: ['có con sông chảy qua nổi tiếng', 'được gọi ở Việt Nam là'] },
  { re: /(ngon ngu chinh thuc)/, p: ['có ngôn ngữ chính thức'] },
  { re: /(thanh pho nao|thanh pho gi)/, p: ['có thành phố trực thuộc trung ương'] },
  { re: /(ten khac|ten goi khac)/, p: ['có tên gọi khác'] },
  { re: /(van be|mang)/, p: ['có vệ tinh tự nhiên'] },
  { re: /(ve do|xung quanh gi|quanh gi)/, p: ['quay quanh'] },
];

const QUESTION_FAMILY = ['question_what', 'question_how', 'question_why', 'question_where', 'question_when', 'question_who', 'question_count', 'command_define', 'command_explain', 'command_list', 'command_compare', 'command_summarize', 'command_example'];

const ACK_YES = ['ok', 'ung', 'co', 'dung', 'dung roi', 'vang', 'u', 'uh', 'um', 'duy', 'chuẩn', 'chuẩn luôn', 'oke', 'đồng ý', 'yes', 'hay đấy', 'hay lam'];
const ACK_NO = ['khong', 'ko', 'chua', 'khong co', 'khong dau', 'no', 'thôi', 'thoi'];

/**
 * Phát hiện ý định.
 * @param {string} stripped - văn bản đã chuẩn hóa bỏ dấu
 * @param {object} cfg - nlp.intentThreshold
 * @returns {{key,label,score,weak,propertyHints,extract,signalCount}}
 */
export function detectIntent(stripped, cfg) {
  const text = stripped;
  const threshold = cfg?.intentThreshold ?? 0.35;
  const hasQMark = text.includes('?');
  const words = text.split(' ').filter(Boolean);
  const scores = new Map(); // intent -> {score, hits, signals:[]}
  const boosts = new Set();

  for (const sig of SIGNALS) {
    const m = text.match(sig.re);
    if (!m) continue;
    const early = m.index !== undefined && m.index <= Math.max(0, text.length * 0.25);
    let w = sig.w * (sig.pos && early ? 1.5 : 1);
    if (sig.intent) {
      const cur = scores.get(sig.intent) || { score: 0, hits: 0, signals: [] };
      cur.score += w; cur.hits++;
      cur.signals.push(sig.re.source.slice(0, 30));
      scores.set(sig.intent, cur);
    }
    if (sig.boost) boosts.add(sig.boost);
  }

  // Dấu hỏi cộng điểm cho cả họ câu hỏi
  if (hasQMark) {
    for (const k of QUESTION_FAMILY) {
      const cur = scores.get(k) || { score: 0, hits: 0, signals: ['?'] };
      cur.score += 0.25; cur.hits++;
      scores.set(k, cur);
    }
  }
  // Dẫn từ "cho tôi hỏi/muốn biết" bổ trợ câu hỏi
  if (boosts.has('request') && hasQMark) {
    for (const k of QUESTION_FAMILY) {
      const cur = scores.get(k) || { score: 0, hits: 0 };
      cur.score += 0.2; cur.hits++;
      scores.set(k, cur);
    }
  }
  // Câu hỏi xã giao chỉ hợp lệ khi câu ngắn
  const shortText = words.length <= 5;
  for (const social of ['greeting', 'thanks', 'bye']) {
    if (scores.has(social) && !shortText) scores.delete(social);
  }
  // Acknowledgment (trả lời ngắn): chỉ khi rất ngắn và không có tín hiệu nào khác mạnh
  const bestExisting = [...scores.values()].reduce((mx, v) => Math.max(mx, v.score), 0);
  if (words.length <= 3 && bestExisting < 0.9) {
    const t = words.join(' ');
    if (ACK_NO.includes(t) || /^(khong|ko|chua)$/.test(t)) return pack('ack_no', 0.8, false, text);
    if (ACK_YES.includes(t)) return pack('ack_yes', 0.8, false, text);
  }

  // Chọn intent tốt nhất
  let best = null, bestScore = -1, bestHits = 0, bestSignals = [];
  for (const [k, v] of scores) {
    if (v.score > bestScore) { bestScore = v.score; best = k; bestHits = v.hits; bestSignals = v.signals; }
  }

  let key, score, weak = false;
  if (best && bestScore >= threshold) {
    key = best; score = Math.min(1, bestScore);
  } else if (hasQMark && best && bestScore > 0.15) {
    // có dấu hỏi nhưng tín hiệu lơi lỏng -> câu hỏi chung chung, đánh dấu weak
    key = best; score = Math.min(1, bestScore); weak = true;
  } else if (hasQMark) {
    key = 'question_what'; score = threshold; weak = true;
  } else if (words.length >= 3 && /\b(la|co|nam o|thuoc|duoc|di|la mot)\b/.test(text)) {
    key = 'statement'; score = 0.5;
  } else {
    key = 'unknown'; score = Math.max(0, bestScore);
  }

  const packed = pack(key, score, weak, text);
  packed.signalCount = bestHits;
  return packed;
}

function pack(key, score, weak, text) {
  const res = {
    key, score, weak,
    label: INTENT_LABELS[key] || key,
    propertyHints: extractPropertyHints(text),
    extract: extractSpecialContent(text, key),
    signals: [],
  };
  return res;
}

/** Gợi ý thuộc tính đang hỏi (tra cứu điều kiện cho Reasoning) */
export function extractPropertyHints(text) {
  const out = [];
  for (const { re, p } of PROPERTY_HINTS) {
    if (re.test(text)) for (const x of p) if (!out.includes(x)) out.push(x);
  }
  // Câu hỏi vị trí/chứa-in (chỉ với dạng câu hỏi, tránh dính "trực thuộc trung ương")
  if (!out.length && /(o dau|thuoc dau|thuoc noi|nam o|nam trong|chau luc nao|quoc gia nao|noi nao|khu vuc nao|mien nao|tinh nao|he nao|thuoc he)/.test(text)) {
    out.push('thuộc', 'nằm ở', 'là thủ đô của');
  }
  // "ai" hỏi người -> định nghĩa/thuộc tính chung
  if (!out.length && /\bai\b/.test(text)) out.push('là');
  // Mặc định: là / có
  if (!out.length) out.push('là', 'có');
  return out;
}

/** Tách nội dung đặc biệt: phần dạy / phần sửa / phần nói lại ý.
 *  Regex hỗ trợ CẢ dạng có dấu và không dấu - hàm có thể chạy trên
 *  văn bản GIỮ DẤU để bộ phân tích cú pháp (importer) hoạt động đúng. */
export function extractSpecialContent(text, key) {
  if (key === 'teaching') {
    // LƯU Ý: dùng greedy [\s:,]* để nuốt hết dấu ':' sau marker
    const m = text.match(/^(?:ghi\s+nho|ghi\s+nhớ|hay\s+ghi\s+nho|hay\s+ghi\s+nhớ|ghi\s+lai|ghi\s+lại|luu\s+lai|lưu\s+lại|hay\s+nho|hay\s+nhớ|nho\s+giup|nhớ\s+giúp|nho\s+rang|nhớ\s+rằng|nho\s+la|nhớ\s+là|cho\s+minh\s+biet\s+rang|cho\s+mình\s+biết\s+rằng|cho\s+toi\s+biet\s+rang|cho\s+tôi\s+biết\s+rằng|luu\s+y\s+rang|lưu\s+ý\s+rằng|luu\s+y|lưu\s+ý|toi\s+muon\s+day|tôi\s+muốn\s+dạy|minh\s+muon\s+day|mình\s+muốn\s+dạy|day\s+minh|dạy\s+mình|teach|thong\s+tin\s+moi|thông\s+tin\s+mới|co\s+mot\s+dieu|có\s+một\s+điều|dung\s+de\s+moi\s+ban|nhac\s+ban|nhắc\s+bạn)[\s:,]*(.*)$/i);
    if (m && m[1] && m[1].trim().length > 3) return { content: m[1].trim() };
    return { content: text };
  }
  if (key === 'rephrase') {
    const m = text.match(/(?:y\s+toi\s+la|ý\s+tôi\s+là|y\s+minh\s+la|ý\s+mình\s+là|y\s+cua\s+toi\s+la|ý\s+của\s+tôi\s+là|y\s+ban\s+la|ý\s+bạn\s+là|y\s+em\s+la|ý\s+em\s+là|y\s+minh\s+muon\s+hoi\s+la|ý\s+mình\s+muốn\s+hỏi\s+là|y\s+cua\s+minh\s+la|ý\s+của\s+mình\s+là|y\s+la|ý\s+là|chinh\s+la|chính\s+là|toan\s+la|toán\s+là|tac\s+la|tác\s+là|khoang\s+la|khoản\s+là)[\s:]*(.*)$/i);
    if (m && m[1] && m[1].trim().length > 2) return { content: m[1].trim() };
    return null;
  }
  if (key === 'correction') {
    // "Sai rồi, dân số là 8,5 triệu" -> lấy phần sau marker
    const m = text.match(/^(?:khong\s+phai|không\s+phải|sai\s+roi|sai\s+rồi|sai\s+mat\s+roi|sai\s+mất\s+rồi|nham\s+roi|nhầm\s+rồi|nham\s+mat\s+roi|nhầm\s+mất\s+rồi|khong\s+dung\s+roi|không\s+đúng\s+rồi|chua\s+dung|chưa\s+đúng|khong\s+chinh\s+xac|không\s+chính\s+xác|sai|nham|nhầm|khong|không)[\s,:]+(.*)$/i);
    if (m && m[1] && m[1].trim().length > 3) return { content: m[1].trim() };
    return { content: text };
  }
  return null;
}

/** Có phải câu khẳng định dạy biết (dùng cho đề xuất ghi nhớ) */
export function looksLikeFactStatement(text) {
  return /\b(la|co|thuoc|nam o|duoc thanh lap|do la)\b/.test(text) && text.split(' ').length >= 4;
}
