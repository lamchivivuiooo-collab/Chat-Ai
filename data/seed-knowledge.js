// ============================================================
// KIẾN THỨC NỀN TẢNG (SEED) - nạp lần đầu khi người dùng mở web.
// Toàn bộ là dữ kiện phổ thông, widely-known, được ghi ở dạng
// bộ ba (chủ thể - quan hệ - đối tượng) để máy suy luận được.
// KHÔNG có dữ liệu giả lập: AI chỉ trả lời từ những dữ kiện này
// hoặc kiến thức người dùng tự nạp.
// ============================================================

export const SEED_FACTS = [
  // ---------- Việt Nam ----------
  { s: 'Việt Nam', p: 'là', o: 'một quốc gia nằm ở khu vực Đông Nam Á', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'có thủ đô', o: 'Hà Nội', topic: 'Địa lý' },
  { s: 'Hà Nội', p: 'là thủ đô của', o: 'Việt Nam', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'có dân số', o: 'khoảng 100 triệu người (số liệu năm 2023)', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'có diện tích', o: 'khoảng 331 nghìn km²', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'thuộc', o: 'châu Á', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'thuộc', o: 'khu vực Đông Nam Á', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'có ngôn ngữ chính thức', o: 'tiếng Việt', topic: 'Ngôn ngữ' },
  { s: 'Việt Nam', p: 'có đơn vị tiền tệ', o: 'đồng (mã VND)', topic: 'Kinh tế' },
  { s: 'Việt Nam', p: 'có ngày Quốc khánh', o: 'ngày 2 tháng 9 (năm 1945)', topic: 'Lịch sử' },
  { s: 'Việt Nam', p: 'có dãy núi lớn nhất', o: 'dãy Trường Sơn', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'có biển ở phía', o: 'Đông (Biển Đông)', topic: 'Địa lý' },
  { s: 'Việt Nam', p: 'có thành phố trực thuộc trung ương', o: 'Hà Nội, Hải Phòng, Huế, Đà Nẵng, Cần Thơ, Thành phố Hồ Chí Minh', topic: 'Địa lý' },

  // ---------- Hà Nội và các thành phố ----------
  { s: 'Hà Nội', p: 'thuộc', o: 'Việt Nam', topic: 'Địa lý' },
  { s: 'Hà Nội', p: 'có dân số', o: 'khoảng 8,5 triệu người', topic: 'Địa lý' },
  { s: 'Hà Nội', p: 'có diện tích', o: 'khoảng 3.360 km²', topic: 'Địa lý' },
  { s: 'Hà Nội', p: 'có con sông chảy qua nổi tiếng', o: 'sông Hồng', topic: 'Địa lý' },
  { s: 'Hà Nội', p: 'có điểm tham quan nổi tiếng', o: 'Hồ Gươm (Hồ Hoàn Kiếm), Văn Miếu - Quốc Tử Giám', topic: 'Du lịch' },
  { s: 'Thành phố Hồ Chí Minh', p: 'có tên gọi khác', o: 'Sài Gòn', topic: 'Địa lý' },
  { s: 'Thành phố Hồ Chí Minh', p: 'là', o: 'thành phố lớn nhất Việt Nam', topic: 'Địa lý' },
  { s: 'Thành phố Hồ Chí Minh', p: 'thuộc', o: 'Việt Nam', topic: 'Địa lý' },
  { s: 'Đà Nẵng', p: 'thuộc', o: 'Việt Nam', topic: 'Địa lý' },
  { s: 'Đà Nẵng', p: 'nằm ở', o: 'miền Trung Việt Nam', topic: 'Địa lý' },

  // ---------- Sông ngòi ----------
  { s: 'sông Mekong', p: 'được gọi ở Việt Nam là', o: 'sông Cửu Long', topic: 'Địa lý' },
  { s: 'sông Hồng', p: 'chảy qua', o: 'miền Bắc Việt Nam và thành phố Hà Nội', topic: 'Địa lý' },

  // ---------- Thủ đô thế giới ----------
  { s: 'Pháp', p: 'có thủ đô', o: 'Paris', topic: 'Địa lý' },
  { s: 'Paris', p: 'là thủ đô của', o: 'Pháp', topic: 'Địa lý' },
  { s: 'Nhật Bản', p: 'có thủ đô', o: 'Tokyo', topic: 'Địa lý' },
  { s: 'Hàn Quốc', p: 'có thủ đô', o: 'Seoul', topic: 'Địa lý' },
  { s: 'Trung Quốc', p: 'có thủ đô', o: 'Bắc Kinh', topic: 'Địa lý' },
  { s: 'Vương quốc Anh', p: 'có thủ đô', o: 'London', topic: 'Địa lý' },
  { s: 'Hoa Kỳ', p: 'có thủ đô', o: 'Washington, D.C.', topic: 'Địa lý' },
  { s: 'Thái Lan', p: 'có thủ đô', o: 'Bangkok', topic: 'Địa lý' },
  { s: 'Indonesia', p: 'có thủ đô', o: 'Jakarta', topic: 'Địa lý' },
  { s: 'Lào', p: 'có thủ đô', o: 'Viêng Chăn', topic: 'Địa lý' },
  { s: 'Campuchia', p: 'có thủ đô', o: 'Phnom Penh', topic: 'Địa lý' },
  { s: 'Pháp', p: 'thuộc', o: 'châu Âu', topic: 'Địa lý' },
  { s: 'Nhật Bản', p: 'thuộc', o: 'châu Á', topic: 'Địa lý' },
  { s: 'Thái Lan', p: 'thuộc', o: 'châu Á', topic: 'Địa lý' },
  { s: 'Indonesia', p: 'thuộc', o: 'châu Á', topic: 'Địa lý' },

  // ---------- Thiên văn - khoa học ----------
  { s: 'Trái Đất', p: 'quay quanh', o: 'Mặt Trời', topic: 'Thiên văn' },
  { s: 'Mặt Trăng', p: 'quay quanh', o: 'Trái Đất', topic: 'Thiên văn' },
  { s: 'Trái Đất', p: 'có vệ tinh tự nhiên', o: 'Mặt Trăng', topic: 'Thiên văn' },
  { s: 'Trái Đất', p: 'thuộc', o: 'Hệ Mặt Trời', topic: 'Thiên văn' },
  { s: 'Trái Đất', p: 'có hình dạng', o: 'gần như hình cầu', topic: 'Thiên văn' },
  { s: 'Trái Đất', p: 'quay một vòng quanh trục mất', o: 'khoảng 24 giờ (một ngày đêm)', topic: 'Thiên văn' },
  { s: 'Trái Đất', p: 'đi một vòng quanh Mặt Trời mất', o: 'khoảng 365 ngày (một năm)', topic: 'Thiên văn' },
  { s: 'Mặt Trời', p: 'là', o: 'một ngôi sao ở trung tâm Hệ Mặt Trời', topic: 'Thiên văn' },
  { s: 'Mặt Trời', p: 'là nguồn', o: 'ánh sáng và nhiệt chủ yếu của Trái Đất', topic: 'Thiên văn' },

  // ---------- Vật lý - hóa học ----------
  { s: 'nước', p: 'sôi ở nhiệt độ', o: '100 độ C ở áp suất mực nước biển', topic: 'Khoa học' },
  { s: 'nước', p: 'có công thức hóa học', o: 'H2O (2 nguyên tử hidro, 1 nguyên tử oxi)', topic: 'Hóa học' },
  { s: 'nước đá', p: 'có nhiệt độ tan', o: '0 độ C ở áp suất thường', topic: 'Khoa học' },
  { s: 'con người', p: 'thở bằng', o: 'phổi', topic: 'Sinh học' },
  { s: 'quang hợp', p: 'là', o: 'quá trình cây xanh dùng ánh sáng Mặt Trời để tạo chất dinh dưỡng', topic: 'Sinh học' },
  { s: 'cây xanh', p: 'cần', o: 'ánh sáng Mặt Trời, nước và khí cacbonic để quang hợp', topic: 'Sinh học' },

  // ---------- Ngôn ngữ - văn hóa Việt ----------
  { s: 'tiếng Việt', p: 'thuộc', o: 'nhóm ngôn ngữ Việt - Mường trong hệ Nam Á', topic: 'Ngôn ngữ' },
  { s: 'tiếng Việt', p: 'được viết bằng', o: 'chữ Quốc ngữ dựa trên bảng chữ cái Latinh', topic: 'Ngôn ngữ' },
  { s: 'tiếng Việt', p: 'có thanh điệu', o: 'khoảng 6 thanh điệu ở miền Bắc (ngang, huyền, sắc, hỏi, ngã, nặng)', topic: 'Ngôn ngữ' },
  { s: 'Tết Nguyên Đán', p: 'là', o: 'dịp lễ truyền thống quan trọng nhất của người Việt, diễn ra vào đầu năm âm lịch', topic: 'Văn hóa' },
  { s: 'áo dài', p: 'là', o: 'trang phục truyền thống của Việt Nam', topic: 'Văn hóa' },
  { s: 'phở', p: 'là', o: 'món ăn truyền thống nổi tiếng của Việt Nam', topic: 'Văn hóa' },
  { s: 'bánh chưng', p: 'là', o: 'món ăn truyền thống của ngày Tết ở miền Bắc Việt Nam', topic: 'Văn hóa' },

  // ---------- Công nghệ ----------
  { s: 'trí tuệ nhân tạo', p: 'là', o: 'lĩnh vực nghiên cứu tạo ra máy móc có thể thực hiện những nhiệm vụ thường đòi hỏi trí tuệ con người', topic: 'Công nghệ' },
  { s: 'HTML', p: 'là', o: 'ngôn ngữ đánh dấu dùng để xây dựng cấu trúc của trang web', topic: 'Công nghệ' },
  { s: 'CSS', p: 'là', o: 'ngôn ngữ dùng để trình bày giao diện của trang web (màu sắc, bố cục, hiệu ứng)', topic: 'Công nghệ' },
  { s: 'JavaScript', p: 'là', o: 'ngôn ngữ lập trình chạy chủ yếu trong trình duyệt web', topic: 'Công nghệ' },
  { s: 'IndexedDB', p: 'là', o: 'cơ sở dữ liệu tích hợp sẵn trong trình duyệt, dùng để lưu dữ liệu ngay trên thiết bị', topic: 'Công nghệ' },
  { s: 'Web Worker', p: 'là', o: 'cơ chế cho phép JavaScript chạy việc tính toán ở nền, không làm khựng giao diện', topic: 'Công nghệ' },
  { s: 'Trí Việt', p: 'là', o: 'AI tiếng Việt chạy hoàn toàn bằng code trong trình duyệt, không dùng API AI bên ngoài', topic: 'Giới thiệu' },

  // ---------- Toán học ----------
  { s: 'phép cộng', p: 'là', o: 'phép toán kết hợp hai số thành một tổng', topic: 'Toán học' },
  { s: 'số nguyên tố', p: 'là', o: 'số tự nhiên lớn hơn 1 chỉ chia hết cho 1 và chính nó', topic: 'Toán học' },
  { s: 'số nguyên tố', p: 'có ví dụ', o: '2, 3, 5, 7, 11, 13', topic: 'Toán học' },
  { s: 'số Pi', p: 'là', o: 'tỉ số giữa chu vi và đường kính của đường tròn, khoảng 3,14', topic: 'Toán học' },
  { s: 'tam giác đều', p: 'là', o: 'tam giác có ba cạnh bằng nhau', topic: 'Toán học' },

  // ---------- Lịch sử ----------
  { s: 'Chiến thắng Điện Biên Phủ', p: 'diễn ra năm', o: '1954', topic: 'Lịch sử' },
  { s: 'Khổng Tử', p: 'là', o: 'nhà tư tưởng, nhà giáo dục nổi tiếng của Trung Quốc cổ đại', topic: 'Lịch sử' },
  { s: 'Chữ Quốc ngữ', p: 'do', o: 'các nhà truyền giáo phương Tây (trong đó có Alexandre de Rhodes) góp phần xây dựng từ thế kỷ 17', topic: 'Lịch sử' },

  // ---------- Tài liệu mẫu cho tóm tắt ----------
  { s: 'Việt Nam (tổng quan)', p: 'tài liệu', o: 'Việt Nam nằm ở phía Đông bán đảo Đông Nam Á, có đường bờ biển dài hơn 3.260 km chạy dọc Biển Đông. Địa hình Việt Nam đa dạng, gồm có đồng bằng ở phía Bắc và phía Nam, cùng những dãy núi cao ở miền Trung. Dân số Việt Nam đạt khoảng 100 triệu người vào năm 2023. Hà Nội là thủ đô, còn Thành phố Hồ Chí Minh là trung tâm kinh tế lớn nhất cả nước.', topic: 'Địa lý', type: 'doc' },
];

export const SEED_QA = [
  { q: 'Việt Nam có bao nhiêu dân?', a: 'Việt Nam có khoảng 100 triệu người (theo số liệu năm 2023).', topic: 'Địa lý' },
  { q: 'Thủ đô của Việt Nam là đâu?', a: 'Thủ đô của Việt Nam là Hà Nội.', topic: 'Địa lý' },
  { q: 'Tiếng Việt viết bằng chữ gì?', a: 'Tiếng Việt được viết bằng chữ Quốc ngữ, dựa trên bảng chữ cái Latinh.', topic: 'Ngôn ngữ' },
  { q: 'Trái Đất quay quanh gì?', a: 'Trái Đất quay quanh Mặt Trời, và đi hết một vòng mất khoảng 365 ngày.', topic: 'Thiên văn' },
  { q: 'Nước sôi ở nhiệt độ bao nhiêu?', a: 'Nước sôi ở nhiệt độ 100 độ C khi ở áp suất mực nước biển.', topic: 'Khoa học' },
  { q: 'Hà Nội có những điểm tham quan nào nổi tiếng?', a: 'Ở Hà Nội có Hồ Gươm (Hồ Hoàn Kiếm) và Văn Miếu - Quốc Tử Giám là những điểm tham quan nổi tiếng.', topic: 'Du lịch' },
];

// Quy tắc mẫu để minh họa tính năng "Học quy tắc" - có tác dụng thật:
// khi ý định khớp, pipeline ưu tiên dùng quy tắc trước khi suy luận.
export const SEED_RULES = [
  {
    match: { kind: 'intent', value: 'greeting' },
    action: 'answer',
    content: 'Chào bạn! Mình là Trí Việt - AI tiếng Việt chạy bằng code ngay trong trình duyệt. Bạn cứ hỏi mình những gì mình đã được nạp kiến thức, hoặc dạy mình thêm ở mục "Huấn luyện" nhé.',
    topic: 'Ứng xử',
  },
  {
    match: { kind: 'intent', value: 'thanks' },
    action: 'answer',
    content: 'Rất vui vì giúp được bạn. Nếu bạn muốn mình biết thêm điều gì, cứ vào mục "Huấn luyện" để dạy mình nhé.',
    topic: 'Ứng xử',
  },
];
