# Thuật toán KiFa

**Phát triển: Long Ngo · Giấy phép MIT** (mã nguồn KiFa; xem [LICENSE](LICENSE) và [NOTICE](NOTICE) cho thành phần đi kèm).

KiFa triển khai **Ternary Dijkstra–Viterbi N-Gram Huffman** để khôi phục chuỗi trit nhiễu, ước lượng độ tin cậy của từng vị trí và đóng gói chuỗi đã khôi phục. Ứng dụng tiếng Việt nối bộ gõ Telex, VNI, chữ không dấu và bộ chuyển đổi CVNSS4.0 với cùng lõi tam phân.

Nhánh `main` chứa **KiFa 0.6.0-rc.1 · Bản đánh giá công khai**, gồm giao diện DevOS Desktop và SDK nén KTF1 độc lập cho Node.js 20+ và trình duyệt. Lõi, SDK và CLI chạy ngoại tuyến, có 0 phụ thuộc npm lúc chạy. GitHub Pages lấy nguồn từ `gh-pages`. Bản RC được công khai theo quyết định của người quản lý dự án, chưa được chứng nhận pentest độc lập và không phải Stable. Quy trình nghiệm thu chính thức vẫn yêu cầu báo cáo pentest đạt toàn bộ phạm vi đã thống nhất cho đúng commit. [Hồ sơ nghiệm thu](docs/security-review.md) · [Tích hợp SDK](packages/codec/README.md)

[Trang công khai hiện hành](https://xulytiengviet.github.io/kifa/) · [Ứng dụng](https://xulytiengviet.github.io/kifa/#ung-dung)

## Data Intelligence · Vcorplus-20M
Nguồn khóa [Vcorplus 1.0.0](https://github.com/xulytiengviet/Vcorplus/tree/12755876b4e60dd2d1e502696ea312471c023020), SHA-256 manifest `50a66f01521b5384aae5275b1fb32f87d9b7ea3fd5278d2df4f0a38a2d9a0bf5`. Train 19.196.879 từ; validation 399.152; test 403.969. Pipeline xác minh shard, chia âm tiết từ segmented, đếm và cắt bảng N-gram; chọn smoothing trên validation, đánh giá test riêng theo nguồn. [Model card](models/README.md) · [SDK ngôn ngữ](docs/language-sdk.md) · [CI model](https://github.com/xulytiengviet/kifa/actions/workflows/vcorplus.yml). Chỉ khi có artifact mô hình và báo cáo thực tế mới tuyên bố đã huấn luyện. Kho dữ liệu chủ yếu Wikipedia, không phải GOLD lỗi chính tả.

## Dùng trong trình duyệt

- Ở đầu trang, chọn **Một mẫu** hoặc **Ba mẫu** để xem HMM giữ hay loại đoạn 0 và đọc xác suất hậu nghiệm ở giữa. Ở mẫu đơn `--0--`, đường MAP là `-----`. Vị trí thứ ba có xác suất 88,98% ở mức −1.
- Chọn **Giải mã**, nhập `-0++` hoặc `-1,0,+1,+1`, rồi đổi giữa A*, Viterbi và Dijkstra. Đường bậc thang hiển thị quan sát và đường MAP. **Vị trí đổi** đếm chỗ hai chuỗi khác nhau. Muốn đo số lỗi thật cần một chuỗi sạch đối chiếu.
- Chọn **Nén KTF1** để xem byte trước/sau, phần tiêu đề và kết quả so từng trit sau giải nén. Với 240 trit −1, khung thô chiếm 61 byte, khung Huffman chiếm 32 byte, gồm tiêu đề 16 byte.
- Chọn **Bộ gõ** và thử `tooi ye6u tieng Vidf` ở chế độ **Tự nhận diện**. Chọn **CVNSS4.0** rồi nhập `ses` để xem cả hai cách đọc. Bấm một gợi ý để nối âm tiết tiếp theo.
- Trang dùng cùng mã nguồn với CLI. Dữ liệu nhập và quá trình suy luận ở trên thiết bị. Từ thư mục gốc của nhánh `main`, chạy `python -m http.server 8000 --bind 127.0.0.1` rồi mở `http://127.0.0.1:8000/`.

## Chạy ngay

~~~sh
git clone --branch main https://github.com/xulytiengviet/kifa.git
cd kifa
npm test
npm run test:package
npm run test:language-package
npm run demo
npm run bench
~~~

Ví dụ `npm run demo` gõ `tooi yeeu tieengs Vieetj` thành **tôi yêu tiếng Việt**, đưa mã `toiy iwy tizb vidf` lên kênh Base27 rồi cố ý đổi một trong 54 trit. Máy thu nhận `toiy iwy tgzb vidf`. A* tìm lại `toiy iwy tizb vidf` và bộ đọc sinh **tôi yêu tiếng việt**. Demo loại cả câu đích khỏi tập dạy N-gram và bộ gõ. Kênh Base27 dùng chữ thường.

~~~sh
node bin/kifa.js decode "-1,0,+1,+1" --method astar
node bin/kifa.js infer "-0++"
node bin/kifa.js ime "tooi ye6u tieng Vidf"
node bin/kifa.js ime "tiengg Viet" --mode plain --correct
node bin/kifa.js predict "sinh" --limit 3
node bin/kifa.js pack "-0++" sample.ktf
node bin/kifa.js unpack sample.ktf
~~~

Theo mặc định CLI và SDK giới hạn một khung ở 1.048.576 trit và 1.048.576 byte. Dùng `--max-trits N` và `--max-bytes N` với `pack` hoặc `unpack` để chọn ngân sách phù hợp, kể cả khi đọc một khung cũ lớn hơn mặc định. CLI từ chối ghi đè tệp đích đã tồn tại.

## Mô hình xác suất

Mỗi bước có một trạng thái ẩn $s_t$ và một quan sát $o_t$ trong $\{-1,0,+1\}$. Các hàng và cột của `initial` ($\pi$), `transition` ($A$) và `emission` ($B$) luôn theo thứ tự `[-1, 0, +1]`. $B_{ij}$ là xác suất quan sát ký hiệu $j$ khi trạng thái thật là $i$.

Tại vị trí đầu tiên dùng $\pi$. Ở các vị trí sau, phân phối chuyển tiếp là

$$
q(s_t\mid h_t)=(1-\lambda) A_{s_{t-1},s_t}+\lambda G(s_t\mid h_t).
$$

$G$ là N-gram đếm trên các chuỗi trit sạch, làm trơn cộng $\alpha$ và lùi về hậu tố dài nhất đã gặp. Lịch sử được đặt lại đầu mỗi chuỗi. Trên lưới trạng thái, KiFa giữ cả trit trước và tối đa $N-1$ trit cần cho $G$. Hai tiền tố chỉ được gộp khi có cùng lịch sử cần cho tương lai. `weight` là $\lambda$. Giá trị mặc định 0 cho HMM bậc một.

Ba bộ giải mã cực tiểu hóa cùng một đại lượng, tức log âm của xác suất đồng thời của đường đi và quan sát.

$$
C(s,o)=-\log\pi_{s_1}-\sum_{t=1}^T\log B_{s_t,o_t}
       -\sum_{t=2}^T\log q(s_t\mid h_t).
$$

| Phương pháp | Cách tính | Kết quả |
|---|---|---|
| Viterbi | Quy hoạch động theo từng lớp thời gian, lưu liên kết truy vết | Một đường đi MAP và chi phí |
| Dijkstra | Mở nút có chi phí tích lũy thấp nhất, sinh cạnh khi cần | Cùng chi phí tối ưu |
| A* | Ưu tiên chi phí tích lũy cộng cận dưới cho phần còn lại | Cùng chi phí tối ưu |
| Forward–Backward | Cộng xác suất các đường đi bằng log-sum-exp và chuẩn hóa theo thời điểm | `logLikelihood` của quan sát và `posterior[t]` cho cả ba trit |
| Baum–Welch | Lặp kỳ vọng và cực đại hóa trên nhiều chuỗi quan sát độc lập | Tham số mới và lịch sử log-likelihood |

Cận dưới của A* sau khi đã tiêu thụ $t$ quan sát là $h(t)=\sum_{u=t+1}^{T}-\log\max_s B_{s,o_u}$. Mỗi cạnh có chi phí chuyển không âm và chi phí phát xạ ít nhất bằng số hạng tương ứng. Vì vậy cận dưới nhất quán và bằng 0 ở đích. Cạnh có xác suất 0 được bỏ qua. Khi nhiều đường đồng hạng, từng phương pháp có thể chọn một đường tối ưu khác. Chuỗi rỗng có chi phí 0. Quan sát bất khả thi sinh `NoPathError`.

Với $K$ lịch sử đến được trên một lớp, Viterbi và Forward–Backward xét tối đa $3TK$ cạnh. Khi bật N-gram, $K\leq 3^{\max(1,N-1)}$. Dijkstra và A* có thể mở ít nút hơn, đồng thời phải duy trì hàng đợi ưu tiên. Trường `expanded` đếm số nút chưa tới đích được lấy ra để duyệt cạnh.

### Học từ dữ liệu

`trainNGram` học $G$ trên chuỗi **sạch**. `baumWelch` dùng chuỗi **quan sát** để cập nhật $\pi,A,B$, giữ cố định $G$ và $\lambda$. Khi trộn hai nguồn, số đếm kỳ vọng cho $A_{ij}$ trên một cạnh được nhân với trách nhiệm của thành phần HMM, $(1-\lambda)A_{ij}/q(j\mid h_t)$. Hàng chưa nhận khối lượng xác suất giữ tham số ở vòng trước. Thuật toán dừng theo ngưỡng tăng log-likelihood hoặc số vòng tối đa.

Lưu mỗi tập dưới dạng mảng JSON gồm các chuỗi trit, ví dụ `[[-1,-1,0,1],[1,1,0]]`. Lệnh sau ghi cả mô hình lẫn lịch sử học ra JSON. `--model` đọc được trực tiếp tệp kết quả.

~~~sh
node bin/kifa.js train observations.json --clean clean-trits.json --order 3 --weight 0.35 --iterations 10 > fit.json
node bin/kifa.js decode "-0++" --model fit.json --method astar
~~~

## Thuật toán KiFa — bộ gõ theo ngữ cảnh

`createContextIME()` bổ sung corpus mẫu tự viết, chỉ mục xóa cho lỗi một ký tự/đảo hai ký tự kề nhau, trigram làm trơn phân cấp và Viterbi giữ hai âm tiết trước. Tối đa 16 ứng viên mỗi vị trí; tối ưu chính xác trên lưới đã giới hạn, không bảo đảm đúng ý định. `createIME()` vẫn tương thích với bigram cũ. Studio chọn **Không dấu** để dùng chế độ trigram; các kiểu gõ khác giữ bộ giải mã cũ. Có ô văn bản chuẩn để đo SER và SER không dấu, không hiển thị tỷ lệ chính xác khi thiếu đối chứng.

Mục tiêu nghiên cứu: SER < 5%, SER không dấu < 2% trên tập độc lập. SER là khoảng cách Levenshtein theo âm tiết chia số âm tiết chuẩn, SER không dấu đo trên chuỗi đã bỏ dấu. Cần thêm precision/recall sửa lỗi trên tập lỗi gán nhãn để đánh giá năng lực sửa lỗi. Chạy `npm run bench:ime` để so sánh hai phương pháp trên bộ câu giữ lại nhỏ; đây là smoke benchmark, không phải chứng nhận đạt mục tiêu trên tiếng Việt tổng quát. Corpus mẫu hiện không đủ để cam kết ngưỡng.

## Bộ gõ và cầu nối CVNSS4.0

| Đầu vào | Ví dụ | Kết quả |
|---|---|---|
| Telex | `tooi yeeu tieengs Vieetj` | tôi yêu tiếng Việt |
| VNI | `to6i ye6u tie6ng1 Vie6t5` | tôi yêu tiếng Việt |
| Không dấu | `toi yeu tieng Viet` | tôi yêu tiếng Việt |
| CVNSS4.0 | `toiy iwy tizb Vidf` | tôi yêu tiếng Việt |
| Sửa một lỗi khi bật `correct` | `tiengg Viet` | tiếng Việt |
| Dự đoán âm tiết kế tiếp | `sinh` | viên đứng đầu với corpus mẫu |

Bộ gõ sinh ứng viên từ quy tắc nhập, từ vựng và bảng mã CVNSS4.0. Viterbi ở tầng văn bản chọn cả chuỗi theo mô hình bigram âm tiết có làm trơn, kết hợp chi phí kiểu gõ. Cùng chuỗi `ma` có thể chọn `ma` sau `con` hoặc `má` sau `ba` nếu corpus có hai ngữ cảnh ấy. Sửa lỗi dùng khoảng cách Levenshtein một phép chèn, xóa hoặc thay ký tự. Chế độ `auto` có thể nhận nhiều kiểu gõ trong một câu. `--corpus sentences.txt` thay corpus mẫu bằng dữ liệu UTF-8 của người dùng, mỗi dòng một câu.

Bộ chuyển đổi đính kèm phiên bản `5.0.0-audit-safe` có 758 dòng vần gốc, 336 mục vá và 56 nhóm mơ hồ theo `audit()`. Chế độ `cvss` trả các ứng viên gốc và cách đọc chuẩn trong `tokens`. Ví dụ `ses` có `sẽ` và `soec`. Mô hình ngữ cảnh có thể chọn cách đọc khác quy ước mặc định. [Bộ chuyển đổi và hàm tự kiểm tra](vendor/cvnss4-converter.js)

`textToSignal` trả đồng thời văn bản Unicode, mã CVNSS4.0, chuỗi Base27 chữ thường và dãy trit. Bảng Base27 là `abcdefghijklmnopqrstuvwxyz ` với khoảng trắng ở vị trí 26. Mỗi ký hiệu dùng ba chữ số cơ số 3, từ cao xuống thấp, trừ 1 cho từng chữ số để chuyển sang trit cân bằng. `signalToText` giải mã tín hiệu, đóng gói đường đi và đọc lại tiếng Việt. Bộ gõ bảo toàn khoảng cách và dấu câu trong văn bản. Cầu nối tín hiệu yêu cầu chuỗi sau chuyển mã chỉ gồm `a–z` và khoảng trắng, và báo lỗi nếu gặp ký tự khác. [Quy ước của B27](https://github.com/xulytiengviet/B27/blob/main/b27.cjs)

~~~js
import { trainNGram, DEFAULT_MODEL, recover, decodeFrame, forwardBackward } from "./src/index.js";

const clean = [[-1, -1, 0, 1], [0, 1, 1, 1]];
const model = { ...DEFAULT_MODEL, ngram: trainNGram(clean, { order: 3 }), weight: 0.35 };
const received = [-1, 0, 1, 1];
const { path, cost, frame } = recover(received, model, { method: "astar" });
const { posterior, logLikelihood } = forwardBackward(received, model);
console.log(path, cost, decodeFrame(frame), posterior, logLikelihood);
~~~

## Áp dụng vào dự án

| Bài toán | Dữ liệu và thao tác | Kết quả cần kiểm tra |
|---|---|---|
| Làm sạch chuỗi trạng thái cảm biến | Quy đổi số đo về ba trạng thái với ngưỡng đã hiệu chỉnh tại trạm. Dùng chuỗi sạch cho N-gram và các chuỗi quan sát riêng cho Baum–Welch. Chạy `decode` hoặc `infer` trên các đợt đo mới. | So đường MAP với nhãn thực địa, đo tỷ lệ sai trước/sau giải mã. Dùng hậu nghiệm để xem lại các vị trí còn mơ hồ. |
| Gợi ý khi nhập liệu tiếng Việt | Chuẩn bị `sentences.txt` có dấu, mỗi dòng một câu của lĩnh vực. Chạy `node bin/kifa.js ime "ba ma" --corpus sentences.txt` hoặc `predict "sinh" --corpus sentences.txt`. | Đối chiếu chính tả và thứ tự gợi ý với câu đã gán nhãn trên tập kiểm tra riêng. |
| Truyền và lưu chuỗi Base27 | Dùng `textToSignal` ở đầu phát, `signalToText` ở đầu nhận. Trường `frame` chứa đường giải mã ở dạng KTF1. Với dữ liệu trit đã sạch, dùng trực tiếp `encodeFrame`. | So `decodeFrame(frame)` với đường đã đóng gói. Đo tổng số byte, gồm cả tiêu đề và bảng mã. |

Trong một trang web khác, có thể nhập mô-đun ES trực tiếp từ bản Pages. Ví dụ sau chạy trong thẻ `<script type="module">`.

~~~js
import { createIME, decode } from "https://xulytiengviet.github.io/kifa/src/index.js";

const ime = createIME(["con ma đi", "ba má về", "ba má tôi"]);
console.log(ime.restore("ba ma", { mode: "plain" }).text); // ba má
console.log(decode([-1, 0, 1, 1], undefined, { method: "astar" }).path);
~~~

## Định dạng nén KTF1

Với đủ ba ký hiệu nguồn, cây Huffman ba nhánh cho từng trit chỉ tạo từ mã dài một chữ số. KiFa gom **ba trit thành một ký hiệu** trong bảng 27 phần tử, rồi học mã Huffman ba nhánh theo tần suất khối. Bảng có số lá chẵn được bổ sung một lá giả có tần suất 0. Từ mã có độ dài thay đổi và dùng chữ số `0,1,2`. Năm chữ số được đóng vào một byte. Chế độ `auto` so sánh toàn bộ kích thước khung, kể cả bảng mã, và chọn dạng thô nếu bằng nhau.

| Vị trí byte | Kiểu | Nội dung |
|---|---|---|
| 0–3 | ASCII | `KTF1` |
| 4 | u8 | 0 cho dạng thô, 1 cho Huffman khối |
| 5–8 | u32 big-endian | Số trit nguồn |
| 9–12 | u32 big-endian | Số chữ số tam phân trong payload |
| Từ 13, riêng chế độ 1 | u8 rồi các cặp u8 | Số ký hiệu, sau đó từng cặp (ID khối, độ dài mã) theo ID tăng dần |
| Phần còn lại | byte | Năm chữ số mỗi byte, chữ số đầu có trọng số 81, đệm 0 bên phải |

Mã chính tắc được cấp theo thứ tự (độ dài, ID), bắt đầu từ 0. Bảng có một ký hiệu dùng mã `0`. Khối cuối thiếu trit được đệm chữ số 0 và cắt lại theo độ dài nguồn. `decodeFrame(encodeFrame(path))` trả chính xác `path`. Tín hiệu trước khi nhiễu và chính tả Quốc ngữ gốc là các đại lượng cần suy đoán. Các dãy byte mẫu, các trường hợp cắt cụt và kiểm tra đệm nằm trong [kiểm thử KTF1](test/codec.test.js).

## Kiểm chứng và số đo

Bộ kiểm thử vét cạn cả 81 chuỗi quan sát dài bốn trit. Với mỗi quan sát, nó liệt kê đủ 81 đường ẩn và đối chiếu chi phí MAP, tổng xác suất quan sát và từng hàng hậu nghiệm. Một phép vét cạn riêng đối chiếu trực tiếp ba bảng tham số sau một bước EM. [Kiểm thử HMM](test/hmm.test.js)

Benchmark dùng 24 chuỗi sạch để học N-gram và 32 chuỗi kiểm tra độc lập, mỗi chuỗi 96 trit. Nguồn mô phỏng dùng HMM có xác suất giữ trạng thái 0,85 và xác suất phát đúng trit 0,78. Hai hạt giống lần lượt là `20261206` và `20261207`.

| Trên 3.072 trit kiểm tra | Số trit sai so với chuỗi sạch | Số nút mở |
|---|---:|---:|
| Quan sát đầu vào | 679 (22,10%) | — |
| Viterbi, HMM thuần (λ = 0) | 407 (13,25%) | — |
| Viterbi (λ = 0,35) | 420 (13,67%) | 27.200 |
| Dijkstra (λ = 0,35) | 420 (13,67%) | 26.017 |
| A* (λ = 0,35) | 420 (13,67%) | 25.555 |

Gộp các đường đã khôi phục vào một khung cho **388 byte** ở dạng Huffman và **628 byte** ở dạng thô, tính cả tiêu đề. Các số liệu này mô tả bộ tín hiệu tổng hợp có hạt giống cố định. Chất lượng gõ tiếng Việt trên corpus độc lập và độ chính xác trên dữ liệu cảm biến thực tế chưa được đo. [Mã tái lập benchmark](examples/benchmark.js)

## Kiểm thử và phát hành

`npm test` chạy các đối chiếu thuật toán, kiểm tra KTF1, CLI và điều kiện nghiệm thu. `npm run test:package` đóng gói và cài tarball vào dự án ESM riêng ở chế độ ngoại tuyến. Thêm `-- --types` khi có TypeScript. `npm run test:browser` kiểm tra giao diện thật tại 1280, 390 và 320 px ở địa chỉ loopback dưới tiền tố `/kifa/`. Đặt `KIFA_BROWSER` tới Chromium/Chrome nếu lệnh `google-chrome` không có trong PATH. Trong CI các job chỉ có quyền đọc nội dung kho. CI chạy khi mở pull request hoặc cập nhật `main`; kết quả phải đối chiếu theo từng commit.

Người phát hành kiểm tra báo cáo của commit bằng `npm run release:check -- /path/to/report.json`. Lệnh yêu cầu SHA-256 đã được người nghiệm thu duyệt từ kênh riêng. Chỉ khi tất cả ca đều đạt và mọi phát hiện đã được đóng, luồng `release:pages` mới cập nhật đồng thời `main` và `gh-pages`. Tài liệu nghiệm thu nêu phạm vi của cổng cục bộ và quyền ghi trực tiếp trên GitHub. Ngoại lệ công khai RC không thay thế nghiệm thu chính thức. SDK vẫn là gói private, cài từ tarball, chưa phát hành lên npm. [Quy trình nghiệm thu](docs/security-review.md)

## Tài liệu tham khảo

- HMM, Viterbi và ước lượng tham số bằng EM. [Jurafsky & Martin, Hidden Markov Models](https://web.stanford.edu/~jurafsky/slp3/A.pdf)
- Tìm đường Viterbi bằng Dijkstra và chi phí log âm. [Valhalla Meili, Algorithms](https://valhalla.github.io/valhalla/meili/algorithms/)
- HMM ba trạng thái trong Rust. [SuperInstance, ternary-viterbi](https://github.com/SuperInstance/ternary-viterbi/blob/master/src/lib.rs)
- Quy ước gõ tiếng Việt. [Hướng dẫn UniKey](https://www.unikey.org/support/ukmanual.html)

Lõi tìm kiếm, học, đóng gói và bộ gõ trong kho này được viết cho KiFa. Tệp converter được giữ nguyên theo bản cung cấp, SHA-256 `8137cdf0949444f5e7cec215befc9391d768701c9dafc5f93adcf3d0e58ba708`.

## Published Vcorplus model — Public RC
The actual trained model is committed at `models/vcorplus.json` (10,153,087 bytes, SHA-256 `6f5a03f8df70b3439027b907630ef9607ba9c764d67ab32fd3bbf7f8c71db0c3`), alongside manifest and full report. The browser automatically loads and verifies it when opening Bộ gõ; default plain mode uses this model, not a sample. Fail closed if model fails; sample only by explicit selection or other typing modes. Held-out sample 773 spans / 7,671 units: SER 8.02%, folded SER synthetic typo 2.18%, candidate recall 99.78%. Targets <5% and <2% not met. Model assets CC BY-SA 4.0 as described in models/README.md; source code MIT. This is not Stable.

Quality promotion: `npm run gate:quality` checks the report against the actual model SHA-256 and exits nonzero unless both SER <5% and synthetic folded SER <2%. Current RC intentionally fails quality promotion. Even PASS on this benchmark is not a guarantee on arbitrary documents; fresh human GOLD and independent review remain required.

## Signal-first architecture (0.4 RC)
[Signal / Edge / Codec / Language](docs/signal-core.md). Run `npm run bench:signal` for five synthetic scenarios and `npm test` for core invariants. Field, biosignal and embedded validation remain open. Language model stays Vcorplus 20M, with current quality gate unmet.

## KiFa Universal 0.5 RC
[Open specification](spec/README.md) · [Readiness](docs/readiness.md). General finite-state discrete HMM, MAP / posterior / cost objectives, missing observations, bounded resources. Ternary specialization remains. Run `npm run test:conformance` (Python oracle), `npm run test:fuzz -- 1000000`, `npm run gate:stable -- REPORT` (external approved evidence required). Owner RC exception is not Stable bypass. No claim of 90/100 yet.

Native reference: [C11 MAP ABI](native/c/README.md), checked against the Python oracle on Linux. No native package registry release yet.

[Universal real-data benchmark](models/occupancy-benchmark.json): UCI Occupancy Detection (CC BY 4.0), 12,417 original test records. 44 tests, 160 exhaustive JS/Python and C MAP cases, 300 KTF1 vectors, 1M fuzz mutations passed in CI run 47751922361. No general performance or 90/100 claim.

## KiFa 0.6 RC — Universal Adaptive Reconstruction
[Research profile](docs/reconstruction.md) · [KRF1/KRD1 specification](spec/0006-reconstruction.md). Exact reconstruction with shared fixed blocks, sparse residual, bounded periodic recipe, Base27/KTF1 and reversible CVNSS4.0. Run npm run bench:reconstruction. No claim to reproduce Jan Sloot or exceed information bounds.

Measured reconstruction: [8 exact roundtrips](models/reconstruction-benchmark.json), 49 tests and five CI jobs passed (47763091145). CVNSS converter SHA-256 matches supplied version 5.0.0-audit-safe. Shared exact 32768→1609 bytes plus 4104-byte KRD1; random 32768→32841; CVNSS residual 16966→8200, Brotli 480. Do not claim general superiority. 

### v0.7 predictive profile
KRP1 uses deterministic N-gram or integer HMM, modulo-three residual and KTF1. Exact model SHA-256 and output SHA-256. [Specification](spec/0007-predictive.md).

### v0.8 neural profile
464-byte KPM1 tiny ternary autoregressive classifier, integer inference, deterministic training. Not Microsoft BitNet or a Transformer. [Neural profile](spec/0008-neural.md).

### v0.9 knowledge profile
KKS1 immutable SHA-256 chunks, versioned manifests, delta synchronization and transactional import. In-memory reference; no remote server. [Specification](spec/0009-knowledge.md).

## KiFa Universal 1.0 RC
[Unified profile](spec/0010-universal.md): `universalEncode` chooses smallest full KRF1/KUF1 among supplied predictors and raw fallback; `knowledgeOptions` binds shared data to KKS1 snapshot. C11 predictive transform, 120 cross-language vectors and scoped reconstruction fuzz. External BitNet weights/LLM, hardware, independent pentest and external reproduction not complete. Public RC only.

### 1.0 RC published shared models
[Measured benchmark](models/universal-benchmark.json) includes four snapshot records (three distinct roots), model and manifest costs. [Demo snapshot](models/universal-knowledge.json) is pinned in the browser and verified before use. `npm run test:universal-release` verifies persisted snapshots. CI 47766120215: 57 tests, five jobs, 120 predictive C/JS vectors and 10,000 mutated reconstruction frames rejected. UCI CSV prefixes only; no claim of compression superiority or independent certification.

## Unified CVNSS4.0 ecosystem — contract v1

CVNSS4.0 là DNA ngôn ngữ; Base27 và Trit là nền tảng toán học; TinyKk là lõi trí tuệ cấu trúc; ViNano là nhà máy huấn luyện và chưng cất mô hình sinh; KiFa là cơ chế suy luận; Vcorplus là nền tảng dữ liệu; KokaKola là hướng phát triển compiler và native execution.

**Vai trò của kho này:** Cơ chế suy luận / probabilistic inference. Sử dụng đồ thị ứng viên, xác suất và chi phí đã khai báo; giữ các mã CVNSS nhập nhằng đến bước xếp hạng. Không bảo đảm tối ưu ngoài lưới đã định nghĩa.

[Hợp đồng máy đọc v1.0.0 (immutable revision)](https://github.com/xulytiengviet/TinyKk/blob/322d3dea0b97df5a0da448cdecf4a9a5ebca7b6c/specs/unified-ecosystem.v1.json) · [Registry hiện hành](https://github.com/xulytiengviet/TinyKk/blob/main/specs/unified-ecosystem.v1.json) · [Verifier](https://github.com/xulytiengviet/TinyKk/blob/main/scripts/verify_unified_ecosystem.py).

Trao đổi nguyên văn CQN/UTF-8 và feature IDs có fingerprint; token IDs, trọng số, model ABI, wire formats và native ABI vẫn độc lập. Các pin và giấy phép hiện hữu giữ nguyên. Hợp đồng kiến trúc không phải bằng chứng CI, huấn luyện, hiệu năng hay tương thích runtime hoàn chỉnh.
