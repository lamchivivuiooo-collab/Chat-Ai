// ============================================================
// REASONING ENGINE - SUY LUẬN BẰNG CODE
// Mỗi bước suy luận đều là thao tác thật trên dữ kiện tri thức, có
// đầu vào/đầu ra rõ ràng và ghi lại được (không tạo bước suy luận giả).
// Các thao tác:
//   DECOMPOSE     : tách câu hỏi thành chủ thể + thuộc tính cần biết
//   RETRIEVE      : đánh giá bằng chứng tìm được
//   DIRECT        : tra cứu trực tiếp (S + P khớp câu hỏi)
//   COMBINE       : kết hợp nhiều dữ kiện cùng chủ thể
//   TRANSITIVE    : suy luận bắc cầu qua chuỗi quan hệ (A thuộc B, B thuộc C)
//   COMPARE       : so sánh hai chủ thể trên cùng thuộc tính
//   CONFLICT      : phát hiện dữ kiện mâu thuẫn
//   UNKNOWN       : thiếu bằng chứng -> thẳng thắn nhận không biết
// Mọi tham số reasoning.* đều tác động thật tới luồng này.
// ============================================================

import { stripDiacritics, lowerClean, deepNorm, extractNumbers } from '../util/text-utils.js';
import { tokenize } from '../nlp/tokenizer.js';

const CONTAINMENT_RELATIONS = new Set(['thuộc', 'nằm ở', 'nằm trong', 'là thủ đô của', 'quay quanh', 'thuộc khu vực']);
const ASK_CATEGORY = [
  { re: /chau luc nao|chau nao|chau gi/, tag: 'châu' },
  { re: /(quoc gia nao|nuoc nao|quoc gi|nuoc gi)/, tag: 'quốc gia' },
  { re: /(khu vuc nao|mien nao|khu vuc gi|mien gi)/, tag: 'khu vực' },
  { re: /(he mat troi|he nao)/, tag: 'Hệ' },
];

function predFamily(p) {
  return stripDiacritics(lowerClean(p || '')).replace(/\b(co|la|khoang|vao|dua tren|theo)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Mức khớp giữa thuộc tính cần hỏi và quan hệ của dữ kiện (0..1) */
function hintPredicateMatch(hint, predicate) {
  const hRaw = stripDiacritics(lowerClean(hint || ''));
  const pRaw = stripDiacritics(lowerClean(predicate || ''));
  if (!hRaw || !pRaw) return 0;
  if (hRaw === pRaw) return 1; // khớp nguyên văn (vd 'là' = 'là')
  const h = predFamily(hint), p = predFamily(predicate);
  if (!h || !p) return 0;
  if (h === p) return 1;
  if (p.includes(h) || h.includes(p)) return 0.85;
  const hs = new Set(h.split(' ')), ps = new Set(p.split(' '));
  let inter = 0; for (const x of hs) if (ps.has(x)) inter++;
  return inter / Math.max(hs.size, ps.size) >= 0.5 ? 0.6 : 0;
}

export function reason(input) {
  const { query, intent, entities, hits, contextRes, store, cfg, isCanceled } = input;
  const steps = [];
  const maxSteps = cfg.maxSteps ?? 8;
  const addStep = (s) => { if (steps.length < maxSteps) steps.push(s); else steps.push({ type: 'STEP_LIMIT', title: 'Dừng ghi bước', detail: `Đã đạt giới hạn số bước suy luận (${maxSteps}).`, entryIds: [] }); };

  const t0 = Date.now();
  const budget = cfg.maxProcessingTime ?? 3000;
  const outOfTime = () => Date.now() - t0 > budget * 0.7;
  const canceled = () => isCanceled && isCanceled();

  // ---------- Bước 1: Phân rã câu hỏi ----------
  let subject = contextRes.subject || entities.mainSubject || null;
  const propertyHints = intent.propertyHints || [];
  addStep({
    type: 'DECOMPOSE',
    title: 'Phân tích câu hỏi',
    detail: contextRes.inherited && subject
      ? `Kế thừa chủ thể từ ngữ cảnh: "${subject}". Thuộc tính đang hỏi: ${propertyHints.slice(0, 3).join(', ')}.`
      : `Chủ thể: ${subject ? `"${subject}"` : 'chưa xác định'}. Thuộc tính đang hỏi: ${propertyHints.slice(0, 3).join(', ')}.`,
    entryIds: [],
  });
  if (contextRes.note) addStep({ type: 'CONTEXT', title: 'Hiểu ngữ cảnh', detail: contextRes.note, entryIds: [] });
  if (canceled()) return { steps, conclusion: { kind: 'unknown', facts: [], confidence: 0, subject, property: propertyHints[0] || null }, quality: 0 };

  // ---------- Bước 2: Đánh giá bằng chứng ----------
  const facts = hits.filter((h) => h.entry.type === 'fact' || h.entry.type === 'example');
  const qaHits = hits.filter((h) => h.entry.type === 'qa');
  const docHits = hits.filter((h) => h.entry.type === 'doc');
  addStep({
    type: 'RETRIEVE',
    title: 'Tìm kiếm trong kho tri thức',
    detail: `Tìm được ${hits.length} bản ghi liên quan (ngưỡng tin cậy tìm kiếm: ${cfg.evidenceThreshold ?? 0.18}): ${facts.length} dữ kiện, ${qaHits.length} cặp hỏi-đáp, ${docHits.length} tài liệu.`,
    entryIds: hits.slice(0, 5).map((h) => h.entry.id),
  });

  // ---------- Ưu tiên cặp hỏi-đáp đã học (nếu khớp khá tốt) ----------
  const bestQa = qaHits[0];
  if (bestQa && bestQa.score >= 0.55) {
    const conf = Math.min(0.92, 0.6 + bestQa.score * 0.35) * (bestQa.entry.confidence || 0.8);
    addStep({
      type: 'QA_MATCH', title: 'Khớp câu hỏi đã học',
      detail: `Câu hỏi của bạn trùng với một mẫu hỏi-đáp đã được huấn luyện.`,
      entryIds: [bestQa.entry.id],
    });
    addConclusionStep(addStep, conf, [bestQa.entry]);
    return {
      steps,
      conclusion: { kind: 'qa', facts: [{ entry: bestQa.entry }], confidence: conf, subject, property: null },
      quality: qualityScore(0.9, bestQa.score, conf, 0, steps.length),
    };
  }

  // ---------- COMPARE: so sánh hai chủ thể (ưu tiên sớm vì yêu cầu rõ ràng) ----------
  if ((intent.key === 'command_compare') && entities.subjects && entities.subjects.length >= 1 && cfg.inferenceStrength !== 'off') {
    const pair = pickComparePair(entities.subjects, query.stripped, store);
    if (pair) {
      const conf = clampConf(0.55 + 0.2 * Math.min(1, (pair.a.score + pair.b.score) / 2), 0.8, cfg);
      addStep({
        type: 'COMPARE', title: 'So sánh hai chủ thể',
        detail: `So sánh "${pair.a.entry.subject}" và "${pair.b.entry.subject}" trên thuộc tính "${pair.a.entry.predicate}".`,
        entryIds: [pair.a.entry.id, pair.b.entry.id],
      });
      return finishAnswer('compare', [pair.a, pair.b], conf, subject, pair.a.entry.predicate, steps, addStep, cfg, store, { evidenceScore: (pair.a.score + pair.b.score) / 2, coverage: 0.7 });
    }
  }

  // ---------- Tóm tắt tài liệu (ưu tiên sớm: yêu cầu rõ ràng) ----------
  if (intent.key === 'command_summarize' && (docHits.length || facts.length)) {
    // ưu tiên tài liệu dài; không có thì nén từ dữ kiện điểm cao nhất
    const docs = docHits.length ? docHits : facts.slice(0, 2);
    const conf = clampConf(0.5 + 0.25 * Math.min(1, docs[0]?.score ?? 0.5), docs[0]?.entry.confidence ?? 0.8, cfg);
    addStep({
      type: 'SUMMARIZE_SOURCE', title: 'Chọn tài liệu để tóm tắt',
      detail: docs.length ? `Nén nội dung của ${docs.length} tài liệu liên quan, giữ câu quan trọng nhất.` : 'Tổng hợp từ các dữ kiện cùng chủ đề.',
      entryIds: docs.map((d) => d.entry.id).slice(0, 3),
    });
    return {
      steps,
      conclusion: { kind: 'summarize', facts: docs.map((d) => ({ entry: d.entry, score: d.score })), confidence: conf, subject, property: null },
      quality: qualityScore(0.7, docs[0]?.score ?? 0.5, conf, 0, steps.length),
    };
  }

  // ---------- Nhóm bằng chứng theo chủ thể ----------
  const bySubject = new Map();
  let subjectIsKnown = false;
  if (subject) {
    const subjN = deepNorm(subject);
    for (const h of facts) {
      if (deepNorm(h.entry.subject || '') === subjN) {
        if (!bySubject.has(h.entry.id)) bySubject.set(h.entry.id, h);
      }
    }
    subjectIsKnown = bySubject.size > 0;
  }
  let subjectFacts = [...bySubject.values()];

  // Chỉ khi KHÔNG xác định được chủ thể nào mới mượn dữ kiện điểm cao nhất
  // (tránh trả lời lệch chủ thể: hỏi "Thủ đô của Nga?" không được trả bằng Paris)
  // Kèm điều kiện: chủ thể của dữ kiện phải xuất hiện trong câu hỏi (từ khóa),
  // tránh trả "công thức nước" cho câu hỏi về hình tròn.
  if (!subject && facts.length) {
    const qTokSet = new Set(query.tokens.filter((t) => t.kind === 'content').map((t) => t.t));
    const rel = facts.find((h) => {
      const sToks = tokenize(deepNorm(h.entry.subject || ''));
      return sToks.some((t) => qTokSet.has(t));
    });
    if (rel) subjectFacts = [rel];
  }

  // Hỏi theo NHÓM (châu lục nào / quốc gia nào...): đáp án trực tiếp phải
  // đúng nhóm, nếu không thì phải suy luận chuỗi hoặc nhận thiếu dữ kiện.
  const askTag = ASK_CATEGORY.find((c) => c.re.test(query.stripped))?.tag || null;
  const tagN = askTag ? stripDiacritics(lowerClean(askTag)).split(' ')[0] : null;
  const objectMatchesTag = (obj) => !tagN || stripDiacritics(lowerClean(obj || '')).includes(tagN);

  // ---------- LIST: liệt kê (ưu tiên trước DIRECT vì yêu cầu rõ ràng) ----------
  if (intent.key === 'command_list' && (subjectFacts.length || facts.length)) {
    const pool = subjectFacts.length ? subjectFacts : facts;
    const listFacts = pool.filter((h) => (h.entry.object || '').includes(',') || /gồm|những|các|danh sách/.test(h.entry.predicate + ' ' + h.entry.object));
    if (listFacts.length) {
      const conf = clampConf(0.55 + 0.25 * Math.min(1, listFacts[0].score), listFacts[0].entry.confidence || 0.8, cfg);
      addStep({ type: 'LIST', title: 'Liệt kê từ dữ kiện', detail: `Tìm được ${listFacts.length} dữ kiện dạng danh sách.`, entryIds: listFacts.map((h) => h.entry.id) });
      return finishAnswer('list', listFacts, conf, subject, null, steps, addStep, cfg, store, { evidenceScore: listFacts[0].score, coverage: 0.8 });
    }
  }

  // ---------- DIRECT: khớp thuộc tính ----------
  if (subjectFacts.length) {
    let direct = null, directMatch = 0;
    for (const hint of propertyHints) {
      for (const h of subjectFacts) {
        if (askTag && !objectMatchesTag(h.entry.object)) continue; // nhóm hỏi khác nhóm đáp án
        const m = hintPredicateMatch(hint, h.entry.predicate);
        if (m > directMatch) { directMatch = m; direct = h; }
      }
      if (directMatch >= 0.85) break;
    }
    if (direct && directMatch >= 0.6) {
      const conf = clampConf(0.62 + 0.28 * Math.min(1, direct.score) + 0.05 * directMatch, direct.entry.confidence || 0.8, cfg);
      addStep({
        type: 'DIRECT', title: 'Tra cứu trực tiếp',
        detail: `Phù hợp trực tiếp: "${direct.entry.subject}" ${direct.entry.predicate} ${direct.entry.object}.`,
        entryIds: [direct.entry.id],
      });
      return finishAnswer('direct', [direct], conf, subject, propertyHints[0], steps, addStep, cfg, store, { evidenceScore: direct.score, coverage: directMatch });
    }

    // Chủ thể có trong kho nhưng không có dữ kiện nào khớp thuộc tính hỏi
    // (có gợi ý thuộc tính rõ ràng) -> thẳng thắn thiếu dữ kiện thay vì ghép
    // dữ kiện không liên quan (vd hỏi "dân số Indonesia năm 1900").
    const explicitHints = propertyHints.filter((h) => h !== 'là' && h !== 'có');
    const hasPredicateMatch = subjectFacts.some((h) => propertyHints.some((hint) => hintPredicateMatch(hint, h.entry.predicate) >= 0.6));
    if (explicitHints.length && !hasPredicateMatch && !askTag) {
      addStep({
        type: 'UNKNOWN', title: 'Không có dữ kiện đúng thuộc tính',
        detail: `Có dữ kiện về "${subject}" nhưng không có dữ kiện nào về ${explicitHints.join(', ')}.`,
        entryIds: subjectFacts.slice(0, 2).map((h) => h.entry.id),
      });
      return {
        steps,
        conclusion: { kind: 'unknown', facts: [], confidence: 0.08, subject, property: explicitHints[0], nearMiss: subjectFacts.slice(0, 3).map((h) => h.entry) },
        quality: qualityScore(0.3, 0.3, 0.1, 0, steps.length),
      };
    }

    // ---------- COMBINE: ghép nhiều dữ kiện cùng chủ thể ----------
    if (cfg.multiFact !== false && !askTag && subjectFacts.length >= 1) {
      const chosen = subjectFacts
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.max(1, cfg.maxSentences ?? 4));
      const avgScore = chosen.reduce((s, h) => s + Math.min(1, h.score), 0) / chosen.length;
      const conf = clampConf(0.5 + 0.3 * avgScore, chosen[0].entry.confidence || 0.8, cfg);
      addStep({
        type: 'COMBINE', title: 'Kết hợp nhiều dữ kiện',
        detail: `Ghép ${chosen.length} dữ kiện cùng chủ thể "${subject}" thành câu trả lời tổng hợp.`,
        entryIds: chosen.map((h) => h.entry.id),
      });
      return finishAnswer('combine', chosen, conf, subject, propertyHints[0], steps, addStep, cfg, store, { evidenceScore: avgScore, coverage: 0.6 });
    }
  } else if (subject && !subjectIsKnown && facts.length) {
    // Chủ thể chưa có dữ kiện riêng -> thử tìm dữ kiện mà ĐỐI TƯỢNG chứa chủ thể
    // (vd: hỏi "Ai là tác giả Chí Phèo?" -> fact "Nam Cao là tác giả của truyện Chí Phèo")
    const subjN = deepNorm(subject);
    const objHit = facts.find((h) => h.entry.type === 'fact' && deepNorm(h.entry.object || '').includes(subjN)
      && propertyHints.some((hint) => hintPredicateMatch(hint, h.entry.predicate) >= 0.6));
    if (objHit) {
      const conf = clampConf(0.6 + 0.25 * Math.min(1, objHit.score), objHit.entry.confidence || 0.8, cfg);
      addStep({
        type: 'DIRECT', title: 'Tra cứu trực tiếp',
        detail: `Dữ kiện khớp: "${objHit.entry.subject}" ${objHit.entry.predicate} ${objHit.entry.object}.`,
        entryIds: [objHit.entry.id],
      });
      return finishAnswer('direct', [objHit], conf, subject, propertyHints[0], steps, addStep, cfg, store, { evidenceScore: objHit.score, coverage: 0.8 });
    }
  }

  // ---------- TRANSITIVE: suy luận bắc cầu ----------
  if (subject && (cfg.inferenceStrength ?? 'medium') !== 'off') {
    const wantsContainment = /(thuoc|nam o|o dau|chau luc|quoc gia|khu vuc|quanh|thuoc dau)/.test(query.stripped) || askTag;
    if (wantsContainment) {
      const depth = Math.max(1, Math.min(3, cfg.depth ?? 2));
      const chainEntries = findChain(store, subject, depth, askTag, (cfg.evidenceThreshold ?? 0.18));
      if (chainEntries.length >= 1 && (!askTag || objectMatchesTag(chainEntries[chainEntries.length - 1].object))) {
        const hopPenalty = Math.pow(0.85, chainEntries.length - 1);
        const entryConf = chainEntries[chainEntries.length - 1].confidence || 0.8;
        const conf = clampConf(0.6, entryConf, cfg) * hopPenalty;
        addStep({
          type: 'TRANSITIVE', title: 'Suy luận bắc cầu',
          detail: 'Nối chuỗi dữ kiện: ' + chainEntries.map((e) => `${e.subject} ${e.predicate} ${e.object}`).join(' → '),
          entryIds: chainEntries.map((e) => e.id),
        });
        return finishAnswer('transitive', chainEntries.map((e) => ({ entry: e, score: 0.5 })), conf, subject, 'quan hệ chứa trong', steps, addStep, cfg, store, { evidenceScore: 0.5, coverage: 0.7 });
      }
    }
  }

  // ---------- CONFLICT: mâu thuẫn trong chính bằng chứng ----------
  if (cfg.contradictionCheck !== false) {
    const conflicts = detectConflictAmong(subjectFacts.length ? subjectFacts : facts.slice(0, 4));
    if (conflicts.length) {
      addStep({
        type: 'CONFLICT', title: 'Phát hiện dữ kiện mâu thuẫn',
        detail: conflicts.map((c) => `"${c.a.entry.subject} ${c.a.entry.predicate} ${c.a.entry.object}" khác "${c.b.entry.object}"`).join('; '),
        entryIds: [conflicts[0].a.entry.id, conflicts[0].b.entry.id],
      });
      const conf = clampConf(0.35, 0.8, cfg);
      return {
        steps,
        conclusion: { kind: 'conflict', facts: [conflicts[0].a, conflicts[0].b], confidence: conf, subject, property: propertyHints[0] || null },
        quality: qualityScore(0.5, 0.5, conf, 0.5, steps.length),
      };
    }
  }

  // ---------- UNKNOWN: thẳng thắn không biết ----------
  addStep({
    type: 'UNKNOWN', title: 'Không đủ dữ kiện',
    detail: subject
      ? `Trong kho tri thức hiện có không có dữ kiện nào đủ tin cậy về "${subject}"${propertyHints[0] ? ` cho thuộc tính "${propertyHints[0]}"` : ''}. Mình sẽ không đoán bừa.`
      : 'Không xác định được chủ thể và không có dữ kiện nào đủ liên quan. Mình sẽ không đoán bừa.',
    entryIds: hits.slice(0, 3).map((h) => h.entry.id),
  });

  return {
    steps,
    conclusion: {
      kind: 'unknown',
      facts: [],
      confidence: 0.05 + (cfg.uncertaintySensitivity ?? 0.5) * 0.02,
      subject, property: propertyHints[0] || null,
      nearMiss: hits.slice(0, 3).map((h) => h.entry),
    },
    quality: qualityScore(0.1, hits[0]?.score ?? 0, 0.1, 0, steps.length),
  };
}

// ------------------------------------------------------------------
function finishAnswer(kind, factHits, conf, subject, property, steps, addStep, cfg, store, meta) {
  const chosen = factHits.map((h) => h.entry);
  // kiểm tra mâu thuẫn: mở rộng với các dữ kiện anh em cùng chủ thể + quan hệ
  // (vd: 2 bản ghi "dân số Hà Nội" khác nhau - chỉ 1 nằm trong top hits)
  if (cfg.contradictionCheck !== false && chosen[0]?.type === 'fact') {
    const primary = chosen[0];
    const pf = predFamily(primary.predicate);
    const siblings = [];
    for (const e of store.entries.values()) {
      if (e.type !== 'fact' || e.id === primary.id) continue;
      if (deepNorm(e.subject || '') !== deepNorm(primary.subject || '')) continue;
      if (predFamily(e.predicate) !== pf) continue;
      siblings.push({ entry: e, score: 0.4 });
      if (siblings.length >= 3) break;
    }
    const expanded = [...factHits, ...siblings.filter((s) => !factHits.some((f) => f.entry.id === s.entry.id))];
    const conflicts = detectConflictAmong(expanded);
    if (conflicts.length) {
      addStep({ type: 'CONFLICT', title: 'Phát hiện dữ kiện mâu thuẫn', detail: conflicts.map((c) => `"${c.a.entry.object}" ≠ "${c.b.entry.object}" (cùng chủ thể "${c.a.entry.subject}", cùng quan hệ "${c.a.entry.predicate}")`).join('; '), entryIds: [conflicts[0].a.entry.id, conflicts[0].b.entry.id] });
      return {
        steps,
        conclusion: { kind: 'conflict', facts: [conflicts[0].a, conflicts[0].b], confidence: clampConf(0.35, 0.8, cfg), subject, property },
        quality: qualityScore(meta.coverage, meta.evidenceScore, 0.35, 0.5, steps.length),
      };
    }
  }
  addConclusionStep(addStep, conf, chosen);
  return {
    steps,
    conclusion: { kind, facts: factHits, confidence: conf, subject, property },
    quality: qualityScore(meta.coverage, meta.evidenceScore, conf, 0, steps.length),
  };
}

function addConclusionStep(addStep, conf, entries) {
  addStep({
    type: 'CONCLUDE', title: 'Kết luận',
    detail: `Rút ra câu trả lời từ ${entries.length} dữ kiện có thật trong kho tri thức. Mức tin cậy: ${Math.round(conf * 100)}%.`,
    entryIds: entries.map((e) => e.id),
  });
}

/** So sánh hai chủ thể trên cùng thuộc tính số liệu nếu có thể */
function pickComparePair(subjects, stripped, store) {
  // tìm 2 chủ thể xuất hiện trong câu (nếu có "và/hay/hoặc")
  const found = [];
  for (const s of subjects) {
    if (stripped.includes(deepNorm(s))) found.push(s);
  }
  if (found.length < 2) return null;
  const a = found[0], b = found[1];
  // chọn thuộc tính: ưu tiên có dữ kiện ở cả hai
  const predicates = new Set();
  for (const e of store.entries.values()) {
    if (e.type !== 'fact') continue;
    const sN = deepNorm(e.subject || '');
    if (sN === deepNorm(a) || sN === deepNorm(b)) predicates.add(e.predicate);
  }
  for (const p of predicates) {
    const ea = findFact(store, a, p), eb = findFact(store, b, p);
    if (ea && eb) {
      const hint = { entry: ea, score: 0.8 };
      return { a: hint, b: { entry: eb, score: 0.8 } };
    }
  }
  return null;
}

function findFact(store, subject, predicate) {
  const sN = deepNorm(subject), pN = predFamily(predicate);
  for (const e of store.entries.values()) {
    if (e.type === 'fact' && deepNorm(e.subject || '') === sN && predFamily(e.predicate) === pN) return e;
  }
  return null;
}

/** Chuỗi quan hệ bắc cầu: BFS từ chủ thể theo quan hệ chứa trong.
 *  Trả về mảng các dữ kiện (entry) tạo thành chuỗi, ví dụ:
 *  [Hà Nội thuộc Việt Nam, Việt Nam thuộc châu Á] */
export function findChain(store, subject, depth, askTag, minConf) {
  const graph = new Map();
  for (const e of store.entries.values()) {
    if (e.type !== 'fact' || !CONTAINMENT_RELATIONS.has(e.predicate)) continue;
    if ((e.confidence ?? 0.8) < 0.3) continue;
    const k = deepNorm(e.subject);
    if (!graph.has(k)) graph.set(k, []);
    graph.get(k).push({ entry: e, objNorm: deepNorm(e.object) });
  }
  const start = deepNorm(subject);
  const results = [];
  let frontier = [{ norm: start, path: [] }];
  for (let d = 0; d < depth && frontier.length; d++) {
    const next = [];
    for (const { norm, path } of frontier) {
      const outs = graph.get(norm) || [];
      for (const { entry, objNorm } of outs) {
        if (path.some((p) => p.id === entry.id)) continue;
        const newPath = [...path, entry];
        results.push(newPath);
        next.push({ norm: objNorm, path: newPath });
      }
    }
    frontier = next;
  }
  if (!results.length) return [];
  // Ưu tiên chuỗi kết thúc đúng "thẻ" được hỏi nếu có (châu lục / quốc gia / hệ...)
  // KHÔNG trả chuỗi sai nhóm: hỏi "châu lục nào" thì bắt buộc đáp án chứa "châu"
  let tagged = results;
  if (askTag) {
    const tagN2 = stripDiacritics(lowerClean(askTag)).split(' ')[0];
    tagged = results.filter((r) => stripDiacritics(lowerClean(r[r.length - 1].object || '')).includes(tagN2));
    if (!tagged.length) return [];
  }
  return tagged.sort((a, b) => a.length - b.length)[0];
}

/** Phát hiện mâu thuẫn giữa các hit (cùng chủ thể + quan hệ, khác đối tượng).
 *  Bỏ qua các quan hệ "chứa trong" đa trị: một quốc gia THUỘC nhiều vùng
 *  (châu Á + Đông Nam Á) là hợp lệ, không phải mâu thuẫn. */
const MULTI_VALUED = new Set(['thuoc', 'nam o', 'nam trong', 'quay quanh']);
function detectConflictAmong(hits) {
  const out = [];
  for (let i = 0; i < hits.length; i++) {
    for (let j = i + 1; j < hits.length; j++) {
      const A = hits[i].entry, B = hits[j].entry;
      if (!A || !B || A.id === B.id) continue;
      if (A.type !== 'fact' || B.type !== 'fact') continue;
      if (deepNorm(A.subject) !== deepNorm(B.subject)) continue;
      const pf = predFamily(A.predicate);
      if (pf !== predFamily(B.predicate)) continue;
      if (MULTI_VALUED.has(pf)) continue;
      const o1 = stripDiacritics(lowerClean(A.object || '')), o2 = stripDiacritics(lowerClean(B.object || ''));
      if (!o1 || !o2 || o1 === o2 || o1.includes(o2) || o2.includes(o1)) continue;
      const n1 = extractNumbers(A.object), n2 = extractNumbers(B.object);
      if (n1.length && n2.length && nearlySameNums(n1.map((x) => x.value), n2.map((x) => x.value))) continue;
      out.push({ a: hits[i], b: hits[j] });
    }
  }
  return out;
}

function nearlySameNums(a, b) {
  if (a.length !== b.length) return false;
  const x = [...a].sort((p, q) => q - p), y = [...b].sort((p, q) => q - p);
  return x.every((v, i) => Math.abs(v - y[i]) / Math.max(Math.abs(v), Math.abs(y[i]), 1) < 0.05);
}

function clampConf(base, entryConf, cfg) {
  let c = base * (0.8 + 0.2 * (entryConf ?? 0.8));
  // độ nhạy bất định: bằng chứng mỏng thì trừ điểm sâu hơn
  const sens = cfg.uncertaintySensitivity ?? 0.5;
  if (base < 0.7) c -= sens * 0.15;
  return Math.max(0.05, Math.min(0.97, c));
}

/** Chấm điểm chất lượng suy luận (thành thật, có công thức công khai) */
function qualityScore(coverage, evidence, confidence, conflictPenalty, stepCount) {
  const q = 0.35 * Math.min(1, coverage)
          + 0.30 * Math.min(1, evidence)
          + 0.25 * Math.min(1, Math.max(0, confidence))
          + 0.10 * (1 - Math.min(1, conflictPenalty))
          - (stepCount > 10 ? 0.05 : 0);
  return Math.max(0, Math.min(100, Math.round(q * 100)));
}
