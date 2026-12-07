# Nghiệm thu bảo mật KiFa

Bản **0.5.0-rc.1 · Bản đánh giá công khai** đã được phép công khai trên GitHub Pages theo quyết định của người quản lý dự án mà chưa có xác nhận pentest độc lập. Đây không phải bản Stable hoặc chứng nhận an toàn. Điều kiện nghiệm thu chính thức vẫn là **100% ca pentest trong phạm vi đã thống nhất đạt**, mỗi ca có bằng chứng và mọi phát hiện đã được khắc phục, kiểm tra lại trên đúng commit. Người phụ trách nghiệm thu xác nhận phạm vi, kết quả và bằng chứng. Tỷ lệ này có mẫu số là số ca đã thống nhất. Kiểm thử tự động của dự án cung cấp bằng chứng kỹ thuật bổ trợ.

| Mã phạm vi tối thiểu | Đối tượng nghiệm thu |
|---|---|
| `codec-format` | Hợp đồng KTF1, giới hạn bảng mã và padding, tương thích khung cũ |
| `resource-limits` | Ngân sách đầu vào, đầu ra, cấp phát và thời gian xử lý trong phạm vi ứng dụng |
| `frame-integrity` | Kiểm tra cấu trúc, vùng byte của digest, nguồn digest tin cậy |
| `cli-io` | Luồng tệp CLI, giới hạn đọc và bảo toàn tệp đích đã tồn tại |
| `web-input` | Ô tín hiệu, IME, bộ nén và đường hiển thị dữ liệu trong DOM |
| `web-policy` | Chính sách tải tài nguyên của trang và xử lý dữ liệu trên thiết bị |
| `package` | Nội dung tarball, nguồn gốc mã, phụ thuộc và hợp đồng ESM |
| `release` | Ràng buộc báo cáo với commit, người duyệt và kênh xuất bản |

Có thể bổ sung ca kiểm tra bằng ID riêng. Mọi ca bổ sung cũng phải đạt. Ghi lại điều kiện kiểm tra, công cụ hoặc phương pháp, kết quả thực tế, phiên bản và bằng chứng trong hồ sơ do người nghiệm thu quản lý. Bộ kiểm tra chỉ xác minh tính toàn vẹn và nội dung khai báo của báo cáo. Người duyệt chịu trách nhiệm xác thực người đánh giá, độ đầy đủ của phạm vi và nội dung bằng chứng.

## Bàn giao báo cáo

Lưu JSON UTF-8 ngoài checkout. Trường bắt buộc ở cấp gốc gồm `schema` (số 1), `repository` (`xulytiengviet/kifa`), `commit` (40 ký tự hex), `assessor`, `assessedAt` (thời gian ISO 8601 có múi giờ), `cases` và `findings`. Mỗi ca có `id`, `status` bằng `pass` và `evidence` là tham chiếu riêng tới kết quả thực. Danh sách phát hiện có thể rỗng. Mỗi phát hiện đã đóng cần `id`, `status` bằng `closed` và `retestEvidence`. Giữ chi tiết kỹ thuật và thông tin riêng của báo cáo ngoài kho công khai.

1. Người nghiệm thu duyệt báo cáo của đúng commit và cung cấp SHA-256 của tệp qua một kênh tin cậy riêng cho người phát hành. Người phát hành đặt digest đã duyệt vào biến `KIFA_APPROVED_REPORT_SHA256`.
2. Từ checkout sạch của đúng commit, chạy `npm run release:check -- /path/to/report.json`. Thiếu báo cáo, sửa nội dung, đổi commit, thiếu ca, ca trùng, ca chưa đạt hoặc phát hiện còn mở đều chặn luồng.
3. Chỉ sau khi nghiệm thu, người được phép phát hành dùng `npm run release:pages -- /path/to/report.json`. Lệnh kiểm tra lại hồ sơ, chạy bộ test và thử cài tarball rồi cập nhật `main` và `gh-pages` trong một lần đẩy Git nguyên tử, không ép ghi đè. Lệnh này không phát hành gói npm.

GitHub Pages đang lấy nguồn từ nhánh `gh-pages`. Cổng trên áp dụng cho lệnh phát hành của dự án. Lệnh đẩy Git trực tiếp của tài khoản có quyền ghi chịu sự quản lý của ruleset/branch protection trên GitHub. CI trên pull request và khi cập nhật `main` chỉ chạy kiểm tra, không có bước triển khai. Công khai RC bằng cập nhật nhánh trực tiếp là ngoại lệ do người quản lý quyết định; không được ghi nhận như một lần nghiệm thu pentest.

[OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) · [OWASP Web Security Testing Guide](https://owasp.org/www-project-web-security-testing-guide/)

Stable: thêm báo cáo readiness độc lập, digest được duyệt, 90/100 và các gate bắt buộc (spec/0005-release.md). RC exception không làm thay đổi điều kiện Stable.

1.0 RC additional threat scope: KRP1/KPM1, KUF1, KRF1 mode 5, KKS1 snapshot import/replay and capacity, native C transform. No external review; SHA-256 integrity does not authenticate malicious sources. RC only. Buffer copies before asynchronous checks prevent mutable shared views. 
