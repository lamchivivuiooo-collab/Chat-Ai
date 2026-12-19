// ============================================================
// KNOWLEDGE ENGINE - TÌM KIẾM (SEARCHER)
// Chấm điểm = cosine TF-IDF (lõi) + các hệ số tăng cường có thật:
//   + khớp CHỦ THỂ nguyên cụm (bắt câu hỏi về chủ thể đúng)
//   + khớp QUAN HỆ/THUỘC TÍNH (dân số, diện tích, thủ đô...)
//   + ngữ cảnh hội thoại (contextRelevance)
//   x độ tin cậy bản ghi (confidence)  x ưu tiên nguồn (sourcePriority)
// Tham số thật điều khiển: retrieveCount, relevanceThreshold, searchLimit,
// keywordImportance, fuzzyThreshold, contextRelevance, weighting, sourcePriority.
// ============================================================

import { stripDiacritics, lowerClean, similarityRatio, jaccard, containment, levenshtein } from '../util/text-utils.js';
import { tokenize } from '../nlp/tokenizer.js';

/** Hệ số ưu tiên nguồn theo cấu hình */
function sourceFactor(source, priority) {
  if (priority === 'equal') return 1;
  if (priority === 'user-first') {
    return source === 'correction' ? 1.05 : source === 'user' ? 1.0 : source === 'seed' ? 0.92 : 0.85;
  }
  // seed-first
  return source === 'seed' ? 1.0 : source === 'correction' ? 0.95 : source === 'user' ? 0.92 : 0.85;
}

/**
 * Chấm điểm một bản ghi với truy vấn.
 * @returns score >= 0
 */
function scoreEntry(entry, q, ctx) {
  const { indexer, cfg } = ctx;
  const docTf = indexer.docTokens.get(entry.id);
  if (!docTf) return 0;

  // ---- 1) Cosine TF-IDF giữa token truy vấn và token tài liệu ----
  let dot = 0, qNorm = 0;
  for (const t of q.tokens) {
    const qw = indexer.tokenQueryWeight(t.t, cfg.keywordImportance ?? 1.2);
    if (qw <= 0) continue;
    qNorm += qw * qw;
    const tf = docTf.get(t.t) || 0;
    if (tf > 0) {
      const idf = indexer.getIdf(t.t);
      const dW = (1 + Math.log(tf)) * idf;
      dot += qw * dW;
    }
  }
  let dNorm = 0;
  for (const [t, tf] of docTf) {
    const w = (1 + Math.log(tf)) * indexer.getIdf(t);
    dNorm += w * w;
  }
  const cosine = dot / (Math.sqrt(qNorm) * Math.sqrt(dNorm) || 1);

  // ---- 2) Khớp mờ từng token khi không khớp chính xác (lỗi chính tả sót) ----
  let fuzzyBonus = 0;
  if (cfg.fuzzyThreshold && cfg.fuzzyThreshold > 0) {
    for (const t of q.tokens) {
      if (t.kind !== 'content' || docTf.has(t.t)) continue;
      if (t.t.length < 4) continue;
      for (const dt of docTf.keys()) {
        if (Math.abs(dt.length - t.t.length) > 2) continue;
        const sim = similarityRatio(t.t, dt);
        if (sim >= cfg.fuzzyThreshold) { fuzzyBonus += 0.5 * sim * 0.05; break; }
      }
    }
    fuzzyBonus = Math.min(fuzzyBonus, 0.15);
  }

  // ---- 3) Khớp chủ thể nguyên cụm ----
  let subjectBonus = 0;
  if (entry.subject) {
    // bỏ ngoặc trong chủ thể ("Việt Nam (tổng quan)") để khớp công bằng
    const subjNorm = stripDiacritics(lowerClean(entry.subject.replace(/[()（）\[\]]/g, ' ')));
    if (q.stripped.includes(subjNorm)) subjectBonus = 0.55;
    else {
      // tách chủ thể bằng tokenizer thật (đồng bộ với phía tài liệu)
      const subjToks = tokenize(subjNorm);
      if (subjToks.length) {
        const hit = subjToks.filter((s) => docTf.has(s)).length / subjToks.length;
        if (hit >= 0.75) subjectBonus = 0.3;
      }
    }
  }

  // ---- 4) Khớp quan hệ/thuộc tính ----
  let predicateBonus = 0;
  if (entry.predicate && q.propertyHints?.length) {
    const predNorm = stripDiacritics(lowerClean(entry.predicate));
    for (const hint of q.propertyHints) {
      const hNorm = stripDiacritics(lowerClean(hint));
      if (predNorm === hNorm || predNorm.includes(hNorm) || hNorm.includes(predNorm)) { predicateBonus = 0.3; break; }
    }
  }

  // ---- 5) Ngữ cảnh hội thoại ----
  let contextBoost = 0;
  if (ctx.contextTokens && ctx.contextTokens.size && cfg.contextRelevance > 0) {
    const docSet = new Set(docTf.keys());
    const sim = jaccard(ctx.contextTokens, docSet);
    contextBoost = sim * cfg.contextRelevance * 0.9;
  }

  // ---- 6) Phủ từ khóa cho tài liệu dài (cosine bị pha loãng bởi độ dài) ----
  let docBonus = 0;
  if (entry.type === 'doc') {
    const qContent = q.tokens.filter((t) => t.kind === 'content');
    if (qContent.length) {
      const cov = qContent.filter((t) => docTf.has(t.t)).length / qContent.length;
      docBonus = 0.35 * cov;
    }
  }

  // ---- Tổng hợp ----
  const base = cosine + fuzzyBonus + subjectBonus + predicateBonus + docBonus;
  const confFactor = 0.75 + 0.25 * (entry.confidence ?? 0.8);
  const srcFactor = sourceFactor(entry.source, cfg.sourcePriority ?? 'user-first');
  return base * confFactor * srcFactor + contextBoost;
}

/**
 * Tìm kiếm tri thức.
 * @param {{stripped, tokens: Array<{t,kind}>, propertyHints: string[]}} q
 * @param {Indexer} indexer
 * @param {KnowledgeStore} store
 * @param {object} cfg - nhóm knowledge + nlp
 * @param {Set|null} contextTokens
 * @returns {{hits: Array<{entry, score, matched}>, tookMs}}
 */
export function search(q, indexer, store, cfg, contextTokens = null) {
  const t0 = Date.now();
  const tokens = q.tokens.filter((t) => t.kind !== 'stop');
  if (!tokens.length) return { hits: [], tookMs: 0 };

  const candIds = indexer.candidates(tokens.map((t) => t.t), cfg.searchLimit ?? 120);
  const ctx = { indexer, cfg, contextTokens };

  const scored = [];
  for (const id of candIds) {
    const entry = store.get(id);
    if (!entry) continue;
    const s = scoreEntry(entry, q, ctx);
    if (s >= (cfg.relevanceThreshold ?? 0.12)) scored.push({ entry, score: s, matched: true });
  }
  scored.sort((a, b) => b.score - a.score);

  // usage tracking (dùng cho thống kê + knowledge weighting)
  const top = scored.slice(0, cfg.retrieveCount ?? 6);
  for (const h of top) {
    h.entry.usageCount = (h.entry.usageCount || 0) + 1;
    h.entry.lastUsedAt = Date.now();
  }

  return { hits: top, tookMs: Date.now() - t0 };
}
