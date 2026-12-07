# KiFa Codec SDK

Phát triển: Long Ngo · [MIT](LICENSE).

Bộ nén một khung KTF1 cho chuỗi trit cân bằng `−1, 0, +1`. SDK độc lập với mô hình HMM, bộ gõ và từ điển. **KiFa 0.2.0-rc.1 · Bản đánh giá công khai**. Chưa được chứng nhận pentest độc lập, không phải Stable và chưa phát hành lên npm. Dùng ESM trong Node.js 20+ hoặc trình duyệt hiện đại, có khai báo TypeScript đi kèm.

## Tích hợp bản đánh giá

Trong thư mục gốc của nhánh `main`, chạy `npm pack ./packages/codec`. Trong dự án tiêu thụ, chạy `npm install ./xulytiengviet-kifa-codec-0.2.0-rc.1.tgz` với đường dẫn thực tới tệp vừa tạo. Với trình duyệt, phục vụ `index.js` của SDK từ máy chủ của ứng dụng rồi nhập đường dẫn tương đối trong mô-đun ES. Tên gói trong ví dụ dùng cho bản cài từ tarball.

~~~js
import { encodeFrame, inspectFrame, decodeFrame } from "@xulytiengviet/kifa-codec";

const original = new Int8Array(240).fill(-1);
const frame = encodeFrame(original);                  // Uint8Array, 32 byte
console.log(inspectFrame(frame).mode);                // huffman
const restored = decodeFrame(frame);                  // Int8Array(240)
console.log(restored.every((v, i) => v === original[i])); // true
~~~

| Hàm | Hợp đồng |
|---|---|
| `encodeFrame(trits, options?)` | Nhận mảng trit hoặc `Int8Array`. `mode` có thể là `auto`, `raw`, `huffman`. `auto` chọn kích thước khung nhỏ hơn và ưu tiên `raw` khi bằng nhau. |
| `inspectFrame(frame, limits?)` | Kiểm tra cả tiêu đề, bảng mã và payload. Trả định dạng, chế độ, số trit, số chữ số payload, kích thước tiêu đề và tổng số byte. Không tạo mảng trit đầu ra. |
| `decodeFrame(frame, limits?)` | Nhận `Uint8Array`, kể cả `Buffer` hay một đoạn `subarray`. Trả mảng `Int8Array` mới. |
| `frameSha256(frame, limits?)` | Tính SHA-256 của chính xác vùng byte được truyền vào. Hai hàm băm cần Web Crypto, trình duyệt dùng HTTPS hoặc localhost. |
| `decodeVerifiedFrame(frame, expectedSha256, limits?)` | Giải mã bản chụp của vùng byte sau khi đối chiếu digest hex 64 ký tự do bên nhận tin cậy. |

Mặc định mỗi khung có tối đa **1.048.576 trit** và **1.048.576 byte**. Có thể hạ hai ngân sách cho thiết bị nhỏ hoặc đặt `{ maxTrits, maxFrameBytes }` phù hợp với RAM phía nhận. Bộ giải mã kiểm tra độ dài khai báo trước khi cấp phát đầu ra. SDK hoạt động theo từng khung trong RAM. Với một dòng tín hiệu dài, ứng dụng chia đoạn, lưu thứ tự và ranh giới từng khung ở tầng chứa. Các giới hạn nhận số nguyên từ 0 đến 2³²−1, còn khả năng cấp phát thực tế phụ thuộc môi trường.

Mọi khung bắt đầu bằng `KTF1`. Phiên bản SDK và phiên bản dây có vòng đời riêng. Codec đọc được khung v0.1 trong ngân sách đã chọn, giữ nguyên thứ tự trit và byte của định dạng. API cũ `src/codec.js` vẫn trả `number[]`. Thay đổi không tương thích về bố cục byte cần mã định dạng mới và vector tương thích mới. Định dạng chi tiết và các vector chuẩn nằm trong [đặc tả của dự án](../../README.md#định-dạng-nén-ktf1) và [bộ kiểm thử](../../test/codec.test.js) khi đọc từ kho mã.

`KifaCodecError.code` nhận `INVALID_TRIT` (dữ liệu nguồn), `INVALID_OPTION` (chế độ hoặc ngân sách), `INVALID_FRAME` (cấu trúc), `LIMIT_EXCEEDED` (vượt ngân sách/giới hạn dây), `DIGEST_MISMATCH` hoặc `CRYPTO_UNAVAILABLE`. Nên xử lý theo `code`, tránh phụ thuộc nội dung thông báo. KTF1 không nhúng checksum. Để phát hiện thay đổi vẫn tạo thành một khung hợp lệ, lấy digest kỳ vọng qua một kênh tin cậy độc lập. Hai hàm SHA-256 không xác thực danh tính người gửi.
