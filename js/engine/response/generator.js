// ============================================================
// RESPONSE GENERATION ENGINE
// Nguyên tắc CHỐNG BỊA: mọi con số, tên riêng, nội dung đưa vào câu
// trả lời đều BẮT BUỘC lấy từ dữ kiện tri thức đã tra được. AI chỉ
// được tự chọn cách diễn đạt (khung câu + từ nối) - không được tự tạo
// nội dung. Mỗi khung câu là một mẫu ngữ pháp, không phải câu trả lời
// viết sẵn theo nội dung.
// Các tham số response.* tác động thật: creativity, maxSentences,
// explanationDepth, exampleFrequency, formality, naturalness,
// repetitionPenalty, uncertaintyBehavior.
// ============================================================

import { stripDiacritics, lowerClean, answerKey } from '../util/text-utils.js';

const PRONOUNS = {
  friendly: { ai: 'mình', user: 'bạn' },
  neutral: { ai: 'tôi', user: 'bạn' },
  formal: { ai: 'tôi', user: 'Quý bạn' },
};

// Khung câu cho dữ kiện thuộc tính (X có P là Y)
const FRAMES_PROPERTY = [
  '{S} {P} {O}.',
  '{S} có {P} là {O}.',
  '{P} của {S} là {O}.',
  'Về {P}: {S} — {O}.',
  'Theo dữ liệu hiện có, {S} {P} {O}.',
  'Cụ thể, {S} {P} {O}.',
];

// Khung câu định nghĩa (X là Y)
const FRAMES_DEFINE = [
  '{S} là {O}.',
  '{S} được hiểu là {O}.',
  'Theo dữ liệu hiện có, {S} là {O}.',
  '{S} — {O}.',
  'Nói ngắn gọn: {S} là {O}.',
];

// Khung suy luận bắc cầu
const FRAMES_TRANSITIVE = [
  'Nối các dữ kiện có sẵn: {CHAIN} Từ đó, {S} {REL} {O}.',
  'Mình suy luận từ chuỗi dữ kiện: {CHAIN} Kết luận: {S} {REL} {O}.',
  'Dựa trên dữ kiện có thật — {CHAIN} nên {S} {REL} {O}.',
];

// Khung khi không đủ dữ kiện
const FRAMES_UNKNOWN_EXPLAIN = [
  'Mình chưa có đủ dữ liệu để trả lời chính xác về {FOCUS}. Mình chỉ trả lời dựa trên kiến thức đã được nạp sẵn hoặc bạn tự huấn luyện, nên mình sẽ không đoán bừa.',
  'Hiện tại kho kiến thức của mình chưa có thông tin về {FOCUS}. Thay vì bịa câu trả lời, mình xin nói thẳng là chưa biết.',
  'Mình không tìm thấy dữ kiện nào đủ tin cậy về {FOCUS} trong kho tri thức hiện tại.',
];
const FRAMES_UNKNOWN_ASK = [
  'Mình chưa đủ dữ liệu để trả lời về {FOCUS}. Bạn có thể nói rõ hơn về điều bạn muốn biết, hoặc dạy mình kiến thức này ở mục "Huấn luyện" không?',
  'Mình chưa hiểu trọn ý hoặc chưa có dữ kiện về {FOCUS}. Bạn thử diễn đạt lại, hoặc thêm kiến thức cho mình ở mục "Huấn luyện" nhé?',
];
const FRAMES_UNKNOWN_BEST = [
  'Mình chưa tìm được dữ kiện chính xác về {FOCUS}. Gần với câu hỏi của bạn nhất là: "{NEAR}". (Thông tin này có thể chưa trúng ý bạn.)',
  'Không có dữ kiện nào khớp hẳn {FOCUS}. Thông tin gần nhất mình có: "{NEAR}".',
];

// Khung mâu thuẫn dữ kiện
const FRAMES_CONFLICT = [
  'Kho tri thức đang có hai dữ kiện mâu thuẫn về {SUBJECT} — {PROPERTY}:\n• {A}\n• {B}\nBạn nên kiểm tra hoặc cập nhật lại trong mục "Kho kiến thức" để mình trả lời chính xác hơn.',
  'Có dữ kiện chưa đồng nhất: một bản ghi cho biết {A}, bản ghi khác lại ghi {B}. Mình không dám khẳng định bên nào đúng.',
];

// Khung xã giao
const SOCIAL = {
  greeting: [
    'Chào {USER}! {AI_NAME} sẵn sàng trả lời những gì có trong kiến thức. Bạn muốn hỏi gì?',
    'Xin chào {USER}! Rất vui được hỗ trợ. Bạn cứ hỏi nhé.',
    'Chào {USER}, mình đây. Bạn cần hỏi điều gì hôm nay?',
  ],
  bye: [
    'Tạm biệt {USER}! Lần sau quay lại thì cuộc trò chuyện mới sẽ bắt đầu (kiến thức đã dạy vẫn còn đó).',
    'Hẹn gặp lại {USER}!',
  ],
  ack_yes: [
    'Được, vậy bạn muốn tiếp tục hỏi gì nữa không?',
    'OK {USER}, mình sẵn sàng câu tiếp theo.',
  ],
  ack_no: [
    'Vậy thôi, nếu bạn muốn hỏi điều khác cứ nói nhé.',
    'Không sao. Bạn muốn hỏi thêm gì thì nhắn cho mình.',
  ],
};

const SELF_DESC = 'Mình là Trí Việt — AI tiếng Việt được xây dựng thuần bằng code JavaScript, chạy hoàn toàn trong trình duyệt của bạn. Mình KHÔNG dùng API của ChatGPT/Claude/Gemini hay bất kỳ dịch vụ AI nào, không cần API key, không cần máy chủ. Cách mình "suy nghĩ": xử lý ngôn ngữ tiếng Việt (tách từ, nhận ý định, hiểu ngữ cảnh) → tìm kiếm trong kho tri thức → suy luận từ dữ kiện → tạo câu trả lời có dẫn chiếu. Kiến thức mình biết đến hạn chế ở dữ kiện đã nạp và những gì bạn dạy; ngoài ra mình sẽ nói thẳng là chưa biết.';

const CONNECTORS = ['Cụ thể,', 'Ngoài ra,', 'Bên cạnh đó,', 'Đồng thời,', 'Cũng cần biết:'];

// ------------------------------------------------------------------
function pickFrame(bank, cfg, session) {
  const creativity = (cfg.creativity ?? 35) / 100;
  const repPenalty = (cfg.repetitionPenalty ?? 50) / 100;
  const recent = new Set(session.recentFrames.slice(-4));

  const n = bank.length;
  // số khung được xét tăng theo creativity
  const poolSize = Math.max(1, Math.min(n, Math.round(2 + creativity * (n - 2))));
  const pool = bank.slice(0, poolSize);
  const weights = pool.map((f, i) => {
    let w = 1 - i * creativity * 0.5; // khung hiếm hơn trọng số thấp hơn
    if (recent.has(f)) w *= 1 - repPenalty * 0.85;
    return Math.max(0.02, w);
  });
  // chọn có trọng số
  let total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[0];
}

function fill(frame, vars) {
  return frame.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

function shortLabel(text, max = 60) {
  const t = String(text || '').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

/** Thuộc tính hiển thị: "có dân số" -> "dân số" */
function displayProperty(p) {
  return String(p || '').replace(/^có\s+/, '').replace(/^nằm\s+ở\s*$/, 'vị trí');
}

// ------------------------------------------------------------------
/**
 * Tạo câu trả lời.
 * @param {object} conclusion - kết quả từ Reasoner
 * @param {object} intent
 * @param {object} ctx - {cfg, session, contextRes, intent, kbStats}
 * @returns {{paragraphs: string[], sources: Array, social: boolean}}
 */
export function generateResponse(conclusion, intent, { cfg, session, contextRes, kbStats }) {
  const pron = PRONOUNS[cfg.formality ?? 'friendly'];
  const maxSent = Math.max(1, cfg.maxSentences ?? 4);
  const naturalRate = (cfg.naturalness ?? 60) / 100;
  const paragraphs = [];
  const sources = [];

  const collectSources = (facts) => {
    for (const f of facts || []) {
      const e = f.entry;
      if (!e || e.id === '__query__') continue;
      const label = e.type === 'qa' ? shortLabel(e.question, 48)
        : e.type === 'rule' ? 'Quy tắc: ' + shortLabel(e.match?.value || e.content, 40)
        : shortLabel(e.subject || e.question || e.text, 48);
      if (!sources.some((s) => s.id === e.id)) {
        sources.push({ id: e.id, label, type: e.type, topic: e.topic });
      }
    }
  };

  // ---------- câu hỏi "về chính mình" ----------
  if (intent.key === 'about_self') {
    return { paragraphs: [SELF_DESC], sources: [], social: true };
  }
  if (intent.key === 'about_knowledge') {
    const st = kbStats || { total: 0, byType: {}, topics: [] };
    const topicStr = (st.topics || []).slice(0, 6).map((t) => t.topic).join(', ') || 'chưa có chủ đề nào';
    const p = `Hiện trong kho kiến thức của mình có ${st.total} bản ghi` +
      (st.byType.fact ? `, ${st.byType.fact} dữ kiện` : '') +
      (st.byType.qa ? `, ${st.byType.qa} cặp hỏi-đáp đã học` : '') +
      (st.byType.doc ? `, ${st.byType.doc} đoạn tài liệu` : '') +
      (st.byType.rule ? `, ${st.byType.rule} quy tắc ứng xử` : '') +
      `. Các chủ đề chính: ${topicStr}. Bạn có thể xem và dạy thêm ở mục "Huấn luyện" và "Kho kiến thức".`;
    return { paragraphs: [p], sources: [], social: true };
  }

  // ---------- xã giao ----------
  if (SOCIAL[intent.key]) {
    const frame = pickFrame(SOCIAL[intent.key], cfg, session);
    return { paragraphs: [fill(frame, { USER: pron.user })], sources: [], social: true };
  }
  if (intent.key === 'thanks') {
    const bank = [
      'Rất vui vì giúp được ' + pron.user + '.',
      'Không có gì ' + pron.user + ' nhé!',
      'Mình rất sẵn lòng. Nếu muốn mình biết thêm điều gì, dạy mình ở mục "Huấn luyện" nhé.',
    ];
    return { paragraphs: [pickFrame(bank, cfg, session)], sources: [], social: true };
  }
  if (intent.key === 'teaching') {
    // pipeline đã lưu; ở đây chỉ khẳng định
    return { paragraphs: [], sources: [], social: true };
  }

  // ---------- theo loại kết luận ----------
  const kind = conclusion.kind;
  const facts = conclusion.facts || [];

  if (kind === 'qa') {
    const e = facts[0].entry;
    collectSources(facts);
    paragraphs.push(e.answer.trim());
    return { paragraphs, sources, social: false };
  }

  if (kind === 'direct') {
    const h = facts[0];
    const e = h.entry;
    collectSources(facts);
    const S = e.subject, O = e.object;
    let sentence;
    if (e.predicate === 'là thủ đô của') {
      // khung riêng cho quan hệ thủ đô: giữ đúng nghĩa (Hà Nội là thủ đô của Việt Nam)
      sentence = fill(pickFrame(['{S} là thủ đô của {O}.', 'Theo dữ liệu hiện có, {S} là thủ đô của {O}.', '{S} chính là thủ đô của {O}.'], cfg, session), { S, O });
    } else {
      const isDefine = e.predicate === 'là';
      const P = displayProperty(e.predicate);
      sentence = fill(pickFrame(isDefine ? FRAMES_DEFINE : FRAMES_PROPERTY, cfg, session), isDefine ? { S, O } : { S, P, O });
    }
    paragraphs.push(sentence);
    addExtras(paragraphs, facts, cfg, session, naturalRate);
    return { paragraphs, sources, social: false };
  }

  if (kind === 'combine') {
    collectSources(facts);
    const items = facts.slice(0, maxSent);
    const introDone = new Set();
    let usedConnector = 0;
    items.forEach((h, i) => {
      const e = h.entry;
      const isDefine = e.predicate === 'là';
      const P = displayProperty(e.predicate);
      const key = e.subject + '|' + e.predicate;
      if (introDone.has(key)) return;
      introDone.add(key);
      let sentence;
      if (i === 0) {
        sentence = fill(pickFrame(isDefine ? FRAMES_DEFINE : FRAMES_PROPERTY, cfg, session), { S: e.subject, P, O: e.object });
      } else {
        const conn = CONNECTORS[(usedConnector++ % CONNECTORS.length)];
        const useConn = Math.random() < naturalRate;
        const base = fill(isDefine ? FRAMES_DEFINE[0] : FRAMES_PROPERTY[0], { S: e.subject, P, O: e.object });
        sentence = useConn ? conn + ' ' + lowerFirst(base) : base;
      }
      paragraphs.push(sentence);
    });
    return { paragraphs, sources, social: false };
  }

  if (kind === 'transitive') {
    collectSources(facts);
    const last = facts[facts.length - 1].entry;
    const chainStr = facts.map((h) => `${h.entry.subject} ${h.entry.predicate} ${h.entry.object}.`).join(' ');
    const rel = last.predicate === 'là thủ đô của' ? 'là thủ đô của' : (last.predicate === 'quay quanh' ? 'quay quanh' : 'thuộc');
    const vars = { S: conclusion.subject, O: last.object, CHAIN: chainStr + ' ', REL: rel };
    paragraphs.push(fill(pickFrame(FRAMES_TRANSITIVE, cfg, session), vars));
    return { paragraphs, sources, social: false };
  }

  if (kind === 'list') {
    collectSources(facts);
    const e = facts[0].entry;
    const P = displayProperty(e.predicate);
    paragraphs.push(fill(pickFrame(FRAMES_PROPERTY, cfg, session), { S: e.subject, P, O: e.object }));
    for (const h of facts.slice(1, maxSent)) {
      paragraphs.push(fill(FRAMES_PROPERTY[0], { S: h.entry.subject, P: displayProperty(h.entry.predicate), O: h.entry.object }));
    }
    return { paragraphs, sources, social: false };
  }

  if (kind === 'compare') {
    collectSources(facts);
    const A = facts[0].entry, B = facts[1].entry;
    const P = displayProperty(A.predicate);
    const na = extractFirstNum(A.object), nb = extractFirstNum(B.object);
    let body;
    if (na !== null && nb !== null) {
      const cmp = na > nb ? 'lớn hơn' : na < nb ? 'nhỏ hơn' : 'bằng';
      body = `${A.subject} có ${P} là ${A.object}, còn ${B.subject} là ${B.object} — ${P} của ${A.subject} ${cmp} ${B.subject}.`;
    } else {
      body = `${A.subject}: ${P} — ${A.object}. ${B.subject}: ${P} — ${B.object}.`;
    }
    paragraphs.push(body);
    return { paragraphs, sources, social: false };
  }

  if (kind === 'summarize') {
    collectSources(facts);
    const src = facts[0]?.entry;
    let summary = src ? summarizeText(src.object || src.text || '', queryKey(intent), maxSent) : '';
    if (!summary && facts.length) {
      // nguồn là dữ kiện ngắn -> ghép thành các câu "điểm chính" (không bịa nội dung)
      summary = facts.slice(0, maxSent)
        .map((h) => {
          const e = h.entry;
          if (e.type === 'fact') return `${e.subject} ${e.predicate} ${e.object}`;
          return e.object || e.answer || '';
        })
        .filter(Boolean)
        .map((s) => (s.endsWith('.') ? s : s + '.'))
        .join(' ');
    }
    if (src && summary) {
      paragraphs.push(fill(pickFrame(['Tóm tắt ngắn gọn từ "{TITLE}": {SUM}', '{TITLE} — điểm chính: {SUM}', 'Theo tài liệu "{TITLE}" trong kho kiến thức: {SUM}'], cfg, session), { TITLE: shortLabel(src.subject || src.question || src.topic || 'tài liệu', 40), SUM: summary }));
    } else {
      paragraphs.push('Mình chưa tìm thấy tài liệu dài nào để tóm tắt về chủ đề này. Bạn có thể thêm tài liệu ở mục "Huấn luyện" nhé.');
    }
    return { paragraphs, sources, social: false };
  }

  if (kind === 'conflict') {
    collectSources(facts);
    const A = facts[0]?.entry, B = facts[1]?.entry;
    if (A && B) {
      const vars = {
        SUBJECT: A.subject, PROPERTY: displayProperty(A.predicate),
        A: `${A.subject} ${A.predicate} ${A.object}`,
        B: `${B.subject} ${B.predicate} ${B.object}`,
      };
      paragraphs.push(fill(pickFrame(FRAMES_CONFLICT, cfg, session), vars));
    } else {
      paragraphs.push('Có dữ kiện mâu thuẫn trong kho tri thức về chủ đề này. Bạn nên kiểm tra lại ở mục "Kho kiến thức".');
    }
    return { paragraphs, sources, social: false };
  }

  if (kind === 'unknown') {
    const focus = conclusion.subject
      ? `"${conclusion.subject}"` + (conclusion.property && conclusion.property !== 'là' && conclusion.property !== 'có' ? ` (phần ${displayProperty(conclusion.property)})` : '')
      : 'nội dung bạn vừa hỏi';
    const behavior = cfg.uncertaintyBehavior ?? 'explain';
    if (behavior === 'ask') {
      paragraphs.push(fill(pickFrame(FRAMES_UNKNOWN_ASK, cfg, session), { FOCUS: focus }));
    } else if (behavior === 'best-effort' && conclusion.nearMiss?.length) {
      const near = conclusion.nearMiss[0];
      const nearText = near.type === 'qa' ? near.answer : near.type === 'fact' ? `${near.subject} ${near.predicate} ${near.object}` : shortLabel(near.text, 120);
      paragraphs.push(fill(pickFrame(FRAMES_UNKNOWN_BEST, cfg, session), { FOCUS: focus, NEAR: shortLabel(nearText, 140) }));
      collectSources([{ entry: near }]);
    } else {
      paragraphs.push(fill(pickFrame(FRAMES_UNKNOWN_EXPLAIN, cfg, session), { FOCUS: focus }));
    }
    return { paragraphs, sources, social: false };
  }

  // dự phòng an toàn
  paragraphs.push('Mình chưa xử lý được câu hỏi này theo cách có căn cứ. Bạn thử diễn đạt khác hoặc dạy mình kiến thức liên quan nhé.');
  return { paragraphs, sources, social: false };
}

// ---------- phụ trợ ----------
function addExtras(paragraphs, facts, cfg, session, naturalRate) {
  const depth = cfg.explanationDepth ?? 1;
  const e0 = facts[0].entry;
  if (depth >= 1 && e0.topic && e0.topic !== 'Chung') {
    paragraphs.push(`(Dữ kiện này thuộc chủ đề "${e0.topic}" trong kho kiến thức.)`);
  }
  if (depth >= 2) {
    // tìm ví dụ nếu có (chỉ khi kho thật sự có)
    const ex = facts.map((f) => f.entry).find((e) => e.type === 'example' || /ví dụ/.test(e.predicate || ''));
    if (ex && Math.random() < (cfg.exampleFrequency ?? 40) / 100) {
      paragraphs.push(`Ví dụ: ${ex.object}.`);
    }
  }
}

function lowerFirst(s) {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

function extractFirstNum(text) {
  const m = String(text || '').replace(/\./g, '').match(/-?\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const v = parseFloat(m[0].replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

/** Từ khóa chính của yêu cầu tóm tắt */
function queryKey(intent) {
  return (intent.propertyHints || []).join(' ');
}

/** Tóm tắt trích xuất: chấm điểm câu theo mật độ từ khóa, giữ thứ tự gốc */
export function summarizeText(text, keywords, maxSentences = 3) {
  const sentences = String(text || '').split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 10);
  if (sentences.length <= maxSentences) return sentences.map((s) => s.trim()).join(' ');
  const kw = stripDiacritics(lowerClean(keywords || '')).split(' ').filter((w) => w.length > 2);
  const scored = sentences.map((s, i) => {
    const sN = stripDiacritics(lowerClean(s));
    let score = kw.filter((k) => sN.includes(k)).length;
    // câu đầu tiên thường là câu chủ đề
    if (i === 0) score += 1;
    return { s: s.trim(), score, i };
  });
  return scored.sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, maxSentences)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s)
    .join(' ');
}
