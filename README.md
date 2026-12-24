# SE Snake Quest · Phòng chơi multiplayer

[Hướng dẫn chạy và triển khai](HUONG-DAN-TRIEN-KHAI.md) · [Hướng dẫn nhanh cho giáo viên](HUONG-DAN-GIAO-VIEN.md) · [Kết quả kiểm thử](BAO-CAO-KIEM-THU.md)

## Chơi trên website

Khi đã triển khai lên máy chủ online, giáo viên mở `/host`, học sinh mở `/play` trên cùng tên miền. Mỗi người có thể dùng một mạng Internet riêng. Website chạy trên máy chủ nên không cần giữ máy tính giáo viên bật để duy trì backend. Giáo viên vẫn cần mở trang Host để điều hành lớp.

Luồng mặc định: mở trạm một lần → học sinh làm 3 câu chung rồi tự chọn 2 câu thử thách và 1 câu phục hồi → giáo viên chữa bài, chốt điểm một lần → cả lớp đánh Boss. Giáo viên không cần mở và chấm từng câu cá nhân.

## Mở lớp trên Windows

1. Nhấp đúp **Khoi-dong.cmd** trong thư mục này. Giữ cửa sổ máy chủ mở. Máy hiện tại đã có bản build. Khi chuyển mã nguồn sang máy mới, cài Node.js 24 và kết nối Internet cho lần cài thư viện đầu tiên.
2. Trên máy giáo viên, mở [Host](http://localhost:3210/host), nhập PIN in trong cửa sổ máy chủ và chọn **Tạo phòng**. Giữ kín PIN. Mỗi lần khởi động máy chủ tạo PIN mới.
3. Chiếu chính trang Host lên màn hình lớp. Sân rắn, câu hỏi, chữa bài, Boss và vinh danh cùng nằm trên một trang; không cần mở tab trình chiếu.
4. Học sinh dùng chung mạng với máy chủ. Quét QR dưới mã phòng trên trang Host hoặc vào địa chỉ LAN có đuôi /play rồi nhập mã 6 ký tự. Chọn tên và màu rắn. Không dùng localhost trên điện thoại.
5. Chờ ít nhất 3 em trực tuyến rồi bấm **Bắt đầu trò chơi**. Phòng khóa đăng ký mới và chuyển sang đấu trường Vật lí. **Đóng phòng** kết thúc phiên trên mọi thiết bị. Dùng Ctrl+C để dừng máy chủ sau buổi học.

Nếu không vào được từ điện thoại, kiểm tra đúng IP, mạng có chặn giao tiếp giữa thiết bị hay không và quyền truy cập cổng TCP 3210 trên mạng riêng. Bản này dùng HTTP cho thử nghiệm trên LAN tin cậy. Không mở cổng ra Internet. Dùng biệt danh và không nhập thông tin cá nhân.

## Ngân hàng câu hỏi

1. Mở [Ngân hàng câu hỏi](http://localhost:3210/bank) trên máy giáo viên. Nhập PIN ở cửa sổ máy chủ. Mỗi lần mở lại trang cần nhập lại PIN.
2. Tạo bộ game gồm 3 trạm, mỗi trạm có 3 câu chung, 2 câu thử thách, 1 câu phục hồi và 3 câu Boss. Đặt tên riêng cho từng lớp. Trong thư viện có thể mở lại, nhân bản và xóa bộ đã lưu.
3. Chọn trạm, thêm hoặc sửa câu, chọn khối 6–9, chủ đề, vai trò, thời gian trả lời, nội dung, đáp án hoặc tiêu chí, giải thích và ghi nhớ. Câu chung có đồng hồ riêng, giới hạn thêm bởi thời gian còn lại của trạm. Các câu tự chọn dùng thời gian còn lại của trạm. Dùng ảnh PNG, JPEG, WebP, GIF tối đa 1 MB hoặc đường dẫn HTTPS. Chọn ảnh từ máy để dạy khi mất Internet.
4. Dùng **Xem trước** để kiểm tra giao diện điện thoại, **Sao chép** để nhân câu và ↑ ↓ để đổi thứ tự. Từng trạm cần ít nhất một câu cá nhân và một câu Boss. Đặt phục hồi sau tất cả câu chung và Boss cuối trạm. Có thể lưu nháp trước khi đạt điều kiện mở phòng.
5. Chọn **Cấu hình trận đấu**. Đặt 1–100 đốt ban đầu, số phút từng trạm và thưởng/phạt cá nhân theo vai trò (0–20 đốt). Cài đặt Boss nằm trong phần nâng cao, mặc định tự tính HP theo kết quả của lớp. Nhấn **Áp dụng** rồi **Lưu bộ game**. Nếu muốn giữ nguyên bản gốc, chọn **Lưu bản sao**.
6. Nhấn **Lưu & tạo phòng** để dùng cấu hình này. Mỗi phòng nhận một bản sao đề, thay đổi sau đó ở thư viện không ảnh hưởng đến phòng đã tạo. Bộ game lưu trên máy chủ trong SQLite và không bị xóa khi dọn phòng cũ.

### Nhập và sao lưu

- Tải [Excel mẫu](templates/SE-Snake-Quest.xlsx) hoặc [CSV UTF-8 mẫu](templates/SE-Snake-Quest.csv). Điền theo dòng mẫu, giữ nguyên tiêu đề, dùng trang tính đầu tiên và chỉ dán giá trị. Môn, loại câu và vai trò viết như mẫu. Trắc nghiệm có 4 phương án khác nhau, cột đáp án ghi nội dung đúng hoặc A–D. Đúng/sai dùng Đúng hoặc Sai. Cột cuối không bắt buộc, dùng mảng JSON cho đáp án ngắn thay thế.
- Trong mục **Nhập và sao lưu** cuối danh sách, chọn **Nhập thêm** hoặc **Nhập thay toàn bộ**. Tệp có lỗi được báo theo dòng trước khi nhập. Kiểm tra thứ tự, lưu lại sau khi nhập. Giới hạn 300 câu và 12 MB mỗi bộ. Ảnh trong bảng được đọc từ cột Ảnh, không đọc ảnh nổi trên trang tính.
- Excel và CSV lưu các câu hỏi. Tệp Excel giới hạn 32.767 ký tự mỗi ô. **Sao lưu JSON** giữ cả cấu hình và ảnh nhúng. Dùng **Khôi phục JSON** từ thư viện rồi lưu dưới tên mong muốn. Giữ các bản sao lưu riêng vì có chứa đáp án.

## Phạm vi phục hồi

SQLite trong data/quest.sqlite giữ trạng thái phòng, thời điểm bắt đầu, người chơi, điểm và độ dài. Trình duyệt chỉ lưu khóa phiên trong sessionStorage của tab. Khi mất mạng hãy giữ tab mở. Tải lại đúng tab sẽ lấy lại dữ liệu từ máy chủ. Đóng hẳn tab, xóa dữ liệu trình duyệt hoặc đổi máy chưa có quy trình cấp lại khóa. Phòng được dọn sau 7 ngày kể từ lúc tạo.

## Thử đấu trường độc lập

Trên Host, nhập PIN, đánh dấu **Thử hoạt ảnh với 3 rắn mẫu** rồi chọn **Tạo phòng**. Phòng thử mở thẳng đấu trường trên cùng trang Host. Chọn Mầm, Sao hoặc Sóng, nhập 1–20 đốt rồi bấm **Thêm** hoặc **Bớt**. Giới hạn phòng thử là 100 đốt mỗi rắn. Không cần học sinh đăng nhập. Phòng học thật không nhận lệnh điều chỉnh thử.

Mỗi rắn bắt đầu với 0 điểm và 5 đốt ngoài phần đầu. Mỗi đốt thực tăng hoặc giảm tương ứng 1 điểm trong phòng thử, tối thiểu 1 đốt (−4 điểm). Bảng số cập nhật ngay từ SQLite. Khi thưởng, rắn đuổi theo thức ăn trong khoảng 0,95 giây rồi hiện thêm đốt. Khi bị trừ, đuôi tỏa tia sáng. Các lần thay đổi liên tiếp được diễn lần lượt. Mở lại trang sẽ thấy ngay độ dài chính thức.

Bản cập nhật hiện chạy không âm thanh. Hiệu ứng ánh sáng, thức ăn và thay đổi đốt vẫn hoạt động.

## Điều hành ba trạm

1. Tạo phòng thường. Đặt thời lượng Vật lí, Hóa học và Sinh học từ 1 đến 120 phút, mặc định 15 phút mỗi trạm. Chiếu chính trang Host.
2. Khi đủ người, bắt đầu trò chơi rồi bấm **Bắt đầu trạm**. Máy chủ bắt đầu đồng hồ chung và đồng hồ câu riêng của từng học sinh. Tải lại trang không đặt lại các đồng hồ.
3. Mỗi em làm lần lượt 3 câu chung. Nộp hoặc hết thời gian câu hiện tại mới chuyển sang câu tiếp theo. Sau đó hiện 3 lựa chọn: thử thách 1, thử thách 2 và phục hồi. Các em chọn câu muốn làm hoặc bấm bỏ qua. Không thưởng tốc độ, chưa hiện đúng/sai và chưa cộng đốt trong lúc làm bài.
4. Giáo viên quan sát tất cả rắn cùng chạy trong một sân và tiến độ nộp bài. Hết giờ tự khóa hoặc giáo viên chọn **Kết thúc trạm & chữa bài**. Học sinh chỉ xem kết quả của chính mình.
5. Trong khu vực chữa bài ngay dưới sân, kiểm tra các bài đã được cộng điểm tự động. Bài cần chấm hiện sẵn; tích đúng/sai cập nhật đốt ngay, sửa lại chỉ tính chênh lệch. Có thể hiện/ẩn đáp án trên màn hình học sinh khi giảng. Bấm **Chốt điểm cả trạm** một lần. Nếu còn bài chờ chấm, chưa được chốt điểm hay chuyển Boss.
6. Học sinh xem lại câu đúng, câu sai, câu bỏ lỡ và số đốt chính thức đang cập nhật. Giáo viên chọn **Bắt đầu Boss** khi sẵn sàng.

Mặc định câu chung đúng +1 đốt, thử thách đúng +2 đốt, phục hồi đúng +1 đốt nếu đã sai hoặc bỏ lỡ ít nhất một câu chung trong trạm đó. Em đúng cả 3 câu chung vẫn được làm phục hồi để ôn tập nhưng không nhận thêm đốt. Sai hoặc bỏ trống không trừ đốt cá nhân theo cấu hình mặc định. Kết quả phục hồi không thay thế kết quả lần đầu.

[Bộ 18 câu mẫu](questions.ts) lưu trên máy chủ, sao chép vào SQLite khi tạo phòng. Kí hiệu A và Na phân biệt chữ hoa, chữ thường. Câu chữ có thể khai báo danh sách cách viết được chấp nhận. Bài tính nhận số thập phân dùng dấu phẩy hoặc dấu chấm. Hình minh họa nằm trong public. Chỉnh trong thư viện để tạo bộ game riêng.

## Boss Battle

Ba trận lần lượt gặp **Lõi Sấm**, **Bọt Độc** và **Mầm Gai**. Mỗi trận có [3 câu riêng](boss-questions.ts). Tại màn hình chuẩn bị, giáo viên có thể đổi các thông số của trận sắp chơi.

| Thông số                       | Mặc định         | Khoảng cho phép                                                            |
| ------------------------------ | ---------------- | -------------------------------------------------------------------------- |
| HP ban đầu                     | Tự tính theo lớp | HP thủ công 1–9999, không vượt khả năng gây sát thương của lớp trong 3 câu |
| Sát thương mỗi bài đúng        | 10               | 1–999                                                                      |
| Đốt mất mỗi bài sai            | 1                | 0–20                                                                       |
| Phạt tăng theo lượt sai        | 1, 2, 3          | Tổng 6 đốt nếu đủ; thân không dưới 1                                        |
| Đốt thưởng mỗi em khi thắng    | 2                | 0–20                                                                       |
| Giây trả lời mỗi câu           | 60               | 5–600                                                                      |

1. Bấm **Bắt đầu Boss · Mở câu 1**. Danh sách học sinh tham gia và HP ban đầu được khóa tại thời điểm này. Boss nằm ngoài đồng hồ trạm. Mỗi câu có đồng hồ riêng, mọi em nộp độc lập.
2. Hết giờ hoặc giáo viên kết thúc câu, máy chủ khóa nhận bài, công bố đáp án và xử lý đòn đánh nếu các bài đều đã chấm. Câu tự luận hoặc bài đặc biệt còn chờ giáo viên xử lý sẽ giữ trạng thái chờ. Trả lời đúng gây sát thương, không cộng đốt cá nhân. Sai chỉ trừ đốt của chính em đó, phạt lần lượt 1/2/3 đốt theo mặc định và thân không dưới 1 đốt; sai đủ ba câu thì bị hạ gục. Bỏ trống không gây sát thương, không tự bị phạt. Giáo viên có thể chọn **Miễn phạt kỹ thuật** cho bài gặp lỗi thiết bị.
3. Chơi đủ cả 3 câu, kể cả khi HP đã về 0. Các câu còn lại là đòn kết thúc. HP không âm. Chỉ sau câu thứ 3, nếu thắng, các thành viên còn trong phiên được thưởng thêm 2 đốt đúng một lần.
4. Sau câu Boss cuối, vinh danh Dũng sĩ có gây sát thương khi thắng và Vua rắn dài nhất, kể cả đồng hạng. Giáo viên có thể chuyển trạm hoặc kết thúc tại đây. Thua vẫn được chuyển trạm. Độ dài, điểm và lịch sử trả lời được giữ nguyên giữa các trạm; rắn bị hạ xuất hiện lại với số đốt còn lại, bộ đếm sai được đặt lại. Danh hiệu chỉ thuộc phiên này, không có hồ sơ lâu dài.

HP tự động dùng N học sinh lúc bắt đầu Boss và tỉ lệ R của các lượt chung/thử thách đã mở trên những em đó. Không tính phục hồi. R dưới 50% yêu cầu đúng ít nhất 55% của 3N lượt Boss; R từ 50% đến dưới 80% yêu cầu 2/3; R từ 80% yêu cầu 75%. Làm tròn lên số lượt cần đúng rồi nhân sát thương mỗi đáp án đúng (mặc định 10). Vì vậy, lớp trả lời đúng đủ 3 câu luôn hạ được Boss, kể cả khi đổi sát thương.

## Kiểm thử

Chạy `npm.cmd ci` nếu chưa cài, `npm.cmd run build` sau khi sửa mã và `npm.cmd test` với Chrome đã cài. Có thể đặt biến môi trường BROWSER thành msedge để chạy Edge. Kiểm thử dùng máy chủ loopback cổng 43219 và tệp SQLite riêng. Năm phiên độc lập cùng một phòng và một phiên Host ở phòng thứ hai. Kịch bản ghi điểm mẫu trực tiếp vào cơ sở dữ liệu thử để kiểm tra khôi phục sau tải lại và khởi động lại. Không có API sửa điểm từ trình duyệt.

## Tổng kết và củng cố cuối buổi

Sau Boss của trạm Sinh học, Host chọn Tổng kết. Xếp hạng dựa trên độ dài cuối cùng và giữ đồng hạng. Ba danh hiệu được tính từ độ dài, số câu phục hồi đúng đủ điều kiện và tỷ lệ đúng lần đầu. Đúng lần đầu bao gồm câu chung, thử thách và Boss, kể cả câu bỏ lỡ trong mẫu số. Câu phục hồi và lượt củng cố lưu riêng.

Host có bảng kết quả từng trạm, các câu hay sai, kiến thức cần củng cố và lịch sử từng học sinh. Học sinh chỉ xem thống kê chi tiết của chính mình. Display hiển thị bảng hạng, danh hiệu và kết quả Boss, không nhận báo cáo bài làm riêng.

Mở một câu trong báo cáo giáo viên, đặt thời gian và chọn Mở lại để củng cố. Khóa, chấm và công bố như một câu bình thường rồi Trở về tổng kết. Lượt củng cố không đổi điểm, không thay thế bài làm đầu tiên. Xuất Excel tám trang tính, CSV hoặc JSON để lưu báo cáo trước khi đóng phòng. Các phòng cũ thiếu thông tin độ dài lịch sử sẽ để trống trường đó.

Xem [kiến trúc](KIEN-TRUC.md), [kiểm thử luồng trạm mới](tests/self-flow.mjs), [kiểm thử luật Boss](tests/boss.mjs), [kiểm thử trình duyệt](tests/multiplayer.mjs) và [kiểm thử toàn hệ thống](tests/system.mjs).
