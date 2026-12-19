// ============================================================
// CONTEXT ENGINE - HIỂU NGỮ CẢNH HỘI THOẠI
// Một phiên duy nhất, chỉ sống trong RAM (tải lại trang là mất - đúng spec).
// Khả năng:
//  - Theo dõi chủ thể đang bàn (lastFocus)
//  - Kế thừa chủ ngữ cho câu ngắn ("Dân số bao nhiêu?" sau khi hỏi thủ đô)
//  - Giải chiếu tham chiếu: "nó", "nơi đó", "thành phố đó", "còn về..."
//  - Chấm điểm liên quan ngữ cảnh (Jaccard) để quyết định có kế thừa không
// ============================================================

import { stripDiacritics, lowerClean, jaccard, containment } from '../util/text-utils.js';
import { tokenize } from '../nlp/tokenizer.js';

// Cụm tham chiếu -> gọi về chủ thể đang bàn
const REFERENCE_PATTERNS = [
  { re: /^(nó|no|nay no|nó là|no la)\b/, strength: 0.9 },
  { re: /(nơi đó|noi do|nơi đó là)/, strength: 0.9 },
  { re: /(thành phố đó|thanh pho do|quốc gia đó|quoc gia do|đó là|do la)/, strength: 0.85 },
  { re: /^(còn về|con ve|còn|con|còn cái|vậy còn|van con|thi sao|thi the nao|còn số|còn dân số)/, strength: 0.8 },
  { re: /(anh ấy|anh ay|cô ấy|co ay|ông ấy|ong ay|bà ấy|ba ay|họ|ho\b)/, strength: 0.7 },
  { re: /(cái đó|cai do|điều đó|dieu do|sự việc đó)/, strength: 0.7 },
];

export class ContextEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.turn = 0;
    this.lastFocus = null;      // { subject, entryId, tokens(Set), topic }
    this.lastQueryTokens = new Set();
    this.lastAnswerTokens = new Set();
    this.history = [];          // [{role:'user'|'ai', text, intent, subject}]
    this.pendingClarify = null; // {question} khi AI hỏi lại
  }

  get isEmpty() { return this.history.length === 0; }

  /** Ghi lại lượt hội thoại */
  pushTurn(userText, userIntent, userSubject, aiText, aiFacts) {
    this.turn++;
    this.history.push({ role: 'user', text: userText, intent: userIntent, subject: userSubject });
    if (this.history.length > 40) this.history.shift(); // chặn phình to
    if (aiText) {
      this.history.push({ role: 'ai', text: aiText });
      if (this.history.length > 40) this.history.shift();
    }
    // cập nhật focus: ưu tiên chủ thể xuất hiện TRONG câu trả lời (đúng ví dụ
    // trong đặc tả: hỏi thủ đô Việt Nam -> "Dân số bao nhiêu?" = dân số Hà Nội)
    if (aiFacts && aiFacts.length) {
      const best = aiFacts[0];
      const focusTokens = tokenize(stripDiacritics(lowerClean((best.subject || '') + ' ' + (best.object || ''))));
      this.lastFocus = {
        subject: best.subject || userSubject || this.lastFocus?.subject || null,
        entryId: best.entryId || null,
        topic: best.topic || null,
        tokens: new Set(focusTokens.filter((t) => t.length > 1)),
      };
    } else if (userSubject) {
      const t = tokenize(stripDiacritics(lowerClean(userSubject)));
      this.lastFocus = {
        subject: userSubject,
        entryId: null,
        topic: null,
        tokens: new Set(t.filter((x) => x.length > 1)),
      };
    }
  }

  /**
   * Phân giải câu hỏi hiện tại với ngữ cảnh.
   * @param {string} stripped - câu đã chuẩn hóa bỏ dấu
   * @param {{mainSubject: string|null}} entities
   * @param {object} cfg - nlp.contextSimilarityThreshold
   * @returns {{inherited: boolean, subject: string|null, note: string|null, contextTokens: Set, referenceUsed: boolean}}
   */
  resolve(stripped, entities, cfg) {
    const tokens = tokenize(stripped);
    const tokenSet = new Set(tokens.filter((t) => t.length > 1));
    const threshold = cfg?.contextSimilarityThreshold ?? 0.25;

    const ctxTokens = new Set([...this.lastQueryTokens, ...this.lastAnswerTokens]);
    const overlap = jaccard(tokenSet, ctxTokens);

    let referenceUsed = false;
    for (const { re } of REFERENCE_PATTERNS) {
      if (re.test(stripped)) { referenceUsed = true; break; }
    }

    // Câu có chủ thể riêng (khớp KB hoặc tên riêng) và đủ dài -> không kế thừa
    const hasOwnSubject = !!entities.mainSubject;
    const isShort = tokens.length <= 6;

    let inherited = false, subject = entities.mainSubject, note = null;

    if (!hasOwnSubject && isShort && this.lastFocus && (referenceUsed || overlap < threshold + 0.35 || !/\b(chào|cam on|tạm biệt)\b/.test(stripped))) {
      inherited = true;
      subject = this.lastFocus.subject;
      note = referenceUsed
        ? `Câu này dùng từ thay thế nên mình hiểu bạn đang hỏi về "${subject}" đang được bàn.`
        : `Câu ngắn không nêu chủ thể nên mình hiểu bạn đang hỏi tiếp về "${subject}".`;
    }

    return { inherited, subject, note, contextTokens: ctxTokens, referenceUsed, overlap };
  }

  /** Lưu token của lượt vừa xong (để chấm liên quan ngữ cảnh lượt sau) */
  rememberRound(queryStripped, answerText) {
    const q = tokenize(queryStripped).filter((t) => t.length > 1);
    this.lastQueryTokens = new Set(q);
    const a = tokenize(stripDiacritics(lowerClean(answerText || ''))).filter((t) => t.length > 1);
    this.lastAnswerTokens = new Set(a.slice(0, 60));
  }

  /** Giới thiệu lại chủ thể khi kế thừa (để câu trả lời tự nhiên) */
  focusSubjectDisplay() {
    return this.lastFocus?.subject || null;
  }
}
