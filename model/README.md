# model/

Thư mục này chứa các tệp **mô hình đã huấn luyện** do `tools/train.js` sinh ra:

| Tệp | Nội dung |
| --- | --- |
| `manifest.json` | Thông tin mô hình: phiên bản, số chiều vector, teencode, bộ đại từ, tính cách |
| `vocab.json` | Từ vựng: từ, từ loại, nghĩa ngắn, sắc thái cảm xúc, tần suất |
| `emb.json` | Vector ngữ nghĩa nhúng (mã hoá int8, chỉ dùng trong bộ nhớ) |
| `idf.json` | Trọng số TF-IDF dùng để tính vector câu |
| `ngram.json` | Mô hình ngôn ngữ n-gram (2/3/4-gram) + thống kê âm tiết |
| `conv.json` | Kho ngữ cảnh hội thoại: vector câu, centroid ý định, câu mẫu |

Bạn **không cần sửa tay** thư mục này.

- Khi bạn thêm/sửa dữ liệu trong `data/vi/` và push lên GitHub,
  GitHub Actions sẽ tự chạy lại huấn luyện và commit kết quả vào đây.
- Huấn luyện thủ công trên máy: `node tools/train.js --data data/vi --out model`
