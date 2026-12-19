// ============================================================
// AI CORE - BỘ NÃO ĐIỀU PHỐI
// Pipeline một câu hỏi:
//   chuẩn hóa -> nhận ý định -> (xã giao/dạy/sửa) -> trích thực thể
//   -> giải chiếu ngữ cảnh -> kiểm tra quy tắc -> tìm kiếm tri thức
//   -> suy luận -> tạo câu trả lời -> cập nhật ngữ cảnh & thống kê
// Có bộ nhớ đệm LRU thật, chấm dừng thật (canceled), thống kê thật.
// ============================================================

import { normalizeInput } from './nlp/normalizer.js';
import { tokenize, tokenizeWeighted, contentTokenSet, addToLexicon } from './nlp/tokenizer.js';
import { addToKnown } from './nlp/known-words.js';
import { detectIntent, extractSpecialContent } from './nlp/intent.js';
import { extractEntities } from './nlp/entity.js';
import { KnowledgeStore, MemoryAdapter, buildEntry } from './knowledge/store.js';
import { Indexer, normalizeTextForIndex, STOP_SET, LIGHT_SET } from './knowledge/indexer.js';
import { search } from './knowledge/searcher.js';
import { parsePlainText, parseAuto } from './knowledge/importer.js';
import { findDuplicates, findConflicts, scanAll } from './knowledge/trainer.js';
import { ContextEngine } from './context/context-engine.js';
import { reason } from './reasoning/reasoner.js';
import { generateResponse } from './response/generator.js';
import { deepNorm, stripDiacritics, lowerClean, answerKey } from './util/text-utils.js';
import { SEED_FACTS, SEED_QA, SEED_RULES } from '../../data/seed-knowledge.js';

const ENGINE_VERSION = '1.0.0';

export function createEngine({ adapter } = {}) {
  const store = new KnowledgeStore(adapter || new MemoryAdapter());
  const indexer = new Indexer();
  const contexts = new Map(); // contextId -> ContextEngine
  const cache = new Map();    // cacheKey -> {reply, ts}
  let cfg = null;
  let initialized = false;
  const canceledFlag = { value: false };

  const session = { recentFrames: [] };
  const stats = {
    startedAt: null,
    queries: 0,
    avgMs: 0,
    avgConfidence: 0,
    unknownCount: 0,
    cacheHits: 0,
    taughtCount: 0,
    byIntent: {},
    recent: [],
  };

  // ---------------- khởi tạo ----------------
  async function init(config) {
    cfg = config;
    await store.init({ memoryLimit: cfg.memoryLimit ?? 3000 });
    if (store.size === 0) await loadSeed();
    rebuild();
    stats.startedAt = Date.now();
    initialized = true;
    return { entries: store.size, seeded: store.size > 0 };
  }

  async function loadSeed() {
    const list = [];
    for (const f of SEED_FACTS) {
      list.push({ type: f.type || 'fact', subject: f.s, predicate: f.p, object: f.o, text: f.type === 'doc' ? f.o : '', topic: f.topic, source: 'seed', confidence: 0.9 });
    }
    for (const qa of SEED_QA) list.push({ type: 'qa', question: qa.q, answer: qa.a, topic: qa.topic, source: 'seed', confidence: 0.9 });
    for (const r of SEED_RULES) list.push({ type: 'rule', match: r.match, action: r.action, content: r.content, topic: r.topic, source: 'seed', confidence: 0.95 });
    for (const raw of list) await store.add(buildEntry(raw));
    await store.flush();
  }

  function rebuild() {
    // QUAN TRỌNG: nạp lexicon động TRƯỚC khi xây chỉ mục, để tokenization
    // hai phía (tài liệu & truy vấn) đồng bộ - nếu không, "Việt Nam" phía
    // tài liệu bị tách 2 âm tiết trong khi truy vấn là 1 từ ghép -> mất kết quả.
    for (const e of store.entries.values()) {
      if (e.subject) addToLexicon(e.subject);
    }
    indexer.rebuild([...store.entries.values()]);
    // tập từ đã biết từ toàn bộ token của kho (chống sửa lỗi chính tả nhầm tên riêng)
    for (const e of store.entries.values()) {
      if (e._indexText) {
        for (const tok of e._indexText.split(' ')) {
          if (tok.length >= 3) addToKnown(tok);
        }
      }
    }
    cache.clear();
  }

  function setConfig(config) {
    cfg = config;
    if (store.memoryLimit !== (config.memoryLimit ?? 3000)) store.memoryLimit = config.memoryLimit ?? 3000;
    cache.clear();
  }

  function getContext(id = 'main') {
    if (!contexts.has(id)) contexts.set(id, new ContextEngine());
    return contexts.get(id);
  }

  function resetContext(id = 'main') {
    contexts.delete(id);
  }

  // ---------------- pipeline chính ----------------
  async function processMessage(text, { contextId = 'main', isCanceled = null } = {}) {
    const t0 = Date.now();
    if (!initialized) throw new Error('Engine chưa được khởi tạo.');
    canceledFlag.value = false;
    const checkCanceled = () => (isCanceled ? isCanceled() : canceledFlag.value);

    const raw = String(text ?? '').trim();
    if (!raw) return emptyReply('Bạn chưa nhập nội dung. Hãy gõ câu hỏi rồi gửi nhé.', t0);
    if (raw.length > 2000) return emptyReply('Tin nhắn quá dài (tối đa 2000 ký tự). Hãy chia nhỏ câu hỏi nhé.', t0);

    const reply = await runPipeline(raw, { contextId, checkCanceled, t0 });
    return reply;
  }

  async function runPipeline(raw, { contextId, checkCanceled, t0 }) {
    const nlpCfg = pick('nlp');
    const norm = normalizeInput(raw, nlpCfg);
    const stripped = norm.stripped;
    const intent = detectIntent(stripped, { intentThreshold: nlpCfg.intentThreshold });
    const ctx = getContext(contextId);

    const mk = (over = {}) => ({
      id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: '', paragraphs: [], sources: [], steps: [], confidence: 0,
      intent: { key: intent.key, label: intent.label, score: intent.score },
      inherited: false, ms: 0, quality: 0, canceled: false, cacheHit: false,
      fixes: norm.fixes, ...over,
    });
    const finalize = (r) => {
      r.text = r.paragraphs.join('\n');
      r.ms = Date.now() - t0;
      updateStats(r);
      return r;
    };
    if (checkCanceled()) return finalize(mk({ canceled: true, paragraphs: ['Đã dừng xử lý theo yêu cầu của bạn.'], quality: 0 }));

    // ---------- Ý định xã giao / về bản thân ----------
    if (['greeting', 'thanks', 'bye', 'ack_yes', 'ack_no', 'about_self', 'about_knowledge'].includes(intent.key)) {
      const kbStats = kbOverview();
      const gen = generateResponse({ kind: 'social' }, intent, { cfg, session, contextRes: null, kbStats });
      const r = mk({ paragraphs: gen.paragraphs, sources: gen.sources, confidence: 1, quality: 100 });
      ctx.pushTurn(raw, intent.key, null, r.text, null);
      return finalize(r);
    }

    // ---------- DẠY KIẾN THỨC ----------
    if (intent.key === 'teaching') {
      // nội dung lấy từ văn bản GỐC (giữ dấu + hoa/thường) để bộ phân tích cú pháp đọc đúng
      const content = extractSpecialContent(norm.raw, 'teaching')?.content || raw;
      const teachCfg = { ...cfg, defaultConfidence: cfg.defaultConfidence ?? 0.8 };
      const report = await addTextKnowledge(content, { topic: 'Được dạy trong chat', source: 'user' });
      const paragraphs = [];
      if (report.added.length === 0) {
        if (report.duplicateSkipped.length) {
          paragraphs.push('Nội dung này mình đã có trong kho kiến thức rồi nên mình không ghi trùng. Bạn có thể xem lại ở mục "Kho kiến thức".');
        } else {
          paragraphs.push('Mình chưa parse được câu này thành dữ kiện (cần dạng "X là Y", "X có Z", "Thủ đô của X là Y"...). Bạn thử diễn đạt lại theo mẫu đó, hoặc thêm chi tiết hơn nhé.');
        }
      } else {
        rebuild();
        const n = report.added.length;
        const names = report.added.slice(0, 3).map((e) => e.type === 'fact' ? `"${e.subject} ${e.predicate} ${e.object}"` : `"${short(e.question || e.text)}"`).join('; ');
        paragraphs.push(`Đã ghi nhớ ${n} dữ kiện mới vào kho tri thức: ${names}.`);
        if (report.conflicts.length) {
          paragraphs.push(`Lưu ý: dữ kiện mới có thể mâu thuẫn với ${report.conflicts.length} dữ kiện có sẵn (${report.conflicts.slice(0, 2).map((c) => `"${c.a.subject} ${c.a.predicate} ${c.a.object}"`).join('; ')}). Bạn nên kiểm tra ở mục "Kho kiến thức".`);
        }
        paragraphs.push('Bạn hỏi thử ngay xem mình nhớ chưa nhé!');
      }
      const r = mk({ paragraphs, confidence: 1, quality: report.added.length ? 90 : 40, teaching: { added: report.added.length, conflicts: report.conflicts.length, duplicates: report.duplicateSkipped.length } });
      ctx.pushTurn(raw, intent.key, null, r.text, null);
      return finalize(r);
    }

    // ---------- SỬA THÔNG TIN ----------
    if (intent.key === 'correction') {
      const content = extractSpecialContent(norm.raw, 'correction')?.content || raw;
      const updated = await applyCorrection(content, ctx);
      if (updated) {
        rebuild();
        const r = mk({
          paragraphs: [`Đã cập nhật lại dữ kiện: "${updated.entry.subject} ${updated.entry.predicate} ${updated.entry.object}" (nguồn: bạn đính chính). Cảm ơn bạn!`],
          confidence: 1, quality: 90, correction: { entryId: updated.entry.id },
          sources: [{ id: updated.entry.id, label: short(updated.entry.subject), type: 'fact', topic: updated.entry.topic }],
        });
        ctx.pushTurn(raw, intent.key, null, r.text, null);
        return finalize(r);
      }
      // không cập nhật được -> coi như hỏi lại với nội dung sau marker (giữ dấu)
      const rest = extractSpecialContent(norm.raw, 'rephrase')?.content || content;
      return continueQuery(rest, { raw, ctx, intent, norm, contextId, checkCanceled, t0, mk, finalize, stripped: rest });
    }

    // ---------- NÓI LẠI Ý ----------
    if (intent.key === 'rephrase') {
      const rest = extractSpecialContent(norm.raw, 'rephrase')?.content;
      if (rest && rest.length > 2) {
        return continueQuery(rest, { raw, ctx, intent, norm, contextId, checkCanceled, t0, mk, finalize, stripped: rest });
      }
    }

    return continueQuery(raw, { raw, ctx, intent, norm, contextId, checkCanceled, t0, mk, finalize, stripped });
  }

  async function continueQuery(queryText, { raw, ctx, intent, norm, contextId, checkCanceled, t0, mk, finalize, stripped }) {
    // dùng bản ĐÃ CHUẨN HÓA (teencode, sửa lỗi chính tả) nếu được truyền vào;
    // đường dẫn nói lại ý/sửa thông tin truyền nội dung gốc (giữ dấu) -> strip ở đây
    const qStripped = stripDiacritics(lowerClean(stripped ?? queryText));

    // ---------- Trích thực thể + giải chiếu ngữ cảnh ----------
    const kbSubjects = store.subjects();
    const entities = extractEntities(queryText, qStripped, kbSubjects);
    const contextRes = ctx.resolve(qStripped, entities, pick('nlp'));

    // ---------- Cache ----------
    const cacheKey = (contextRes.inherited ? 'i:' + contextRes.subject + '|' : '') + qStripped + '|' + stripDiacritics(lowerClean(intent.key));
    const cached = cache.get(cacheKey);
    if (cached && (cfg.cacheSize ?? 0) > 0 && Date.now() - cached.ts < 10 * 60 * 1000) {
      stats.cacheHits++;
      const r = mk({ ...cached.reply, cacheHit: true, ms: Date.now() - t0 });
      // vẫn cập nhật ngữ cảnh như một lượt hội thoại thật
      ctx.pushTurn(raw, intent.key, contextRes.inherited ? contextRes.subject : entities.mainSubject, r.text, r.focusFacts || null);
      ctx.rememberRound(qStripped, r.text);
      return finalize(r);
    }

    if (checkCanceled()) return finalize(mk({ canceled: true, paragraphs: ['Đã dừng xử lý theo yêu cầu của bạn.'], quality: 0 }));

    // ---------- Quy tắc do người dùng dạy ----------
    const ruleHit = matchRules(qStripped, intent);
    if (ruleHit) {
      const r = mk({
        paragraphs: [ruleHit.content],
        confidence: 1, quality: 100,
        steps: [{ type: 'RULE', title: 'Áp dụng quy tắc đã học', detail: `Quy tắc "${short(ruleHit.match?.value || ruleHit.topic || '')}" khớp tin nhắn nên mình trả lời theo quy tắc này.`, entryIds: [ruleHit.id] }],
        sources: [{ id: ruleHit.id, label: 'Quy tắc đã học', type: 'rule', topic: ruleHit.topic }],
      });
      ctx.pushTurn(raw, intent.key, null, r.text, null);
      ctx.rememberRound(qStripped, r.text);
      return finalize(r);
    }

    // ---------- Tìm kiếm ----------
    const qTokens = tokenizeWeighted(qStripped, STOP_SET, LIGHT_SET);
    const queryObj = { stripped: qStripped, tokens: qTokens, propertyHints: intent.propertyHints };
    const contextTokens = contextRes.contextTokens && contextRes.contextTokens.size ? contentTokenSet(qStripped, STOP_SET, LIGHT_SET) : null;
    const kwCfg = { ...pick('knowledge'), ...pick('nlp') };
    const searchRes = search(queryObj, indexer, store, kwCfg, contextTokens);

    if (checkCanceled()) return finalize(mk({ canceled: true, paragraphs: ['Đã dừng xử lý theo yêu cầu của bạn.'], quality: 0 }));

    // ---------- Suy luận ----------
    const reasoningCfg = pick('reasoning');
    const res = reason({
      query: { stripped: qStripped, tokens: qTokens },
      intent, entities, hits: searchRes.hits,
      contextRes: { ...contextRes, subject: contextRes.inherited ? contextRes.subject : entities.mainSubject || contextRes.subject },
      store, cfg: { ...reasoningCfg, maxSentences: cfg.maxSentences, maxProcessingTime: cfg.maxProcessingTime },
      isCanceled: checkCanceled,
    });

    if (checkCanceled()) return finalize(mk({ canceled: true, paragraphs: ['Đã dừng xử lý theo yêu cầu của bạn.'], quality: 0 }));

    // ---------- Phát biểu không phải câu hỏi: đề xuất dạy ----------
    if (intent.key === 'statement' && res.conclusion.kind === 'unknown') {
      const canTeach = / (la|co|thuoc|nam o) /.test(' ' + qStripped + ' ');
      const paragraphs = canTeach
        ? [`Mình đọc được đây là một phát biểu: "${short(queryText)}". Mình chỉ ghi nhớ kiến thức khi bạn dùng từ dẫn "ghi nhớ:" hoặc thêm qua mục "Huấn luyện" (để tránh lưu nhầm tin chưa kiểm chứng). Nếu bạn muốn dạy mình, hãy gõ: ghi nhớ ${short(queryText, 140)}`]
        : ['Mình hiểu đây là một phát biểu chứ không phải câu hỏi. Nếu bạn muốn mình ghi nhớ nó thành kiến thức, hãy bắt đầu bằng "ghi nhớ:" nhé.'];
      const r = mk({ paragraphs, confidence: 0.9, quality: 60, inherited: contextRes.inherited });
      ctx.pushTurn(raw, intent.key, contextRes.subject || entities.mainSubject, r.text, null);
      ctx.rememberRound(qStripped, r.text);
      return finalize(r);
    }

    // ---------- Tạo câu trả lời ----------
    const gen = generateResponse(res.conclusion, intent, { cfg, session, contextRes, kbStats: kbOverview() });
    session.recentFrames = session.recentFrames.concat(gen.paragraphs.map((p) => p.slice(0, 40))).slice(-12);

    const r = mk({
      paragraphs: gen.paragraphs,
      sources: gen.sources,
      steps: res.steps,
      confidence: res.conclusion.confidence,
      quality: res.quality,
      inherited: contextRes.inherited,
      unknown: res.conclusion.kind === 'unknown',
    });
    const rawFacts = res.conclusion.kind !== 'unknown' ? res.conclusion.facts : null;
    const focusFacts = pickFocusFacts(rawFacts);
    ctx.pushTurn(raw, intent.key, contextRes.subject || entities.mainSubject, r.text, focusFacts);
    ctx.rememberRound(qStripped, r.text);

    // đếm lượt dùng dữ kiện (đã tăng trong searcher) - lưu xuống DB lazily
    store.flush().catch(() => {});

    if (!r.unknown && (cfg.cacheSize ?? 0) > 0) {
      cache.set(cacheKey, { reply: { ...r, ms: 0, focusFacts }, ts: Date.now() });
      trimCache();
    }
    return finalize(r);
  }

  /** Chọn chủ thể sẽ "đang bàn" sau lượt trả lời:
   *  - dữ kiện ĐỊNH NGHĨA (X là Y) -> chủ thể là X (người dùng đang tìm hiểu X)
   *  - dữ kiện THUỘC TÍNH (X có P là Y) mà Y là một chủ thể có trong kho
   *    -> chủ thể chuyển sang Y (vd: hỏi thủ đô Việt Nam -> giới thiệu Hà Nội,
   *    câu tiếp theo "dân số bao nhiêu?" là dân số Hà Nội - đúng ví dụ đặc tả) */
  function pickFocusFacts(facts) {
    if (!facts || !facts.length) return null;
    const subjectDeepSet = new Set(store.subjects().map((s) => deepNorm(s)));
    const picked = facts.slice(0, 3).map((h) => {
      const e = h.entry;
      if (e.type === 'qa' || !e.subject) {
        return { subject: e.subject || e.question || '', object: e.object || e.answer || '', entryId: e.id, topic: e.topic };
      }
      const definitional = e.predicate === 'là' || e.predicate === 'là thủ đô của' || e.predicate === 'được gọi ở Việt Nam là';
      if (!definitional && e.object && subjectDeepSet.has(deepNorm(e.object))) {
        return { subject: e.object, object: e.object, entryId: e.id, topic: e.topic };
      }
      return { subject: e.subject, object: e.object, entryId: e.id, topic: e.topic };
    });
    return picked;
  }

  function matchRules(qStripped, intent) {
    let best = null;
    for (const e of store.entries.values()) {
      if (e.type !== 'rule' || !e.match) continue;
      const v = stripDiacritics(lowerClean(e.match.value || ''));
      let hit = false;
      if (e.match.kind === 'contains' && v && qStripped.includes(v)) hit = true;
      if (e.match.kind === 'exact' && v && qStripped === v) hit = true;
      if (e.match.kind === 'intent' && v === intent.key) hit = true;
      if (hit && (!best || specificity(e) > specificity(best))) best = e;
    }
    return best;
  }
  function specificity(rule) {
    return rule.match.kind === 'exact' ? 3 : rule.match.kind === 'contains' ? 2 : 1;
  }

  // ---------------- DẠY / SỬA / QUẢN LÝ TRI THỨC ----------------
  async function addTextKnowledge(text, { topic = 'Được dạy trong chat', source = 'user' } = {}) {
    const items = parsePlainText(text, { topic, source });
    const added = [], duplicateSkipped = [], conflicts = [];
    const threshold = cfg.duplicateThreshold ?? 0.82;
    for (const item of items) {
      const candidate = buildEntry({ ...item, confidence: cfg.defaultConfidence ?? 0.8 });
      // MÂU THUẪN ưu tiên trước TRÙNG LẶP: dữ kiện cùng chủ thể + quan hệ nhưng
      // khác giá trị là ĐÍNH CHÍNH/conflict chứ không phải bản ghi lặp.
      const cfs = findConflicts(candidate, [...store.entries.values(), ...added]);
      if (cfs.length) {
        candidate.conflictWith = cfs.map((c) => c.id);
        await store.add(candidate);
        added.push(candidate);
        conflicts.push({ a: { subject: candidate.subject, predicate: candidate.predicate, object: candidate.object }, b: { subject: cfs[0].subject, predicate: cfs[0].predicate, object: cfs[0].object } });
        continue;
      }
      const dups = findDuplicates(candidate, [...store.entries.values(), ...added], threshold);
      if (dups.length) { duplicateSkipped.push({ entry: candidate, similarTo: dups[0].entry.id, score: dups[0].score }); continue; }
      await store.add(candidate);
      added.push(candidate);
    }
    if (added.length) {
      stats.taughtCount += added.length;
      rebuild();
    }
    return { added, duplicateSkipped, conflicts };
  }

  /** Nhập dữ liệu theo định dạng (json/csv/md/txt) qua bộ phân tích riêng */
  async function importData(kind, text, { topic = 'Nhập tài liệu', source = 'import' } = {}) {
    const parsed = parseAuto(text, kind, { topic, source });
    const added = [], duplicateSkipped = [], conflicts = [];
    const threshold = cfg.duplicateThreshold ?? 0.82;
    for (const item of parsed.items) {
      const candidate = buildEntry({ ...item, confidence: cfg.defaultConfidence ?? 0.8 });
      const cfs = findConflicts(candidate, [...store.entries.values(), ...added]);
      if (cfs.length) {
        candidate.conflictWith = cfs.map((c) => c.id);
        await store.add(candidate);
        added.push(candidate);
        conflicts.push({ a: { subject: candidate.subject, predicate: candidate.predicate, object: candidate.object }, b: { subject: cfs[0].subject, predicate: cfs[0].predicate, object: cfs[0].object } });
        continue;
      }
      const dups = findDuplicates(candidate, [...store.entries.values(), ...added], threshold);
      if (dups.length) { duplicateSkipped.push({ entry: candidate, similarTo: dups[0].entry.id, score: dups[0].score }); continue; }
      await store.add(candidate);
      added.push(candidate);
    }
    if (added.length) { stats.taughtCount += added.length; rebuild(); }
    return { added, duplicateSkipped, conflicts, parseErrors: parsed.errors, parseWarnings: parsed.warnings };
  }

  async function addQAPairs(pairs, { topic = 'Được dạy trong chat', source = 'user' } = {}) {
    const added = [], duplicateSkipped = [], conflicts = [];
    const threshold = cfg.duplicateThreshold ?? 0.82;
    for (const p of pairs) {
      if (!p.q || !p.a) continue;
      const candidate = buildEntry({ type: 'qa', question: p.q, answer: p.a, topic, source, confidence: cfg.defaultConfidence ?? 0.8 });
      const dups = findDuplicates(candidate, [...store.entries.values(), ...added], threshold);
      if (dups.length) { duplicateSkipped.push({ entry: candidate, similarTo: dups[0].entry.id, score: dups[0].score }); continue; }
      await store.add(candidate);
      added.push(candidate);
    }
    if (added.length) { stats.taughtCount += added.length; rebuild(); }
    return { added, duplicateSkipped, conflicts };
  }

  async function addRule(rule, { source = 'user' } = {}) {
    const candidate = buildEntry({ type: 'rule', ...rule, source, confidence: 0.95 });
    const dups = findDuplicates(candidate, [...store.entries.values()], cfg.duplicateThreshold ?? 0.82);
    if (dups.length) return { added: null, duplicate: true, similarTo: dups[0].entry.id };
    await store.add(candidate);
    rebuild();
    return { added: candidate, duplicate: false };
  }

  async function applyCorrection(content, ctx) {
    // tìm dữ kiện đã có cùng chủ thể + quan hệ -> cập nhật giá trị
    const items = parsePlainText(content, { topic: 'Được dạy trong chat', source: 'correction' });
    for (const item of items) {
      if (item.type !== 'fact') continue;
      const sN = deepNorm(item.subject), pN = deepNorm(item.predicate).replace(/\b(co|la)\b/g, ' ').replace(/\s+/g, ' ').trim();
      for (const e of store.entries.values()) {
        if (e.type !== 'fact') continue;
        const eSN = deepNorm(e.subject);
        const ePN = deepNorm(e.predicate).replace(/\b(co|la)\b/g, ' ').replace(/\s+/g, ' ').trim();
        if (eSN === sN && ePN === pN && deepNorm(e.object) !== deepNorm(item.object)) {
          const updated = await store.update(e.id, { object: item.object, source: 'correction', confidence: Math.min(1, (e.confidence ?? 0.8) + 0.1) });
          return { entry: updated };
        }
      }
      // chưa có dữ kiện này -> thêm mới như dạy
      const candidate = buildEntry({ ...item, source: 'correction', confidence: Math.min(1, (cfg.defaultConfidence ?? 0.8) + 0.05) });
      await store.add(candidate);
      return { entry: candidate };
    }
    return null;
  }

  // ---------------- CÁC API PHỤC VỤ UI ----------------
  function kbOverview() {
    const byType = { fact: 0, qa: 0, rule: 0, doc: 0, example: 0 };
    const bySource = { seed: 0, user: 0, import: 0, correction: 0 };
    for (const e of store.entries.values()) {
      byType[e.type] = (byType[e.type] || 0) + 1;
      bySource[e.source] = (bySource[e.source] || 0) + 1;
    }
    return { total: store.size, byType, bySource, topics: store.topics(), memoryLimit: store.memoryLimit };
  }

  function listEntries({ q = '', type = '', topic = '', source = '', page = 1, pageSize = 20 } = {}) {
    let list = [...store.entries.values()];
    if (type) list = list.filter((e) => e.type === type);
    if (topic) list = list.filter((e) => e.topic === topic);
    if (source) list = list.filter((e) => e.source === source);
    if (q) {
      const qN = stripDiacritics(lowerClean(q));
      list = list.filter((e) => (e._indexText || '').includes(qN));
    }
    list.sort((a, b) => b.createdAt - a.createdAt);
    const total = list.length;
    const start = (page - 1) * pageSize;
    const items = list.slice(start, start + pageSize).map(cleanEntry);
    return { items, total, page, pageSize };
  }

  function cleanEntry(e) {
    const { _indexText, ...c } = e;
    return c;
  }

  async function updateEntry(id, patch) {
    const updated = await store.update(id, patch);
    rebuild();
    return updated ? cleanEntry(updated) : null;
  }

  async function deleteEntry(id) { await store.delete(id); rebuild(); return true; }
  async function deleteMany(ids) { await store.deleteMany(ids); rebuild(); return ids.length; }
  async function clearAllKnowledge() { await store.clear(); rebuild(); return true; }

  function scanDuplicates() {
    const { dupPairs } = scanAll([...store.entries.values()], { duplicateThreshold: cfg.duplicateThreshold ?? 0.82, enableConflict: false });
    return dupPairs.map((p) => ({ a: { id: p.a.id, label: short(entryLabel(p.a)) }, b: { id: p.b.id, label: short(entryLabel(p.b)) }, score: p.score }));
  }

  function scanConflicts() {
    const { conflicts } = scanAll([...store.entries.values()], { duplicateThreshold: cfg.duplicateThreshold ?? 0.82, enableConflict: true });
    return conflicts.map((c) => ({
      subject: c.subject, predicate: c.predicate,
      a: { id: c.a.id, object: c.a.object, label: short(entryLabel(c.a)) },
      b: { id: c.b.id, object: c.b.object, label: short(entryLabel(c.b)) },
    }));
  }

  function entryLabel(e) {
    if (e.type === 'qa') return `${e.question} → ${short(e.answer, 40)}`;
    if (e.type === 'rule') return `Quy tắc: ${short(e.content, 50)}`;
    if (e.type === 'fact') return `${e.subject} ${e.predicate} ${e.object}`;
    return short(e.text || e.object, 60);
  }

  function exportData() {
    return {
      format: 'triviet-backup', version: 1, exportedAt: new Date().toISOString(),
      config: { ...cfg }, entries: [...store.entries.values()].map(cleanEntry),
    };
  }

  async function importBackup(data) {
    if (!data || data.format !== 'triviet-backup' || !Array.isArray(data.entries)) {
      throw new Error('File sao lưu không đúng định dạng Trí Việt.');
    }
    if (data.entries.length > store.memoryLimit) throw new Error(`Bản sao lưu có ${data.entries.length} bản ghi, vượt giới hạn bộ nhớ hiện tại (${store.memoryLimit}). Hãy tăng "Giới hạn bộ nhớ" trước khi nhập.`);
    await store.clear();
    for (const e of data.entries) {
      await store.add(buildEntry(e));
    }
    if (data.config) setConfig({ ...cfg, ...data.config });
    rebuild();
    return { imported: data.entries.length };
  }

  /** Kiểm tra AI đã tiếp thu dữ liệu mới hay chưa: hỏi thử + liệt kê nguồn dùng */
  async function absorptionTest(question, { contextId = 'absorb-test' } = {}) {
    const reply = await processMessage(question, { contextId });
    const used = reply.sources.map((s) => s.id);
    return { answer: reply.text, usedIds: used, sources: reply.sources, confidence: reply.confidence };
  }

  // ---------------- THỐNG KÊ ----------------
  function updateStats(r) {
    stats.queries++;
    stats.avgMs = (stats.avgMs * (stats.queries - 1) + r.ms) / stats.queries;
    if (r.confidence > 0) stats.avgConfidence = (stats.avgConfidence * (stats.queries - 1) + r.confidence) / stats.queries;
    if (r.unknown) stats.unknownCount++;
    const k = r.intent?.key || 'unknown';
    stats.byIntent[k] = (stats.byIntent[k] || 0) + 1;
    stats.recent.unshift({ ts: Date.now(), text: short(r.text || '', 80), intent: k, ms: r.ms, conf: Math.round(r.confidence * 100), unknown: !!r.unknown, cacheHit: !!r.cacheHit });
    if (stats.recent.length > 30) stats.recent.pop();
  }

  function getStats() {
    return { ...stats, kb: kbOverview(), uptimeMs: stats.startedAt ? Date.now() - stats.startedAt : 0 };
  }

  function resetStats() {
    stats.startedAt = Date.now(); stats.queries = 0; stats.avgMs = 0; stats.avgConfidence = 0;
    stats.unknownCount = 0; stats.cacheHits = 0; stats.byIntent = {}; stats.recent = [];
    return true;
  }

  function trimCache() {
    const max = cfg.cacheSize ?? 50;
    if (cache.size > max) {
      const entries = [...cache.entries()].sort((a, b) => a[1].ts - b[1].ts);
      while (cache.size > max) cache.delete(entries.shift()[0]);
    }
  }

  function pick(group) {
    const g = {};
    const src = cfg || {};
    const keys = {
      nlp: ['wordMatchThreshold', 'fuzzyThreshold', 'intentThreshold', 'contextSimilarityThreshold', 'keywordImportance', 'spellingSensitivity', 'normalizeVietnamese', 'abbreviationHandling'],
      reasoning: ['depth', 'maxSteps', 'evidenceThreshold', 'contradictionCheck', 'confidenceThreshold', 'inferenceStrength', 'multiFact', 'uncertaintySensitivity'],
      knowledge: ['retrieveCount', 'relevanceThreshold', 'weighting', 'duplicateThreshold', 'defaultConfidence', 'sourcePriority', 'contextRelevance'],
      response: ['creativity', 'maxSentences', 'explanationDepth', 'exampleFrequency', 'formality', 'naturalness', 'repetitionPenalty', 'uncertaintyBehavior'],
      performance: ['maxProcessingTime', 'maxDocs', 'cacheSize', 'searchLimit', 'workerMode', 'memoryLimit'],
    };
    for (const k of keys[group]) g[k] = src[k];
    return g;
  }

  function short(s, n = 60) {
    const t = String(s || '').trim();
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
  }

  function emptyReply(text, t0) {
    return { id: 'e' + Date.now().toString(36), text, paragraphs: [text], sources: [], steps: [], confidence: 0, intent: { key: 'unknown', label: 'Không rõ ý định', score: 0 }, inherited: false, ms: Date.now() - t0, quality: 0, canceled: false, cacheHit: false, fixes: [] };
  }

  return {
    version: ENGINE_VERSION,
    init, setConfig, processMessage,
    getContextState(id = 'main') {
      const c = contexts.get(id);
      return c ? { turn: c.turn, focus: c.lastFocus?.subject || null, historyLen: c.history.length } : { turn: 0, focus: null, historyLen: 0 };
    },
    resetContext,
    kbOverview, listEntries, updateEntry, deleteEntry, deleteMany, clearAllKnowledge,
    addTextKnowledge, addQAPairs, addRule, applyCorrectionText: applyCorrection, importData,
    scanDuplicates, scanConflicts,
    exportData, importBackup,
    absorptionTest, getStats, resetStats,
    engineInfo() {
      return {
        version: ENGINE_VERSION,
        entries: store.size,
        indexTokens: indexer.inverted.size,
        lexiconSize: undefined, // được UI tự đếm riêng
        contexts: contexts.size,
        cacheSize: cache.size,
      };
    },
    _store: store, _indexer: indexer,
  };
}
