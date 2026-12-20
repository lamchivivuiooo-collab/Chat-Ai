/**
 * tokenizer.js — Tách từ tiếng Việt bằng thuật toán Viterbi (bước 2 của quy trình).
 *
 * Tiếng Việt viết cách nhau theo âm tiết ("học sinh" = 2 âm tiết = 1 từ). Bộ tách
 * tìm cách ghép âm tiết tối ưu dựa trên từ điển: ưu tiên từ ghép có trong từ điển
 * và có tần suất cao, âm tiết lạ được chấp nhận với chi phí cao (tên riêng, từ mới).
 */

import { isPunctToken } from './normalizer.js';

const MAX_WORD_SYLLS = 5; // từ ghép dài nhất trong từ điển

export class Tokenizer {
  /**
   * @param {Map<string, object>} wordMap  từ → thông tin ({pos, gloss, emo})
   * @param {object} vfreq  tần suất từ học từ kho hội thoại { "xin chào": 12, ... }
   */
  constructor(wordMap, vfreq) {
    this.words = wordMap instanceof Map ? wordMap : new Map(Object.entries(wordMap || {}));
    this.freq = vfreq || {};
  }

  has(word) {
    return this.words.has(word);
  }

  info(word) {
    return this.words.get(word) || null;
  }

  /** Tách câu thành token: từ ghép (có thể nhiều âm tiết) hoặc dấu câu riêng. */
  tokenize(text) {
    const spaced = String(text ?? '')
      .replace(/([.!?…,;:])/g, ' $1 ')
      .replace(/\s+/g, ' ')
      .trim();
    const parts = spaced ? spaced.split(/\s+/).filter(Boolean) : [];
    const tokens = [];
    let run = []; // chuỗi âm tiết đang chờ ghép thành từ
    const flush = () => {
      if (run.length) {
        tokens.push(...this.segment(run));
        run = [];
      }
    };
    for (const p of parts) {
      if (isPunctToken(p)) { flush(); tokens.push(p); continue; }
      run.push(p);
    }
    flush();
    return tokens;
  }

  /** Viterbi: tìm cách phân đoạn âm tiết tối ưu (chi phí nhỏ nhất). */
  segment(sylls) {
    const n = sylls.length;
    if (n === 0) return [];
    const INF = 1e9;
    const dp = new Array(n + 1).fill(INF);
    const back = new Array(n + 1).fill(null);
    dp[0] = 0;
    for (let i = 0; i < n; i++) {
      if (dp[i] >= INF) continue;
      const maxLen = Math.min(MAX_WORD_SYLLS, n - i);
      for (let len = 1; len <= maxLen; len++) {
        const w = sylls.slice(i, i + len).join(' ');
        const known = this.has(w);
        let cost;
        if (known) {
          // Từ điển là "tiêu chuẩn vàng": thưởng theo độ dài (lũy thừa 1.5) để
          // khớp dài nhất luôn thắng cách tách thành nhiều từ nhỏ biết riêng lẻ
          cost = -4.0 * Math.pow(len, 1.5) - 0.2 * Math.log(1 + (this.freq[w] || 0));
        } else if (len === 1) {
          // Âm tiết lạ (tên riêng, từ mới): chấp nhận với chi phí cao
          cost = 2.5;
        } else {
          // Cụm âm tiết lạ: không ưu tiên — tách thành các âm tiết đơn là hợp hơn
          cost = 4.0 * len;
        }
        const c = dp[i] + cost;
        if (c < dp[i + len]) {
          dp[i + len] = c;
          back[i + len] = { i, w };
        }
      }
    }
    const out = [];
    let at = n;
    while (at > 0 && back[at]) {
      out.unshift(back[at].w);
      at = back[at].i;
    }
    return out;
  }

  /** Ghép chuỗi âm tiết (kết quả sinh từ n-gram) thành từ để hiển thị — ghép tham lam. */
  merge(sylls) {
    const out = [];
    let i = 0;
    while (i < sylls.length) {
      const s = sylls[i];
      if (isPunctToken(s) || s === '<s>' || s === '</s>') { out.push(s); i += 1; continue; }
      let matched = null;
      const maxLen = Math.min(MAX_WORD_SYLLS, sylls.length - i);
      for (let len = maxLen; len >= 2; len--) {
        const w = sylls.slice(i, i + len).join(' ');
        if (this.has(w)) { matched = w; break; }
      }
      if (matched) {
        out.push(matched);
        i += matched.split(' ').length;
      } else {
        out.push(s);
        i += 1;
      }
    }
    return out;
  }
}
