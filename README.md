# Trí Việt — AI tiếng Việt thuần code chạy trên website

**Trí Việt** là một hệ thống AI hoàn chỉnh được xây dựng **100% bằng code JavaScript** (không dùng API ChatGPT/Claude/Gemini/OpenAI hay bất kỳ dịch vụ AI trả phí nào), chạy trực tiếp trong trình duyệt, ưu tiên tối đa tiếng Việt và có khả năng **tiếp thu kiến thức mới** qua hệ thống huấn luyện đơn giản.

> Trí Việt trả lời dựa trên kho tri thức đã nạp + suy luận từ dữ kiện. Điều chưa biết, nó **nói thẳng là chưa biết** thay vì bịa.

---

## Mục lục
1. [Tính năng](#tính-năng)
2. [Kiến trúc](#kiến-trúc)
3. [Chạy dự án](#chạy-dự-án)
4. [Deploy lên GitHub Pages](#deploy-lên-github-pages)
5. [Hướng dẫn sử dụng](#hướng-dẫn-sử-dụng)
6. [Hệ thống tham số](#hệ-thống-tham-số)
7. [Kiểm thử](#kiểm-thử)
8. [Dữ liệu được lưu ở đâu?](#dữ-liệu-được-lưu-ở-đâu)
9. [Giới hạn trung thực](#giới-hạn-trung-thực)
10. [Phát triển thêm](#phát-triển-thêm)

---

## Tính năng

### Bộ não AI nhiều tầng (không phải chatbot câu trả lời viết sẵn)

| Tầng | Khả năng |
|---|---|
| **Vietnamese NLP Engine** | Tách từ tiếng Việt (từ ghép + lexicon động từ chính kho tri thức), dịch teencode/viết tắt Internet (`ko`, `bn`, `tnao`…), sửa lỗi chính tả **an toàn** (chỉ sửa từ lạ, có cơ chế chống mơ hồ), hiểu câu **không dấu**, nhận diện ý định bằng điểm tín hiệu nhiều chiều (không phụ thuộc từ khóa đơn lẻ), trích xuất thực thể (chủ thể, số liệu, năm). |
| **Context Engine** | Theo dõi chủ thể đang bàn, **kế thừa chủ ngữ** cho câu ngắn ("Dân số bao nhiêu?" sau khi hỏi thủ đô → hiểu là dân số **Hà Nội** — đúng ví dụ đặc tả), giải chiếu tham chiếu ("nó", "nơi đó", "còn về…"), chấm điểm liên quan ngữ cảnh. |
| **Knowledge Engine** | Kho tri thức dạng bộ ba (chủ thể – quan hệ – đối tượng) + cặp hỏi-đáp + quy tắc + tài liệu; chỉ mục đảo TF-IDF trong RAM (kiến thức mới dùng được **ngay**); tìm kiếm cosine + bonus chủ thể/quan hệ/nguồn/độ tin cậy; phát hiện **trùng lặp** và **mâu thuẫn** dữ kiện. |
| **Reasoning Engine** | Phân rã câu hỏi → tra cứu trực tiếp → kết hợp nhiều dữ kiện → **suy luận bắc cầu** qua chuỗi quan hệ (Hà Nội thuộc Việt Nam, Việt Nam thuộc châu Á ⇒ "Hà Nội thuộc châu lục nào?" = **châu Á**) → so sánh hai chủ thể → phát hiện mâu thuẫn → **biết khi nào thiếu dữ kiện**. Mỗi bước đều được ghi lại và hiển thị — không có bước suy luận giả. |
| **Response Generation Engine** | Sinh câu trả lời tiếng Việt tự nhiên từ khung câu ngữ pháp (đa dạng, ít lặp), nêu nguồn, kèm giải thích/ví dụ **chỉ khi kho thật sự có**, chấm độ tin cậy, **cơ chế chống bịa**: con số/tên riêng chỉ được lấy từ dữ kiện có thật. |

### Huấn luyện (học tri thức, không phải huấn luyện trọng số)
- Thêm kiến thức bằng văn bản tự do (AI tự phân tích S-V-O tiếng Việt).
- Thêm cặp hỏi–đáp mẫu (AI trả lời nguyên văn khi khớp).
- Thêm **quy tắc** (luật xử lý có độ ưu tiên cao trong pipeline).
- Nhập tài liệu **JSON / TXT / Markdown / CSV** (tự nhận cấu trúc, tự nhận dòng tiêu đề CSV).
- Kiểm tra trùng lặp, kiểm tra mâu thuẫn, tìm kiếm trong kho, sửa/xóa từng bản ghi.
- **Kiểm tra tiếp thu**: hỏi thử ngay xem AI đã dùng dữ liệu mới chưa.
- Kiến thức dạy xong dùng được ngay ở câu hỏi tiếp theo, không cần tải lại trang.

### Cấu hình chuyên nghiệp (30+ tham số, tất cả đều có tác dụng thật)
5 nhóm: **NLP / Reasoning / Knowledge / Response / Performance**. Mỗi tham số có tên, mô tả tiếng Việt, mặc định, min/max, **ảnh hưởng thật**, **cách điều chỉnh**. Nút: Khôi phục mặc định · Lưu · Kiểm tra cấu hình · **Tối ưu tự động** (benchmark thật: 3 preset × 10 câu hỏi, chọn preset tốt nhất).

### Tự đánh giá
Bộ test tiếng Việt 8 chiều (40 mục): hiểu tiếng Việt · tìm kiếm chính xác · hiểu ngữ cảnh · ghi nhớ kiến thức · suy luận · trả lời đúng dạng · nhận biết thiếu thông tin · tránh bịa đặt. Chạy **thật** qua pipeline (mục "ghi nhớ" dạy dữ kiện tạm thời rồi dọn sạch), hiển thị điểm, **biểu đồ cột + radar** (canvas tự vẽ, không thư viện ngoài), bảng chi tiết từng mục, tải báo cáo JSON, **thêm câu kiểm tra thủ công**.

### Giao diện
Lấy cảm hứng tối giản từ các giao diện AI hiện đại (không sao chép thương hiệu): bảng màu ấm trầm, typography *Be Vietnam Pro*, một cuộc hội thoại duy nhất, **không** có danh sách chat/nút tạo chat/lịch sử — tải lại trang là hội thoại mới. Chế độ sáng/tối, hiệu ứng nhẹ, hiển thị độ tin cậy + nguồn tri thức + quá trình suy luận bóc tách được, nút dừng xử lý, responsive điện thoại/máy tính. Giao diện 100% tiếng Việt.

### An toàn & hiệu năng
- Toàn bộ bộ não chạy trong **Web Worker** (tự fallback sang luồng chính nếu không hỗ trợ) — giao diện không khựng.
- Không dùng `eval`/`Function` — dữ liệu tải lên không bao giờ được thực thi.
- Mọi nội dung động render bằng `textContent` — chặn XSS từ dữ liệu huấn luyện.
- Giới hạn đầu vào (tin nhắn 2000 ký tự, file 10MB, nội dung dán 2MB, kho theo `memoryLimit`).
- Bộ nhớ đệm LRU, ngân sách thời gian mỗi câu hỏi, chấm dừng (nút Dừng).
- Xuất/nhập bản sao lưu JSON, xóa toàn bộ dữ liệu huấn luyện.

---

## Kiến trúc

```
tri-viet-ai/
├── index.html                  # Giao diện chính (1 cuộc hội thoại duy nhất)
├── css/
│   ├── tokens.css              # Design token sáng/tối (bảng màu ấm, ít màu)
│   └── base.css                # Reset, layout chat, khu quản lý, biểu đồ, responsive
├── data/
│   ├── lexicon.js              # Từ điển tách từ + teencode + từ dừng (~700 mục)
│   └── seed-knowledge.js       # 86 bản ghi tri thức nền (địa lý, khoa học, văn hóa…)
├── js/
│   ├── main.js                 # Điểm khởi tạo: host + chat + quản lý
│   ├── engine-host.js          # Web Worker (ưu tiên) / fallback luồng chính
│   ├── engine/
│   │   ├── ai-core.js          # Pipeline điều phối (bộ não trung tâm)
│   │   ├── api.js              # Hợp đồng API dùng chung worker + fallback
│   │   ├── nlp/                # normalizer · tokenizer · intent · entity · known-words
│   │   ├── knowledge/          # store · indexer · searcher · importer · trainer
│   │   ├── reasoning/          # reasoner (tra cứu / kết hợp / bắc cầu / mâu thuẫn)
│   │   ├── response/           # generator (khung câu tiếng Việt, chống bịa)
│   │   ├── context/            # context-engine (kế thừa chủ thể)
│   │   ├── config/             # params (30+ định nghĩa) · config-manager
│   │   ├── evaluation/         # test-suite (40 mục) · evaluator
│   │   └── util/               # text-utils (Levenshtein, Jaccard, số…)
│   ├── storage/idb.js          # Adapter IndexedDB
│   ├── worker/ai-worker.js     # Web Worker (RPC + progress + cancel)
│   └── ui/                     # dom · theme · chat · admin + 6 panel quản lý
└── tests/
    └── engine.test.mjs         # 43 kiểm thử end-to-end chạy bằng Node
```

**Không cần backend.** Toàn bộ tính toán chạy trong trình duyệt: IndexedDB lưu tri thức bền vững, Web Worker chạy nền. Vì thế triển khai chỉ cần hosting tĩnh miễn phí.

---

## Chạy dự án

Vì dự án dùng ES Modules + Web Worker, cần mở qua HTTP (không mở file index.html trực tiếp):

```bash
# cách 1: Python
cd tri-viet-ai
python3 -m http.server 3000
# mở http://localhost:3000

# cách 2: Node
npx serve tri-viet-ai

# cách 3: VS Code
# cài extension Live Server -> "Open with Live Server"
```

Chạy bộ kiểm thử bộ não (không cần trình duyệt):

```bash
node tests/engine.test.mjs
# Kết quả hiện tại: 43 PASS / 0 FAIL + bộ tự đánh giá 40/40 (100%)
```

---

## Deploy lên GitHub Pages

1. Tạo repository trên GitHub (vd `tri-viet-ai`).
2. Tải toàn bộ nội dung thư mục dự án lên nhãn `main` (qua web UI "Add file → Upload files" hoặc `git push`):

```bash
cd tri-viet-ai
git init
git add .
git commit -m "Trí Việt AI - phiên bản đầu"
git branch -M main
git remote add origin https://github.com/<tên-bạn>/tri-viet-ai.git
git push -u origin main
```

3. Vào **Settings → Pages** → Source: `Deploy from a branch` → Branch: `main`, folder `/ (root)` → Save.
4. Sau ~1 phút, trang chạy tại: `https://<tên-bạn>.github.io/tri-viet-ai/`

Không cần build, không cần biến môi trường, không cần API key. Các lựa chọn miễn phí khác: Netlify (kéo-thả thư mục), Cloudflare Pages, Vercel.

---

## Hướng dẫn sử dụng

### Trò chuyện
- Gõ câu hỏi vào ô nhập, Enter để gửi. Chỉ có **một phiên hội thoại** — tải lại trang là bắt đầu lại (tri thức đã dạy vẫn còn).
- Mỗi câu trả lời hiển thị: nội dung, **độ tin cậy**, **chất lượng suy luận**, nguồn tri thức đã dùng (bấm để xem chi tiết), và **quá trình suy luận từng bước** (bấm "Xem quá trình suy luận").
- AI hiểu câu không dấu, teencode (`viet nam co bn dan?`), lỗi chính tả nhẹ.

### Dạy AI (Quản lý AI → Huấn luyện)
```
Ghi nhớ: sông Hàn chảy qua thành phố Đà Nẵng
```
gõ thẳng vào khung chat, hoặc dùng tab **Huấn luyện** với 4 cách nạp (văn bản / Q&A / quy tắc / file JSON·TXT·MD·CSV). Dạy xong hỏi ngay để kiểm tra.

### Sửa thông tin
```
Sai rồi, dân số Hà Nội là khoảng 8,7 triệu người
```
AI cập nhật lại dữ kiện trong kho và xác nhận.

### Hệ thống tham số (Quản lý AI → Cấu hình AI)
Mỗi slider/toggle đều tác động thật. Vài ví dụ:
- Tăng **Ngưỡng liên quan tri thức** → AI "khó tính" hơn, ít trả lời theo dữ kiện mỏng.
- Tăng **Độ sâu suy luận bắc cầu** → trả lời được chuỗi quan hệ xa hơn (mỗi bước trừ độ tin cậy).
- Giảm **Độ sáng tạo câu chữ** → câu trả lời nhất quán giữa các lần hỏi.
- Bấm **Tối ưu tự động** để benchmark 3 preset và chọn phương án tốt nhất trên máy của bạn.

### Kiểm tra AI (Quản lý AI → Kiểm tra AI)
Bấm **Chạy bộ kiểm tra đầy đủ** — điểm chỉ xuất hiện sau khi chạy thật. Thêm câu test của riêng bạn qua "Thêm câu kiểm tra thủ công" (lưu trong trình duyệt).

### Sao lưu
Quản lý AI → Hệ thống → **Xuất bản sao lưu** (JSON gồm toàn bộ kho + cấu hình). Phục hồi bằng file đã xuất.

---

## Hệ thống tham số

| Nhóm | Tham số |
|---|---|
| **NLP** | Ngưỡng khớp từ khóa · Ngưỡng khớp mờ · Ngưỡng ý định · Ngưỡng liên quan ngữ cảnh · Trọng số từ khóa · Độ nhạy sửa lỗi chính tả · Chuẩn hóa bỏ dấu · Hiểu viết tắt/teencode |
| **Reasoning** | Độ sâu suy luận bắc cầu · Số bước tối đa · Ngưỡng bằng chứng · Phát hiện mâu thuẫn · Ngưỡng độ tin cậy · Cường độ suy luận · Kết hợp nhiều dữ kiện · Độ nhạy bất định |
| **Knowledge** | Số bản ghi truy hồi · Ngưỡng liên quan · Trọng số ngữ cảnh · Ngưỡng phát hiện trùng lặp · Độ tin cậy mặc định · Ưu tiên nguồn · Cộng điểm ngữ cảnh |
| **Response** | Độ sáng tạo câu chữ · Độ dài câu trả lời · Độ sâu giải thích · Tần suất ví dụ · Phong cách xưng hô · Tự nhiên câu chữ · Phạt lặp khung câu · Cách xử lý khi không chắc |
| **Performance** | Thời gian xử lý tối đa · Số tài liệu tối đa · Kích thước bộ nhớ đệm · Giới hạn ứng viên tìm kiếm · Chế độ Web Worker · Giới hạn bộ nhớ tri thức |

---

## Kiểm thử

Bộ kiểm thử tự động (`tests/engine.test.mjs`) gồm 43 tình huống end-to-end chạy bằng Node trên bộ nhớ RAM:

- Hiểu câu có dấu / không dấu / teencode
- Kế thừa chủ thể theo ngữ cảnh (đúng ví dụ đặc tả)
- Suy luận bắc cầu 1 và 2 bước (Hà Nội → Việt Nam → châu Á; Paris → Pháp → châu Âu)
- Dạy kiến thức → dùng ngay (văn bản, Q&A, quy tắc)
- Phát hiện trùng lặp, phát hiện mâu thuẫn, phản hồi có nhắc mâu thuẫn
- Đính chính thông tin → kho được cập nhật
- Tham số có tác dụng thật (cache bật/tắt, suy luận bật/tắt, depth, độ dài)
- Xuất/nhập bản sao lưu hoạt động ngay
- Bộ tự đánh giá 8 chiều chạy thật (hiện đạt 100%)

```bash
node tests/engine.test.mjs
```

---

## Dữ liệu được lưu ở đâu?

- **Kho tri thức** → IndexedDB của trình duyệt trên thiết bị này (bền vững giữa các phiên).
- **Cấu hình tham số** → localStorage của trình duyệt.
- **Cuộc hội thoại** → chỉ trong RAM của phiên, **mất khi tải lại trang** (đúng thiết kế).
- ⚠️ **Dữ liệu có thể mất** khi bạn xóa dữ liệu trình duyệt, dùng chế độ ẩn danh, hoặc đổi thiết bị. Hãy xuất bản sao lưu định kỳ (Quản lý AI → Hệ thống).

---

## Giới hạn trung thực

Dự án không che giấu giới hạn:

1. Đây là AI thuần code dựa trên **kho tri thức + suy luận quy tắc**, không phải mô hình ngôn ngữ lớn. "Huấn luyện" ở đây = bổ sung tri thức vào kho + chỉ mục, **không phải huấn luyện trọng số mô hình**.
2. AI chỉ trả lời những gì có trong kho hoặc suy luận bắc cầu hợp lệ từ đó; ngoài phạm vi đó AI thừa nhận chưa biết.
3. Hiểu tiếng Việt có trần: lỗi chính tả nặng, câu đa nghĩa tinh vi có thể sai.
4. Không có thông tin thời gian thực (tin tức, giá cả, thời tiết).
5. Quy mô kho phụ thuộc máy của người dùng (mặc định 3.000 bản ghi, tăng được trong Cấu hình).

---

## Phát triển thêm

Ý tưởng mở rộng với kiến trúc mở hiện có:
- Nạp thêm kho tri thức nền theo ngành (y khoa, pháp luật…) bằng file JSON/CSV.
- Thêm bộ ba "phủ định" và toán học cơ bản (suy luận số học trên dữ kiện số).
- Đồng bộ tri thức qua file (nhập/xuất CSV chuẩn cho nhóm làm việc).
- Nâng cấp tìm kiếm sang BM25 + embedding cục bộ (Still trên Web Worker, không cần máy chủ).

## Giấy phép

MIT — bạn tự do sử dụng, chỉnh sửa và phát triển thêm.
