// ============================================================
// LEXICON - Từ điển tách từ tiếng Việt (dạng KHÔNG DẤU, chữ thường)
// Dùng cho: tách từ ghép, sửa lỗi chính tả, lọc từ chức năng.
// Mọi từ lưu ở dạng đã bỏ dấu (stripDiacritics) để khớp cả khi
// người dùng gõ không dấu.
// ============================================================

// Từ ghép / cụm từ thông dụng (2-4 âm tiết) - dùng longest-match khi tách từ
export const COMPOUNDS = [
  // Câu hỏi
  'the nao', 'tnao', 'nhu the nao', 'bao nhieu', 'bao gio', 'bao lau', 'o dau',
  'khi nao', 'vi sao', 'tai sao', 'vi dau', 'do dau', 'lam sao', 'cach nao',
  'thu do', 'cua ai', 'la ai', 'la gi', 'nghia la gi', 'co nhung gi',
  'hay la', 'hoac la', 'dung khong', 'co phai', 'y la',

  // Địa lý - hành chính
  'quoc gia', 'chau luc', 'thanh pho', 'vung mien', 'mien bac', 'mien trung', 'mien nam',
  'dan so', 'dien tich', 'ranh gioi', 'vi tri dia ly', 'khu vuc', 'quan dao',
  'day nui', 'canh bien', 'bien dong', 'vi tri dia ly',
  'thu do ha noi', 'thanh pho ho chi minh', 'hai phong', 'da nang', 'ha long', 'pho co',

  // Lĩnh vực kiến thức
  'lich su', 'dia ly', 'khoa hoc', 'cong nghe', 'toan hoc', 'vat ly', 'hoa hoc',
  'sinh hoc', 'ngon ngu hoc', 'van hoc', 'nghe thuat', 'am nhac', 'my thuat',
  'the duc', 'the thao', 'y hoc', 'y te', 'giao duc', 'kinh te', 'chinh tri',
  'phap luat', 'xa hoi', 'van hoa', 'truyen thong', 'tin nguong', 'ton giao',
  'nong nghiep', 'cong nghiep', 'dich vu', 'du lich', 'giao thong', 'xay dung',

  // Công nghệ
  'tri tue nhan tao', 'may tinh', 'dien thoai', 'dien thoai di dong',
  'internet', 'website', 'trang web', 'trinh duyet', 'phan mem', 'phan cung',
  'co so du lieu', 'du lieu', 'bo nho', 'bo xu ly', 'he dieu hanh',
  'ngon ngu lap trinh', 'lap trinh vien', 'ma nguon', 'thuat toan',
  'hoc may', 'hoc sau', 'mo hinh', 'he thong', 'ung dung', 'bao mat',
  'mat khau', 'tai khoan', 'du lieu dau vao', 'du lieu dau ra',

  // Ngôn ngữ - chữ viết
  'ngon ngu', 'chu viet', 'chu cai', 'bang chu cai', 'chu quoc ngu', 'quoc ngu',
  'chu han', 'chu nom', 'am tiet', 'tu vung', 'ngu phap', 'cau truc', 'tu loai',
  'danh tu', 'dong tu', 'tinh tu', 'trang tu', 'dai tu', 'gioi tu', 'lien tu',
  'thanh dieu', 'dau thanh', 'tieng viet', 'tieng anh', 'tieng phap', 'tieng nhat',
  'tieng han', 'tieng trung', 'tieng hoa',

  // Văn hóa - đời sống
  'tet nguyen dan', 'tet trung thu', 'gio to hung vuong', 'quoc khanh',
  'trang phuc truyen thong', 'ao dai', 'non la', 'mon an', 'mon an truyen thong',
  'am thuc', 'ca phe', 'banh chung', 'banh tet', 'dan ca', 'nhac dan toc',
  'sach', 'thu vien', 'bao chi', 'truyen hinh', 'the gioi', 'con nguoi',

  // Thiên nhiên - khoa học
  'trai dat', 'mat troi', 'mat trang', 'he mat troi', 'ngoi sao', 'hanh tinh',
  'vu tru', 'thien van', 'di truyen', 'thuc vat', 'dong vat', 'co the nguoi',
  'khong khi', 'nuoc ngot', 'nuoc bien', 'nhiet do', 'ap suat', 'mat do',
  'khoi luong', 'the tich', 'chieu dai', 'chieu cao', 'chieu rong',
  'toc do anh sang', 'nang luong', 'dien nang', 'dien ap', 'dong dien',
  'nguyen tu', 'phan tu', 'hop chat', 'don chat', 'phan ung', 'quang hop',
  'sinh vat', 'vi sinh vat',

  // Quan hệ - hành động
  'so sanh', 'tom tat', 'giai thich', 'phan tich', 'tong quan', 'chi tiet',
  'dinh nghia', 'khai niem', 'nguyen nhan', 'ket qua', 'tac dong', 'anh huong',
  'moi quan he', 'dac diem', 'dac diem noi bat', 'tinh chat', 'nguyen tac',
  'quy tac', 'cach lam', 'huong dan', 'giai phap', 'loi ich', 'diem manh',
  'diem yeu', 'uu diem', 'nhuoc diem', 'luu y', 'dieu kien', 'buoc thuc hien',
  'chay qua', 'chay qua dau', 'nam o', 'truc thuoc', 'thuoc dau', 'o cho nao',
  'vi sao the',

  // Đại từ - quan hệ (tách từ đúng)
  'chung toi', 'chung ta', 'nguoi ta', 'cai gi', 'dieu do', 'noi do', 'luc do',
  'luc nay', 'hom nay', 'hom qua', 'ngay mai', 'tuan nay', 'thang truoc',
  'nam ngoai', 'nam nay', 'hien nay', 'hien tai', 'tuong lai',
  'co the noi', 'cho minh hoi', 'cho toi hoi', 'lam on', 'cam on',
  'tam biet', 'xin chao', 'chao ban', 'chao anh', 'chao chi', 'chao em',
  'rat vui', 'rat hanh hanh', 'hay lam', 'tot lam', 'khong sao', 'dung roi',
  'sai roi', 'khong phai', 'y toi la', 'y minh la', 'y ban la', 'ghi nho',
  'biet gi', 'co gi', 'noi gi', 'muon hoi', 'muon biet', 'hoi ve',

  // Thời gian - số lượng
  'so luong', 'con so', 'so lieu', 'thong ke', 'gia tri', 'don vi do',
  'don vi tien te', 'tien te', 'mot nghin', 'mot trieu', 'mot ty', 'nua tram',
  'the ky', 'thap nien', 'the ki 20', 'the ki 21', 'nho hon', 'lon hon',
  'bang nhau', 'gan bang', 'vuot troi',

  // Tổ chức - công việc
  'to chuc', 'co quan', 'nganh nghe', 'cong viec', 'trinh do', 'kien thuc',
  'ky nang', 'kinh nghiem', 'phuong phap', 'cach thuc', 'hinh thuc',
  'so dien thoai', 'dia chi', 'thu dien tu', 'tin nhan', 'hinh anh',
  'tap tin', 'thu muc', 'sao luu', 'phuc hoi', 'xoa du lieu', 'trang thai',
  'hieu nang', 'hieu qua', 'nang suat', 'tai nguyen', 'bo nho dem',
];

// Từ chức năng / độ từ (giảm mạnh trọng số khi tìm kiếm)
export const STOPWORDS = [
  'va', 'cua', 'cac', 'nhung', 'cai', 'thi', 'ma', 'da', 'dang', 'se', 'duoc', 'bi',
  'cho', 'voi', 've', 'trong', 'ngoai', 'tren', 'duoi', 'truoc', 'sau', 'giua',
  'nay', 'do', 'kia', 'day', 'ay', 'rat', 'lam', 'nua', 'thoi', 'nhe', 'a', 'u',
  'vang', 'phai', 'boi', 'vi', 'de', 'den', 'tu', 'theo', 'neu', 'tuy',
  'cung', 'con', 'nhu', 'la', 'co', 'khong', 'chua', 'van', 'deu', 'moi', 'vua',
  'tung', 'sap', 'gan', 'khoang', 'toi', 'ban', 'minh', 'chung', 'ho',
  'no', 'ta', 'nga', 'bat ky', 'nen', 'can', 'muon', 'xin', 'giup',
  'noi dung', 'pham vi', 'van de', 'the', 'chu', 'han', 'ay',
];

// Từ câu hỏi mang trọng số thấp (giữ lại cho nhận diện ý định, giảm khi chấm điểm tìm kiếm)
export const LIGHT_WORDS = [
  'gi', 'nao', 'sao', 'ai', 'o', 'bn', 'may', 'the nao', 'cu the',
  'chinh xac', 'dung', 'sai',
];

// Từ đơn phổ biến - dùng làm từ điển sửa lỗi chính tả (fuzzy) và tách từ
export const SINGLE_WORDS = [
  'la', 'cua', 'cac', 'nhung', 'cai', 'thi', 'ma', 'da', 'dang', 'se', 'duoc',
  'bi', 'cho', 'voi', 've', 'trong', 'ngoai', 'tren', 'duoi', 'truoc', 'sau',
  'giua', 'nay', 'do', 'kia', 'day', 'ay', 'rat', 'nua', 'thoi', 'nhe', 'vang',
  'toi', 'ban', 'minh', 'chung', 'ho', 'no', 'ta', 'gi', 'nao', 'sao', 'ai',
  'o', 'mot', 'hai', 'ba', 'bon', 'nam', 'sau', 'bay', 'tam', 'chin', 'muoi',
  'tram', 'nghin', 'trieu', 'ty', 'le', 'khong', 'co', 'chua', 'van', 'deu',
  'vua', 'sap', 'gan', 'khoang', 'va', 'nhu', 'vi', 'de', 'den', 'tu', 'theo',
  'neu', 'can', 'muon', 'xin', 'giup', 'hay', 'tot', 'dep', 'lon', 'nho',
  'dai', 'ngan', 'cao', 'thap', 'nang', 'nhe', 'nhanh', 'cham', 'mau', 'xanh',
  'trang', 'den', 'nam', 'nu', 'tre', 'gia', 'nguoi', 'con', 'chiec', 'quyen',
  'song', 'nui', 'bien', 'ho', 'sach', 'ghe', 'nha', 'truong', 'lop', 'hoc',
  'day', 'doc', 'viet', 'nghe', 'noi', 'hieu', 'biet', 'nho', 'quen', 'thich',
  'an', 'uong', 'ngu', 'thuc', 'di', 'chay', 'nhay', 'bay', 'boi', 'choi',
  'xem', 'mo', 'dong', 'them', 'xoa', 'sua', 'luu', 'tim', 'kiem', 'tra',
  'xac', 'nhan', 'huy', 'dong', 'y', 'tu', 'choi', 'cau', 'tra', 'loi',
  'kien', 'thuc', 'thong', 'tin', 'du', 'lieu', 'so', 'lieu', 'gia', 'tri',
  'tri', 'tue', 'tao', 'may', 'moc', 'thuat', 'toan', 'chuong', 'trinh',
  'phan', 'mem', 'cung', 'tinh', 'dien', 'thoai', 'internet', 'website',
  'trinh', 'duyet', 'co', 'so', 'du', 'bo', 'nho', 'he', 'dieu', 'hanh',
  'ung', 'dung', 'thiet', 'bi', 'ket', 'noi', 'toc', 'do', 'hieu', 'suat',
  'chat', 'luong', 'luong', 'don', 'vi', 'chau', 'luc', 'quoc', 'gia',
  'thanh', 'pho', 'vung', 'mien', 'khu', 'vuc', 'dan', 'dien', 'tich', 'vi',
  'tri', 'thu', 'lich', 'su', 'dia', 'ly', 'khoa', 'hoc', 'cong', 'nghe',
  'vat', 'hoa', 'sinh', 'ngon', 'ngu', 'chu', 'van', 'hoa', 'truyen', 'thong',
  'tet', 'le', 'hoi', 'mon', 'an', 'trang', 'phuc', 'am', 'nhac', 'the', 'thao',
  'y', 'te', 'giao', 'duc', 'kinh', 'te', 'chinh', 'tri', 'phap', 'luat', 'bao',
  'chi', 'trai', 'dat', 'mat', 'troi', 'trang', 'ngoi', 'sao', 'hanh', 'vu',
  'tru', 'khong', 'khi', 'nuoc', 'nhiet', 'ap', 'suat', 'khoi', 'the', 'tich',
  'chieu', 'dai', 'cao', 'rong', 'nang', 'luong', 'nguyen', 'tu', 'tu',
  // Bổ sung âm tiết phổ biến để chống sửa nhầm từ đúng
  'chao', 'nhieu', 'dan', 'thuoc', 'truc', 'trung', 'uong', 'nong', 'song',
  'dong', 'long', 'mong', 'liet', 'sanh', 'dinh', 'nghia', 'tai', 'tinh',
  'quan', 'huyen', 'khoi', 'dau', 'mai', 'moi', 'chua', 'mua', 'dem', 'sang',
  'chieu', 'buoi', 'luc', 'xanh', 'do', 'tim', 'hong', 'cam', 'nau', 'xam',
  'be', 'nhat', 'sau', 'roi', 'vay', 'nhu', 'the', 'nao', 'nhung', 'tuy',
  'dieu', 'chuyen', 'viec', 'cong', 'viec', 'giup', 'hoi', 'tra', 'nghe',
  'doc', 'viet', 'tinh', 'toan', 'chia', 'nhan', 'tru', 'cong', 'binh',
  'phuong', 'hinh', 'tron', 'vuong', 'tam', 'giac', 'canh', 'goc', 'duong',
  'kinh', 'tuyen', 'mat', 'day', 'cao', 'rong', 'sau', 'rong', 'vung',
  'mien', 'xa', 'gan', 'giua', 'ben', 'canh', 'le', 'giua', 'ngoai',
  'hoi', 'nhieu', 'it', 'vua', 'qua', 'lam', 'rat', 'hoi', 'kha', 'tuyet',
  'voi', 'toi', 'cung', 'duoc', 'gia', 'tri', 'dung', 'sai', 'dung',
  'moi', 'cu', 'hien', 'tuong', 'lai', 'sap', 'dang', 'se', 'vua',
  'nen', 'no', 'thi', 'ma', 'hoi', 'hay', 'la', 'cua', 'cho',
];

// Từ viết tắt / teencode phổ biến trên Internet tiếng Việt -> nghĩa chuẩn
// Chỉ map những từ an toàn, không mơ hồ. Giá trị '' = bỏ qua (không map).
export const TEENCODE = {
  'ko': 'không', 'k': 'không', 'hok': 'không', 'hong': 'không', 'hum': 'không',
  'dc': 'được', 'đc': 'được', 'dk': 'được',
  'j': 'gì', 'aj': 'ai', 'bn': 'bao nhiêu', 'bny': 'bao nhiêu',
  'tnao': 'thế nào', 'tn': 'thế nào', 'ntn': 'như thế nào', 'tny': 'thế nào',
  'r': 'rồi', 'chx': 'chưa', 'bx': 'bây giờ', 'bg': 'bây giờ', 'bjo': 'bây giờ',
  'hnay': 'hôm nay', 'hn': 'hôm nay', 'hq': 'hôm qua',
  'trc': 'trước', 'vk': 'vợ', 'ck': 'chồng', 'bt': 'bình thường',
  'vd': 'ví dụ', 'vs': 'với', 'lm': 'làm', 'biet': 'biết',
  'bit': 'biết', 'tp': 'thành phố', 'qg': 'quốc gia', 'sd': 'sử dụng',
  'qá': 'quá', 'wa': 'quá', 'z': 'vậy', 'v': 'vậy', 'nmc': 'nhưng mà',
  'idk': 'không biết', 'btw': 'nhân tiện', 'oke': 'được',
  'uk': 'ừ', 'uh': 'ừ', 'um': 'ừ', 'ae': 'anh em', 'mn': 'mọi người',
  'mk': 'mình', 'mjk': 'mình', 'klq': 'không liên quan', 'ns': 'nói',
  'tl': 'trả lời', 'hc': 'học', 'cty': 'công ty', 'tk': 'tài khoản',
  'stt': 'trạng thái', 'gt': 'giới thiệu', 'ht': 'hiện tại', 'kd': 'kinh doanh',
  // các mã dơ/tục không map: '' nghĩa là bị lọc bỏ, không dịch ra từ tục
  'vl': '', 'vcl': '', 'cc': '', 'dm': '', 'dmm': '', 'clgt': '', 'mkl': '',
};
