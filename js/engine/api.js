// ============================================================
// API LỚP DỊCH VỤ - dùng chung cho Web Worker và luồng chính (fallback)
// Đây là "hợp đồng" gọi hàm giữa UI và bộ não. Mọi phương thức trả
// về dữ liệu POJO (an toàn postMessage).
// ============================================================

import { createEngine } from './ai-core.js';
import { runEvaluation } from './evaluation/evaluator.js';
import { PRESETS } from './config/params.js';
import { MemoryAdapter } from './knowledge/store.js';
import { IndexedDBAdapter } from '../storage/idb.js';
import { normalizeInput } from './nlp/normalizer.js';
import { tokenize } from './nlp/tokenizer.js';
import { lexiconSize } from './nlp/tokenizer.js';

export async function createEngineAPI() {
  let engine = null;
  let currentConfig = null;

  const withEngine = (fn) => async (...args) => {
    if (!engine) throw new Error('Engine chưa khởi tạo. Hãy gọi init trước.');
    return fn(...args);
  };

  const api = {
    async init({ config }) {
      currentConfig = config;
      let adapter = new MemoryAdapter();
      let persistent = false;
      try {
        adapter = new IndexedDBAdapter();
        await adapter.init();
        persistent = true;
      } catch (e) {
        // IndexedDB lỗi (chế độ riêng tư...) -> dùng RAM, dữ liệu mất khi tắt trang
        adapter = new MemoryAdapter();
        persistent = false;
      }
      engine = createEngine({ adapter });
      const res = await engine.init(config);
      return { ...res, persistent, engineVersion: engine.version };
    },

    async setConfig({ config }) {
      currentConfig = config;
      engine.setConfig(config);
      return true;
    },

    processMessage: async ({ text, contextId }) => engine.processMessage(text, { contextId: contextId || 'main' }),

    cancel: async () => { /* worker-mode: hủy qua channel riêng */ return true; },

    kbOverview: withEngine(() => engine.kbOverview()),

    listEntries: withEngine((opts) => engine.listEntries(opts)),

    addTextKnowledge: withEngine(({ text, topic }) => engine.addTextKnowledge(text, { topic, source: 'user' })),
    addQAPairs: withEngine(({ pairs, topic }) => engine.addQAPairs(pairs, { topic, source: 'user' })),
    addRule: withEngine(({ rule }) => engine.addRule(rule)),
    importData: withEngine(({ kind, text, topic }) => engine.importData(kind, text, { topic, source: 'import' })),
    updateEntry: withEngine(({ id, patch }) => engine.updateEntry(id, patch)),
    deleteEntry: withEngine(({ id }) => engine.deleteEntry(id)),
    deleteMany: withEngine(({ ids }) => engine.deleteMany(ids)),
    clearAllKnowledge: withEngine(() => engine.clearAllKnowledge()),

    scanDuplicates: withEngine(() => engine.scanDuplicates()),
    scanConflicts: withEngine(() => engine.scanConflicts()),

    exportData: withEngine(() => engine.exportData()),
    importBackup: withEngine(({ data }) => engine.importBackup(data)),

    absorptionTest: withEngine(({ question }) => engine.absorptionTest(question)),

    getStats: withEngine(() => engine.getStats()),
    resetStats: withEngine(() => engine.resetStats()),
    getContextState: withEngine(({ contextId }) => engine.getContextState(contextId || 'main')),

    runEvaluation: async ({ customTests, onProgress }) => {
      return runEvaluation(engine, { runId: 'r' + Date.now(), customTests: customTests || [], progressCb: onProgress || null });
    },

    /** Tối ưu tự động: chạy benchmark thật với từng preset, chọn phương án tốt nhất */
    optimize: withEngine(async () => {
      const benchQueries = [
        'Thủ đô của Việt Nam là gì?',
        'Dân số Việt Nam bao nhiêu?',
        'Hà Nội thuộc châu lục nào?',
        'Nước sôi ở nhiệt độ bao nhiêu?',
        'Thủ đô của Pháp là gì?',
        'Trái Đất quay quanh gì?',
        'tieng viet viet bang chu gi',
        'Giá vàng hôm nay bao nhiêu?',
        'Hà Nội có dân số bao nhiêu?',
        'Sông Mekong được gọi là gì ở Việt Nam?',
      ];
      const originalConfig = { ...currentConfig };
      const results = [];
      for (const presetName of ['fast', 'balanced', 'quality']) {
        const preset = PRESETS[presetName];
        const trialConfig = { ...originalConfig, ...preset.values };
        engine.setConfig(trialConfig);
        engine.resetContext('bench');
        const t0 = performanceNow();
        let confSum = 0, unknownOk = 0;
        const ctxId = 'bench-' + presetName;
        for (const q of benchQueries) {
          const r = await engine.processMessage(q, { contextId: ctxId });
          confSum += r.confidence;
          // câu hỏi "giá vàng" phải trả lời unknown mới đúng
          if (/gia vang/.test(q.toLowerCase()) && r.unknown) unknownOk++;
        }
        const ms = performanceNow() - t0;
        const avgConf = confSum / benchQueries.length;
        const speedScore = Math.max(0, 1 - ms / (benchQueries.length * 1500)); // mục tiêu < 1.5s/câu
        const score = Math.round((0.55 * avgConf + 0.45 * speedScore) * 1000) / 10;
        results.push({ preset: presetName, name: preset.name, desc: preset.desc, ms: Math.round(ms), avgConfidence: Math.round(avgConf * 100), unknownOk, score });
        engine.resetContext(ctxId);
      }
      // chọn preset điểm cao nhất
      results.sort((a, b) => b.score - a.score);
      const best = results[0];
      engine.setConfig({ ...originalConfig, ...PRESETS[best.preset].values });
      currentConfig = { ...originalConfig, ...PRESETS[best.preset].values };
      return { results, best: best.preset, appliedConfig: currentConfig };
    }),

    /** Kiểm tra cấu hình: thử 3 câu hỏi nhỏ đảm bảo pipeline chạy không lỗi */
    validateConfig: withEngine(async () => {
      const probes = ['chào bạn', 'Thủ đô Việt Nam là gì?', 'kho kiến thức có gì'];
      const results = [];
      for (const p of probes) {
        try {
          const r = await engine.processMessage(p, { contextId: 'validate' });
          results.push({ probe: p, ok: !!r.text, ms: r.ms });
        } catch (e) {
          results.push({ probe: p, ok: false, ms: 0, error: e.message });
        }
      }
      engine.resetContext('validate');
      return { ok: results.every((r) => r.ok), results };
    }),

    /** Thông tin hệ thống cho tab "Hệ thống" */
    systemInfo: withEngine(() => {
      const info = engine.engineInfo();
      return {
        ...info,
        lexiconSize: lexiconSize(),
        persistentAdapter: (engine._store.adapter?.constructor?.name) || 'MemoryAdapter',
        runtime: typeof Worker !== 'undefined' ? (typeof SharedArrayBuffer !== 'undefined' ? 'worker+sab' : 'worker') : 'main',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      };
    }),

    /** Đo dung lượng lưu trữ trình duyệt */
    storageEstimate: async () => {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        try { return await navigator.storage.estimate(); } catch { return null; }
      }
      return null;
    },

    /** Chuẩn hóa thử (dùng cho tab cấu hình để thấy tham số NLP tác động) */
    previewNormalization: withEngine(({ text }) => {
      const nlpCfg = {};
      for (const k of ['fuzzyThreshold', 'intentThreshold', 'spellingSensitivity', 'abbreviationHandling', 'wordMatchThreshold']) nlpCfg[k] = currentConfig[k];
      const norm = normalizeInput(text, nlpCfg);
      const tokens = tokenize(norm.stripped);
      return { raw: norm.raw, clean: norm.clean, stripped: norm.stripped, teencoded: norm.teencoded, fixes: norm.fixes, tokens };
    }),
  };

  function performanceNow() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  return api;
}
