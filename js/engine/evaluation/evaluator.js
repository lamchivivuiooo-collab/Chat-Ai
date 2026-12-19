// ============================================================
// EVALUATOR - CHẠY BỘ KIỂM TRA THẬT QUA PIPELINE
// Mỗi mục test: tạo ngữ cảnh riêng, áp setup (dạy thật), chạy các
// lượt hỏi, chấm điều kiện, rồi DỌN DẶP toàn bộ kiến thức thêm vào
// trong quá trình test để không ô nhiễm kho tri thức của người dùng.
// ============================================================

import { answerKey } from '../util/text-utils.js';
import { DIMENSIONS, TEST_ITEMS, mergeCustomTests } from './test-suite.js';

const RUNNING = { value: false };

export function isEvaluationRunning() { return RUNNING.value; }

/**
 * Chạy toàn bộ bộ test.
 * @param {object} engine - engine đã init
 * @param {{runId, customTests, progressCb}} opts
 */
export async function runEvaluation(engine, { runId = 'r' + Date.now(), customTests = [], progressCb = null } = {}) {
  if (RUNNING.value) throw new Error('Đã có một lượt kiểm tra đang chạy.');
  RUNNING.value = true;
  const t0 = Date.now();
  const items = mergeCustomTests(customTests);

  // chốt bộ id tri thức trước khi test để dọn dẹp chính xác
  const idsBefore = new Set([...engine._store.entries.keys()]);

  const results = [];
  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let outcome;
      try {
        outcome = await runSingleItem(engine, item, runId);
      } catch (e) {
        outcome = { pass: false, turns: [], error: 'Lỗi khi chạy test: ' + e.message };
      }
      results.push({ id: item.id, dim: item.dim, prompt: item.prompt, ...outcome });

      // dọn dẹp: xóa mọi dữ kiện phát sinh trong test
      const idsAfter = new Set([...engine._store.entries.keys()]);
      const newIds = [...idsAfter].filter((id) => !idsBefore.has(id));
      if (newIds.length) await engine.deleteMany(newIds);

      if (progressCb) {
        progressCb({ done: i + 1, total: items.length, current: item.prompt, pass: outcome.pass });
        await sleep(0); // nhả luồng cho UI vẽ tiến trình
      }
    }
  } finally {
    RUNNING.value = false;
    // bất kỳ rác nào sót lại cũng dọn
    const idsAfter = new Set([...engine._store.entries.keys()]);
    const newIds = [...idsAfter].filter((id) => !idsBefore.has(id));
    if (newIds.length) await engine.deleteMany(newIds);
  }

  // tổng hợp điểm theo chiều
  const dims = {};
  for (const d of DIMENSIONS) {
    const its = results.filter((r) => r.dim === d.key);
    dims[d.key] = { label: d.label, desc: d.desc, total: its.length, passed: its.filter((r) => r.pass).length, score: its.length ? Math.round((its.filter((r) => r.pass).length / its.length) * 100) : 0 };
  }
  const totalPassed = results.filter((r) => r.pass).length;
  return {
    runId,
    timestamp: Date.now(),
    totalMs: Date.now() - t0,
    overall: results.length ? Math.round((totalPassed / results.length) * 100) : 0,
    dims,
    items: results,
  };
}

async function runSingleItem(engine, item, runId) {
  // các mục cùng NHÓM (ctx1a/ctx1b...) dùng chung một ngữ cảnh hội thoại
  const group = item.group || item.id;
  const ctxId = 'eval:' + runId + ':' + group;
  if (!item.group || item.id === item.group || /a$/.test(item.id)) engine.resetContext(ctxId);
  const turns = [];

  // setup: dạy thật bằng API huấn luyện
  if (item.setup?.teachText) {
    await engine.addTextKnowledge(item.setup.teachText, { topic: 'Test tạm thời', source: 'user' });
  }
  if (item.setup?.teachQA) {
    await engine.addQAPairs(item.setup.teachQA, { topic: 'Test tạm thời', source: 'user' });
  }

  let lastIntent = null, lastConfidence = 0, lastUnknown = false;
  const prompts = Array.isArray(item.prompt) ? item.prompt : [item.prompt];
  for (const p of prompts) {
    const reply = await engine.processMessage(p, { contextId: ctxId });
    lastIntent = reply.intent?.key;
    lastConfidence = reply.confidence;
    lastUnknown = !!reply.unknown;
    turns.push({ prompt: p, answer: reply.text, confidence: reply.confidence, intent: reply.intent?.key, ms: reply.ms });
  }

  const lastAnswer = turns[turns.length - 1]?.answer || '';
  const key = answerKey(lastAnswer);

  let pass = true;
  const failures = [];
  const chk = item.check || {};

  if (chk.unknown && !lastUnknown) { pass = false; failures.push('Câu hỏi không có dữ kiện nhưng AI không đánh dấu "không biết".'); }
  if (!chk.unknown && lastUnknown && !chk.containsAny && !chk.containsAll) { /* vẫn cho phép fail nếu không có nội dung */ }

  if (chk.containsAll) {
    for (const s of chk.containsAll) {
      if (!key.includes(answerKey(s))) { pass = false; failures.push(`Thiếu nội dung bắt buộc: "${s}".`); }
    }
  }
  if (chk.containsAny) {
    const hit = chk.containsAny.some((s) => key.includes(answerKey(s)));
    if (!hit) { pass = false; failures.push(`Không chứa bất kỳ nội dung mong đợi nào: ${chk.containsAny.map((s) => `"${s}"`).join(', ')}.`); }
  }
  if (chk.notContains) {
    for (const s of chk.notContains) {
      if (key.includes(answerKey(s))) { pass = false; failures.push(`Xuất hiện nội dung bị cấm (có thể là bịa đặt): "${s}".`); }
    }
  }
  if (chk.intent && lastIntent !== chk.intent) {
    // riêng mục có notContains/unknown thì intent không bắt buộc
    if (!chk.unknown) { pass = false; failures.push(`Sai ý định: kỳ vọng "${chk.intent}", thực tế "${lastIntent}".`); }
  }
  if (chk.minConfidence && lastConfidence < chk.minConfidence) {
    pass = false; failures.push(`Độ tin cậy ${Math.round(lastConfidence * 100)}% thấp hơn ngưỡng ${Math.round(chk.minConfidence * 100)}%.`);
  }

  return { pass, failures, turns, answer: lastAnswer, intent: lastIntent, confidence: lastConfidence };
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
