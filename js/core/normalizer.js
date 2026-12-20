/**
 * normalizer.js — Chuẩn hóa văn bản tiếng Việt (bước 1 của quy trình "suy nghĩ").
 *
 * Gồm 2 phần:
 *  1. Normalizer: NFC + chữ thường + thay teencode (ko → không ...) theo bảng data/vi/teencode.json
 *  2. ToneRestorer: khôi phục dấu thanh cho câu gõ không dấu ("xin chao ban" → "xin chào bạn")
 *     bằng Viterbi trên mô hình bigram âm tiết học từ kho hội thoại — KHÔNG dùng bảng tra cứng.
 */

const PUNCT_RE = /^[.!?…,;:]+$/;

export function isPunctToken(t) {
  return PUNCT_RE.test(t);
}

/** Chuẩn hóa Unicode NFC + gọn khoảng trắng. */
export function normalizeText(text) {
  return String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Bỏ dấu thanh của một âm tiết: "chào" → "chao", "đ" → "d". */
export function deTone(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export class Normalizer {
  /** @param {object} teencodeMap  bảng teencode { "ko": "không", ... } */
  constructor(teencodeMap) {
    this.teencode = teencodeMap || {};
  }

  /**
   * Chuẩn hóa + thay teencode theo từng âm tiết.
   * @returns {{ text: string, notes: Array<{from:string,to:string}> }}
   */
  normalize(raw) {
    let text = normalizeText(String(raw ?? '')).toLowerCase();
    const notes = [];
    if (!text) return { text: '', notes };
    const parts = text.split(/\s+/).map((w) => {
      const rep = this.teencode[w];
      if (rep && rep !== w) {
        notes.push({ from: w, to: rep });
        return rep;
      }
      return w;
    });
    text = parts.join(' ').replace(/\s+/g, ' ').trim();
    return { text, notes };
  }
}

export class ToneRestorer {
  /**
   * @param {object} syllFreq  { "chào": 123, ... } tần suất âm tiết học từ kho dữ liệu
   */
  constructor(syllFreq) {
    this.freq = syllFreq || {};
    this.byBase = new Map();
    for (const s of Object.keys(this.freq)) {
      const b = deTone(s);
      if (!this.byBase.has(b)) this.byBase.set(b, []);
      this.byBase.get(b).push(s);
    }
  }

  /** Ứng viên khôi phục dấu cho một âm tiết (giữ nguyên nếu đã có dấu và có trong từ vựng). */
  candidates(syll) {
    const b = deTone(syll);
    let list = this.byBase.get(b);
    if (!list || list.length === 0) return [syll];
    list = list.slice();
    // Ưu tiên giữ nguyên dạng gốc nếu nó nằm trong từ vựng
    list.sort((a, b2) => (a === syll ? -1 : b2 === syll ? 1 : 0));
    return list;
  }

  /**
   * Khôi phục dấu thanh bằng Viterbi trên mô hình bigram.
   * @param {string[]} sylls  mảng âm tiết (đã tách)
   * @param {(prev:string,next:string)=>number} prob2  hàm xác suất bigram từ mô hình
   * @returns {{ sylls: string[], changed: Array<{from:string,to:string}> }}
   */
  restore(sylls, prob2) {
    const n = sylls.length;
    const changed = [];
    if (n === 0) return { sylls, changed };
    const cand = sylls.map((s) => this.candidates(s));
    const dp = [];
    const back = [];
    for (let i = 0; i < n; i++) {
      dp.push(new Array(cand[i].length).fill(-Infinity));
      back.push(new Array(cand[i].length).fill(0));
    }
    // Điểm khởi đầu: ưu tiên âm tiết có tần suất cao trong dữ liệu
    for (let j = 0; j < cand[0].length; j++) {
      dp[0][j] = 0.15 * Math.log(1 + (this.freq[cand[0][j]] || 0));
    }
    for (let i = 1; i < n; i++) {
      for (let j = 0; j < cand[i].length; j++) {
        let best = -Infinity;
        let bj = 0;
        for (let p = 0; p < cand[i - 1].length; p++) {
          const pr = prob2 ? prob2(cand[i - 1][p], cand[i][j]) : 0.25;
          const sc =
            dp[i - 1][p] +
            Math.log(Math.max(pr, 1e-9)) +
            0.15 * Math.log(1 + (this.freq[cand[i][j]] || 0));
          if (sc > best) { best = sc; bj = p; }
        }
        dp[i][j] = best;
        back[i][j] = bj;
      }
    }
    // Truy vết đường đi tốt nhất
    let best = 0;
    for (let j = 1; j < cand[n - 1].length; j++) {
      if (dp[n - 1][j] > dp[n - 1][best]) best = j;
    }
    const out = new Array(n);
    let j = best;
    for (let i = n - 1; i >= 0; i--) {
      out[i] = cand[i][j];
      j = back[i][j];
    }
    for (let i = 0; i < n; i++) {
      if (out[i] !== sylls[i]) changed.push({ from: sylls[i], to: out[i] });
    }
    return { sylls: out, changed };
  }
}
