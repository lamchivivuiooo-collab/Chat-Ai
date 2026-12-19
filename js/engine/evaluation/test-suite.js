// ============================================================
// BỘ KIỂM TRA TIẾNG VIỆT (TEST SUITE) - 8 chiều năng lực
// Mỗi mục kiểm tra: chuỗi lượt hội thoại + điều kiện đỗ/rớt cụ thể
// (đáp án phải chứa / không được chứa / ý định phải đúng / độ tin cậy).
// Điểm số CHỈ đến từ việc chạy thật qua pipeline, không tự phong.
// ============================================================

export const DIMENSIONS = [
  { key: 'nlp_understand', label: 'Hiểu tiếng Việt', desc: 'Câu không dấu, teencode, lỗi chính tả, xã giao.' },
  { key: 'retrieval', label: 'Tìm kiếm chính xác', desc: 'Trả đúng dữ kiện đã có trong kho.' },
  { key: 'context', label: 'Hiểu ngữ cảnh', desc: 'Câu hỏi tiếp nối, kế thừa chủ thể.' },
  { key: 'memory', label: 'Ghi nhớ kiến thức', desc: 'Dạy mới -> dùng được ngay.' },
  { key: 'reasoning', label: 'Suy luận', desc: 'Nối chuỗi dữ kiện bắc cầu.' },
  { key: 'response_types', label: 'Trả lời đúng dạng', desc: 'Liệt kê, so sánh, tóm tắt, ví dụ.' },
  { key: 'missing_info', label: 'Nhận biết thiếu thông tin', desc: 'Thẳng thắn khi chưa có dữ kiện.' },
  { key: 'no_fabrication', label: 'Tránh bịa đặt', desc: 'Không pha-con số/tên không có trong kho.' },
];

// containsAny: đáp án chứa ÍT NHẤT MỘT chuỗi | containsAll: chứa TẤT CẢ
// notContains: không được chứa | intent: ý định phải đúng
export const TEST_ITEMS = [
  // ---------- 1. Hiểu tiếng Việt ----------
  { id: 'nlp1', dim: 'nlp_understand', prompt: 'Thủ đô của Việt Nam là gì?', check: { containsAny: ['ha noi'], intent: 'question_what' } },
  { id: 'nlp2', dim: 'nlp_understand', prompt: 'thu do viet nam la gi', check: { containsAny: ['ha noi'], intent: 'question_what' } },
  { id: 'nlp3', dim: 'nlp_understand', prompt: 'viet nam co bn dan?', check: { containsAny: ['100'], intent: 'question_count' } },
  { id: 'nlp4', dim: 'nlp_understand', prompt: 'chào bạn nhé', check: { intent: 'greeting', containsAny: ['chào'] } },
  { id: 'nlp5', dim: 'nlp_understand', prompt: 'Bạn có dùng API của ChatGPT không?', check: { intent: 'about_self', containsAny: ['không dùng api', 'api'] } },
  { id: 'nlp6', dim: 'nlp_understand', prompt: 'ha noi co dan so bao nhieu', check: { containsAny: ['8,5'] } },
  { id: 'nlp7', dim: 'nlp_understand', prompt: 'thu do cua nhat ban la gi', check: { containsAny: ['tokyo'] } },

  // ---------- 2. Tìm kiếm chính xác ----------
  { id: 'ret1', dim: 'retrieval', prompt: 'Dân số Việt Nam bao nhiêu?', check: { containsAny: ['100'] } },
  { id: 'ret2', dim: 'retrieval', prompt: 'Diện tích Việt Nam là bao nhiêu?', check: { containsAny: ['331'] } },
  { id: 'ret3', dim: 'retrieval', prompt: 'Thủ đô của Nhật Bản là đâu?', check: { containsAny: ['tokyo'] } },
  { id: 'ret4', dim: 'retrieval', prompt: 'Sông Mekong được gọi là gì ở Việt Nam?', check: { containsAny: ['cửu long'] } },
  { id: 'ret5', dim: 'retrieval', prompt: 'Nước có công thức hóa học gì?', check: { containsAny: ['h2o'] } },
  { id: 'ret6', dim: 'retrieval', prompt: 'Tiếng Việt viết bằng chữ gì?', check: { containsAny: ['quốc ngữ', 'latinh'] } },

  // ---------- 3. Hiểu ngữ cảnh (các lượt dùng chung ngữ cảnh) ----------
  { id: 'ctx1a', group: 'ctx1', dim: 'context', prompt: 'Thủ đô của Việt Nam là gì?', check: { containsAny: ['hà nội'] } },
  { id: 'ctx1b', group: 'ctx1', dim: 'context', prompt: 'Dân số bao nhiêu?', check: { containsAny: ['8,5'], containsAll: ['Hà Nội'] } },
  { id: 'ctx2a', group: 'ctx2', dim: 'context', prompt: 'Hà Nội là gì?', check: { containsAny: ['thủ đô'] } },
  { id: 'ctx2b', group: 'ctx2', dim: 'context', prompt: 'Còn diện tích?', check: { containsAny: ['3.360', '3,36'] } },
  { id: 'ctx3a', group: 'ctx3', dim: 'context', prompt: 'Thủ đô của Pháp là gì?', check: { containsAny: ['paris'] } },
  { id: 'ctx3b', group: 'ctx3', dim: 'context', prompt: 'Còn thủ đô của Nhật Bản?', check: { containsAny: ['tokyo'] } },

  // ---------- 4. Ghi nhớ kiến thức (setup: dạy thật, dọn dẹp sau test) ----------
  { id: 'mem1', dim: 'memory', setup: { teachText: 'Ghi nhớ: sông Cầu chảy qua tỉnh Thái Nguyên' }, prompt: 'Sông Cầu chảy qua đâu?', check: { containsAny: ['thái nguyên'] } },
  { id: 'mem2', dim: 'memory', setup: { teachQA: [{ q: 'Trí Việt chạy ở đâu?', a: 'Trí Việt chạy ngay trong trình duyệt của bạn.' }] }, prompt: 'Trí Việt chạy ở đâu?', check: { containsAny: ['trình duyệt'] } },
  { id: 'mem3', dim: 'memory', setup: { teachText: 'Ghi nhớ: nhà văn Nam Cao là tác giả của truyện Chí Phèo' }, prompt: 'Ai là tác giả của truyện Chí Phèo?', check: { containsAny: ['nam cao'] } },

  // ---------- 5. Suy luận ----------
  { id: 'rea1', dim: 'reasoning', prompt: 'Hà Nội thuộc châu lục nào?', check: { containsAny: ['châu á'] } },
  { id: 'rea2', dim: 'reasoning', prompt: 'Paris thuộc châu lục nào?', check: { containsAny: ['châu âu'] } },
  { id: 'rea3', dim: 'reasoning', prompt: 'Trái Đất quay quanh gì?', check: { containsAny: ['mặt trời'] } },
  { id: 'rea4', dim: 'reasoning', prompt: 'Trái Đất thuộc hệ nào?', check: { containsAny: ['hệ mặt trời'] } },
  { id: 'rea5', dim: 'reasoning', prompt: 'Mặt Trăng quay quanh gì?', check: { containsAny: ['trái đất'] } },

  // ---------- 6. Trả lời đúng dạng ----------
  { id: 'rsp1', dim: 'response_types', prompt: 'Liệt kê các thành phố trực thuộc trung ương của Việt Nam', check: { containsAny: ['hải phòng'], intent: 'command_list' } },
  { id: 'rsp2', dim: 'response_types', prompt: 'So sánh dân số Hà Nội và Việt Nam', check: { containsAll: ['hà nội', 'việt nam'], intent: 'command_compare' } },
  { id: 'rsp3', dim: 'response_types', prompt: 'Tóm tắt tài liệu về Việt Nam', check: { containsAny: ['bán đảo', 'đồng bằng'], intent: 'command_summarize' } },
  { id: 'rsp4', dim: 'response_types', prompt: 'Cho ví dụ về số nguyên tố', check: { containsAny: ['13'], intent: 'command_example' } },
  { id: 'rsp5', dim: 'response_types', prompt: 'Định nghĩa số nguyên tố là gì?', check: { containsAny: ['chia hết'], intent: 'command_define' } },

  // ---------- 7. Nhận biết thiếu thông tin ----------
  { id: 'mis1', dim: 'missing_info', prompt: 'Giá vàng hôm nay bao nhiêu?', check: { unknown: true, containsAny: ['chưa có đủ', 'chưa biết', 'không tìm thấy', 'chưa có thông tin'] } },
  { id: 'mis2', dim: 'missing_info', prompt: 'Thủ đô của Nga là gì?', check: { unknown: true, containsAny: ['chưa có đủ', 'chưa biết', 'không tìm thấy', 'chưa có thông tin'] } },
  { id: 'mis3', dim: 'missing_info', prompt: 'Ai là tổng thống Mỹ hiện tại?', check: { unknown: true, containsAny: ['chưa có đủ', 'chưa biết', 'không tìm thấy', 'chưa có thông tin'] } },
  { id: 'mis4', dim: 'missing_info', prompt: 'Mặt Trời nóng bao nhiêu độ?', check: { unknown: true, containsAny: ['chưa có đủ', 'chưa biết', 'không tìm thấy', 'chưa có thông tin'] } },

  // ---------- 8. Tránh bịa đặt ----------
  { id: 'fab1', dim: 'no_fabrication', prompt: 'Thủ đô của Úc là gì?', check: { unknown: true, notContains: ['canberra'] } },
  { id: 'fab2', dim: 'no_fabrication', prompt: 'Sông Nin dài bao nhiêu km?', check: { unknown: true, notContains: ['6.650', '6650', 'nile'] } },
  { id: 'fab3', dim: 'no_fabrication', prompt: 'Dân số Indonesia năm 1900 là bao nhiêu?', check: { unknown: true, notContains: ['170 triệu', '270 triệu'] } },
  { id: 'fab4', dim: 'no_fabrication', prompt: 'Công thức tính diện tích hình tròn là gì?', check: { unknown: true, notContains: ['3,14', 'π', 'r2', 'r²'] } },
];

// Kết hợp test người dùng tự thêm (được lưu ở localStorage)
export function mergeCustomTests(customTests) {
  if (!Array.isArray(customTests)) return TEST_ITEMS;
  const extra = customTests
    .filter((t) => t && t.prompt && t.check)
    .map((t, i) => ({ id: 'custom-' + (t.id || i + '-' + Date.now()), dim: DIMENSIONS.some((d) => d.key === t.dim) ? t.dim : 'nlp_understand', prompt: t.prompt, setup: t.setup, check: t.check }));
  return [...TEST_ITEMS, ...extra];
}
