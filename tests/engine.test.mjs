// ============================================================
// KIỂM THỬ BỘ NÃO AI (chạy bằng Node, không cần trình duyệt)
//   node tests/engine.test.mjs
// Chạy các tình huống thật: hiểu không dấu, teencode, ngữ cảnh,
// dạy kiến thức dùng ngay, suy luận bắc cầu, mâu thuẫn, sửa thông
// tin, cache, tham số có tác động thật...
// ============================================================

import { createEngine } from '../js/engine/ai-core.js';
import { MemoryAdapter } from '../js/engine/knowledge/store.js';
import { DEFAULT_CONFIG } from '../js/engine/config/params.js';
import { runEvaluation } from '../js/engine/evaluation/evaluator.js';
import { stripDiacritics } from '../js/engine/util/text-utils.js';

const cfg = { ...DEFAULT_CONFIG };
let engine;
let passed = 0, failed = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log(`  FAIL  ${name} ${extra}`); }
}

const K = (s) => stripDiacritics(String(s || '').toLowerCase());

async function main() {
  console.log('== Khởi tạo engine (bộ nhớ, cấu hình mặc định) ==');
  engine = createEngine({ adapter: new MemoryAdapter() });
  const initRes = await engine.init(cfg);
  console.log(`   seed entries: ${initRes.entries}`);

  // ---------- 1. Câu hỏi có dấu ----------
  let r = await engine.processMessage('Thủ đô của Việt Nam là gì?', { contextId: 't1' });
  check('Trả lời thủ đô = Hà Nội', K(r.text).includes('ha noi'), r.text);
  check('Ý định question_what', r.intent.key === 'question_what', r.intent.key);
  check('Có nguồn tri thức', r.sources.length >= 1);

  // ---------- 2. Không dấu + teencode ----------
  r = await engine.processMessage('thu do viet nam la gi', { contextId: 't2' });
  check('Câu không dấu vẫn hiểu', K(r.text).includes('ha noi'), r.text);

  r = await engine.processMessage('viet nam co bn dan?', { contextId: 't2' });
  check('Teencode "bn" -> bao nhiêu', K(r.text).includes('100'), r.text);
  check('Ghi nhận fixes teencode', r.fixes.length >= 1, JSON.stringify(r.fixes));

  // ---------- 3. Ngữ cảnh ----------
  await engine.processMessage('Thủ đô của Việt Nam là gì?', { contextId: 't3' });
  r = await engine.processMessage('Dân số bao nhiêu?', { contextId: 't3' });
  check('Kế thừa chủ thể Hà Nội', K(r.text).includes('ha noi'), r.text);
  check('Trả dân số Hà Nội 8,5 triệu', K(r.text).includes('8,5'), r.text);
  check('Đánh dấu inherited', r.inherited === true);

  await engine.processMessage('Thủ đô của Pháp là gì?', { contextId: 't3' });
  r = await engine.processMessage('Còn thủ đô của Nhật Bản?', { contextId: 't3' });
  check('Chuyển chủ thể mới rõ ràng vẫn đúng', K(r.text).includes('tokyo'), r.text);

  // ---------- 4. Suy luận bắc cầu ----------
  r = await engine.processMessage('Hà Nội thuộc châu lục nào?', { contextId: 't4' });
  check('Suy luận 2 nhúp -> châu Á', K(r.text).includes('chau a'), r.text);
  check('Có bước suy luận TRANSITIVE', r.steps.some((s) => s.type === 'TRANSITIVE'));

  r = await engine.processMessage('Paris thuộc châu lục nào?', { contextId: 't4' });
  check('Paris -> Pháp -> châu Âu', K(r.text).includes('chau au'), r.text);

  // ---------- 5. Tra cứu trực tiếp ----------
  r = await engine.processMessage('Dân số Việt Nam bao nhiêu?', { contextId: 't5' });
  check('Dân số Việt Nam ~100 triệu', K(r.text).includes('100'), r.text);
  check('Bước DIRECT có mặt', r.steps.some((s) => s.type === 'DIRECT'));
  check('Chất lượng suy luận > 60', r.quality > 60, `quality=${r.quality}`);
  check('Độ tin cậy > 0.5', r.confidence > 0.5, `conf=${r.confidence}`);

  // ---------- 6. Không biết thì nói không biết ----------
  r = await engine.processMessage('Giá vàng hôm nay bao nhiêu?', { contextId: 't6' });
  check('Thừa nhận chưa có dữ liệu', /chưa|không tìm thấy|không đủ/i.test(r.text), r.text);
  check('Đánh dấu unknown', r.unknown === true);

  // ---------- 7. Dạy kiến thức -> dùng ngay ----------
  r = await engine.processMessage('Ghi nhớ: sông Cầu chảy qua tỉnh Thái Nguyên', { contextId: 't7' });
  check('Xác nhận đã ghi nhớ', /ghi nhớ/i.test(r.text), r.text);
  r = await engine.processMessage('Sông Cầu chảy qua đâu?', { contextId: 't7' });
  check('Dùng kiến thức vừa dạy', K(r.text).includes('thai nguyen'), r.text);

  // dạy QA
  const qaRes = await engine.addQAPairs([{ q: 'Trí Việt chạy ở đâu?', a: 'Trí Việt chạy ngay trong trình duyệt của bạn.' }], { topic: 'Test' });
  check('Thêm cặp hỏi-đáp thành công', qaRes.added.length === 1);
  r = await engine.processMessage('Trí Việt chạy ở đâu?', { contextId: 't7' });
  check('Trả lời theo cặp QA đã dạy', K(r.text).includes('trinh duyet'), r.text);

  // dạy quy tắc
  const ruleRes = await engine.addRule({ match: { kind: 'contains', value: 'bầu trời màu gì' }, action: 'answer', content: 'Theo quy tắc bạn dạy: bầu trời nhìn bằng mắt thường thường có màu xanh dương vào ngày nắng.' }, { source: 'user' });
  check('Thêm quy tắc thành công', !!ruleRes.added);
  r = await engine.processMessage('Bầu trời màu gì?', { contextId: 't7' });
  check('Quy tắc có tác dụng thật', K(r.text).includes(K('quy tắc')), r.text);

  // ---------- 8. Trùng lặp & mâu thuẫn ----------
  const dup = await engine.addTextKnowledge('Ghi nhớ: sông Cầu chảy qua tỉnh Thái Nguyên', { topic: 'Test' });
  check('Phát hiện trùng lặp', dup.added.length === 0 && dup.duplicateSkipped.length === 1);

  const conflict = await engine.addTextKnowledge('Ghi nhớ: dân số Hà Nội là 2 triệu người', { topic: 'Test' });
  check('Phát hiện mâu thuẫn dữ kiện', conflict.conflicts.length >= 1, JSON.stringify(conflict.conflicts.map((c) => c.a.object + ' vs ' + c.b.object)));
  r = await engine.processMessage('Dân số Hà Nội là bao nhiêu?', { contextId: 't8' });
  check('Trả lời có nhắc mâu thuẫn', /mâu thuẫn|chưa đồng nhất/i.test(r.text), r.text);
  // dọn dữ kiện test
  for (const e of conflict.added) await engine.deleteEntry(e.id);

  // ---------- 9. Sửa thông tin ----------
  r = await engine.processMessage('Sai rồi, dân số Hà Nội là khoảng 8,7 triệu người', { contextId: 't9' });
  check('Nhận đính chính', /cập nhật/i.test(r.text), r.text);
  r = await engine.processMessage('Dân số Hà Nội là bao nhiêu?', { contextId: 't9' });
  check('Trả lời theo số đã sửa (8,7)', K(r.text).includes('8,7'), r.text);
  // trả lại như cũ
  await engine.processMessage('Sai rồi, dân số Hà Nội là khoảng 8,5 triệu người', { contextId: 't9' });

  // ---------- 10. Cache có tác động ----------
  const before = engine.getStats();
  await engine.processMessage('Trái Đất quay quanh gì?', { contextId: 't10' });
  const firstMs = engine.getStats().recent[0].ms;
  const second = await engine.processMessage('Trái Đất quay quanh gì?', { contextId: 't10' });
  check('Cache hit ở lần 2', second.cacheHit === true);
  check('Lần 2 nhanh hơn lần 1', second.ms <= Math.max(firstMs, 1), `${second.ms}ms vs ${firstMs}ms`);

  // ---------- 11. Tham số có tác động thật ----------
  // a) cacheSize=0 -> không còn cache hit
  engine.setConfig({ ...cfg, cacheSize: 0 });
  await engine.processMessage('Trái Đất quay quanh gì?', { contextId: 't11a' });
  const noCache = await engine.processMessage('Trái Đất quay quanh gì?', { contextId: 't11a' });
  check('cacheSize=0 -> không cache hit', noCache.cacheHit === false);
  engine.setConfig({ ...cfg });
  const withCache = await engine.processMessage('Trái Đất quay quanh gì?', { contextId: 't11a2' });
  const withCache2 = await engine.processMessage('Trái Đất quay quanh gì?', { contextId: 't11a2' });
  check('cacheSize mặc định -> cache hit', withCache2.cacheHit === true);

  // b) inferenceStrength off -> không suy luận bắc cầu
  engine.setConfig({ ...cfg, inferenceStrength: 'off' });
  r = await engine.processMessage('Hà Nội thuộc châu lục nào?', { contextId: 't11b' });
  check('Tắt suy luận -> unknown', r.unknown === true, r.text);
  engine.setConfig({ ...cfg, depth: 1 });
  r = await engine.processMessage('Hà Nội thuộc châu lục nào?', { contextId: 't11b2' });
  check('Suy luận depth 1 không tới được châu Á', r.unknown === true, r.text);
  engine.setConfig({ ...cfg });

  // c) maxSentences tác động độ dài
  engine.setConfig({ ...cfg, maxSentences: 1, multiFact: true });
  r = await engine.processMessage('Hà Nội như thế nào?', { contextId: 't11c' });
  check('maxSentences=1 -> trả lời ngắn', r.text.split('\n').length <= 2, r.text);
  engine.setConfig({ ...cfg });

  // ---------- 12. Xuất / nhập bản sao lưu ----------
  const backup = engine.exportData();
  check('Bản sao lưu có entries', backup.entries.length > 50, String(backup.entries.length));
  const engine2 = createEngine({ adapter: new MemoryAdapter() });
  await engine2.init({ ...DEFAULT_CONFIG, memoryLimit: 3000 });
  await engine2.importBackup(JSON.parse(JSON.stringify(backup)));
  const r2 = await engine2.processMessage('Thủ đô của Việt Nam là gì?', { contextId: 'x' });
  check('Nhập sao lưu -> hoạt động ngay', K(r2.text).includes('ha noi'), r2.text);

  // ---------- 13. Bộ đánh giá tự chạy thật ----------
  console.log('\n== Chạy bộ tự đánh giá (44 mục) ==');
  const evalRes = await runEvaluation(engine, { customTests: [] });
  console.log(`   Tổng: ${evalRes.overall}% | thời gian: ${evalRes.totalMs}ms`);
  for (const [k, d] of Object.entries(evalRes.dims)) {
    console.log(`   ${k}: ${d.passed}/${d.total} (${d.score}%)`);
  }
  check('Bộ đánh giá chạy được và có kết quả', evalRes.items.length >= 30, String(evalRes.items.length));
  check('Điểm tổng >= 60%', evalRes.overall >= 60, `${evalRes.overall}%`);
  // in các mục rớt để chẩn đoán
  const bad = evalRes.items.filter((i) => !i.pass);
  for (const b of bad) {
    console.log(`   RỚT ${b.id}: ${b.failures?.join(' | ')}`);
    if (b.turns?.length) console.log(`      Đáp án: ${b.turns[b.turns.length - 1].answer?.slice(0, 160)}`);
  }
  check('Không rớt mục nào ở "Tránh bịa đặt"', bad.filter((b) => b.dim === 'no_fabrication').length === 0);
  check('Không rớt mục nào ở "Nhận biết thiếu thông tin"', bad.filter((b) => b.dim === 'missing_info').length === 0);
  // dọn dữ kiện test còn sót
  const idsNow = new Set([...engine._store.entries.keys()]);
  void idsNow;

  console.log(`\n===================== KẾT QUẢ: ${passed} PASS / ${failed} FAIL =====================`);
  if (failures.length) {
    console.log('Các lỗi:');
    for (const f of failures) console.log('  - ' + f);
    process.exit(1);
  }
}

main().catch((e) => { console.error('LỖI CHẠY TEST:', e); process.exit(1); });
