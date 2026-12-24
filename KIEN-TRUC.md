# SE Snake Quest · Kiến trúc web game ôn tập khoa học

**Bản cập nhật 0.5 · Trung tâm SE**. Đã triển khai phòng, ngân hàng, đấu trường, câu hỏi, Boss, tổng kết, báo cáo và củng cố.

## Tổng kết và dữ liệu đánh giá

report.ts tính kết quả từ bản đề và bài làm trong SQLite. Xếp hạng dùng độ dài cuối cùng, các danh hiệu giữ đồng hạng. report-types.ts định nghĩa thống kê công khai và lịch sử riêng. Máy chủ chỉ gửi báo cáo có bài làm đầy đủ cho Host, thống kê cá nhân cho đúng Player và bảng tổng hợp cho Display.

Lượt củng cố lưu trong mảng reviews của quizzes, cùng hạn nộp, bài làm, trạng thái và phần chữa bài được công khai. Máy chủ dùng nhánh lệnh review riêng, không sửa answers hay điểm của ván chính. Bản gốc có thời gian nộp, nhật ký chấm và ảnh chụp độ dài sau công bố để đối chiếu kết quả từng trạm. Các bản ghi cũ thiếu lịch sử độ dài giữ trống thay vì suy đoán.

Mặc định quyền quản lý ngân hàng và tạo phòng giới hạn ở máy giáo viên với PIN. Bản trực tuyến có thể bật SE_REMOTE_HOST và khai báo PUBLIC_ORIGIN, kết hợp HTTPS theo HUONG-DAN-TRIEN-KHAI.md.

Giáo viên mở phòng trên máy tính, chiếu mã QR và điều khiển nhịp học. Mỗi học sinh dùng trình duyệt để nuôi một con rắn qua ba trạm kiến thức. Sau mỗi trạm, cả lớp cùng đánh Boss. Cuối buổi, màn hình chung hiển thị thành tích cá nhân và kết quả hợp tác.

**Khuyến nghị** dùng một ứng dụng web với ba giao diện, một máy chủ Node.js và một tệp SQLite trên máy giáo viên. Máy chủ giữ luật chơi và đồng hồ. Các thiết bị tự vẽ chuyển động. Cách này giảm lưu lượng Wi‑Fi và cho phép tổ chức buổi học không phụ thuộc Internet nếu mạng nội bộ cho phép các thiết bị truy cập máy chủ.

## Ngân hàng và phiên bản đề

Trang /bank và API /api/library chỉ cho phép quản lý trên máy giáo viên với PIN. Bảng games lưu mã, tên, phiên bản, thời điểm sửa và nội dung JSON. Máy chủ kiểm tra phiên bản trước khi ghi và mở phòng. Khi tạo phòng, máy chủ sao chép bộ đã lưu vào quizzes. Bộ mẫu 24 câu là mặc định. Mẫu 27 câu và phòng cũ vẫn dùng được. Các số lượng dưới đây là mặc định, tiến trình thực tế dựa vào vai trò và danh sách từng trạm.

## 1. Phạm vi đã xác định

| Thứ tự | Trạm | Thời lượng mặc định | Câu tại trạm | Sau trạm |
| --- | --- | --- | --- | --- |
| 1 | Vật lí | 15 phút | 3 chung, 1 thử thách, 1 phục hồi | Boss 1 gồm 3 câu |
| 2 | Hóa học | 15 phút | 3 chung, 1 thử thách, 1 phục hồi | Boss 2 gồm 3 câu |
| 3 | Sinh học | 15 phút | 3 chung, 1 thử thách, 1 phục hồi | Boss 3 gồm 3 câu |

Một ván đầy đủ có **24 lượt câu hỏi**, gồm 15 lượt tại trạm và 9 lượt Boss. Ba trạm chiếm 45 phút theo mặc định. Cần tính thêm thời gian vào phòng, chuyển cảnh, thảo luận và đánh Boss nếu dùng lịch đề xuất bên dưới.

Game cần đồng bộ ít nhất 3 học sinh trên các thiết bị riêng, bên cạnh Host và Display. Mỗi em có một con rắn tự di chuyển, thay đổi độ dài theo kết quả trả lời. Toàn bộ giao diện dùng tiếng Việt, hỗ trợ máy tính, iPad và điện thoại.

## 2. Luật đề xuất để chạy thử

Các thông số dưới đây cần được giáo viên đánh giá sau buổi thử. Lưu chúng trong cấu hình có phiên bản và cố định khi bắt đầu ván.

| Quyết định | Mặc định đề xuất | Lý do |
| --- | --- | --- |
| Nhịp chơi | Cùng một câu, nộp riêng. Hỗ trợ trắc nghiệm, đúng/sai, trả lời ngắn, tính toán, tự luận và hình ảnh. | Chấm theo kết quả, không theo tốc độ. |
| Thời gian trạm | 5 câu mặc định chia sẻ đồng hồ 1–120 phút, mặc định 15 phút. | Tính liên tục từ khi mở câu đầu, kể cả lúc chữa bài. |
| Thời gian Boss | Tách khỏi 15 phút, mặc định 60 giây mỗi câu. | Tổng thời gian trả lời tối đa là 54 phút, chưa gồm phần giáo viên điều phối. |
| Đua cá nhân | Khởi đầu 5 đốt ngoài đầu. Chung đúng +1, thử thách đúng +2, sai hoặc bỏ trống 0. Phục hồi đúng +1 nếu sai hoặc bỏ lỡ ít nhất 1 câu chung tại trạm. | Tối đa 5 đốt cá nhân mỗi trạm theo mẫu mới. |
| Đồng đội | Mặc định 60 HP, đúng gây 10 sát thương, sai mất 1 đốt cá nhân, bỏ trống không đổi. Khi thắng mỗi người nhận 2 đốt sau câu cuối. | Giáo viên đặt riêng HP, sát thương, mức phạt, thưởng và thời gian trước từng trận. |
| Kết thúc Boss | Luôn chơi đủ 3 câu. Máu thấp nhất là 0. Tiếp tục ghi nhận số câu đúng sau khi Boss hết máu. Thua vẫn đi tiếp. | Không mất nội dung ôn tập. Tổng kết riêng số Boss đã thắng và bảng xếp hạng cá nhân. |

**Ví dụ.** Một em đúng, sai, đúng ở ba câu chung, đúng thử thách và phục hồi. Độ dài lần lượt là 5 → 6 → 6 → 7 → 9 → 10. Em đúng cả năm câu cũng có 10 đốt vì chỉ ôn tập ở câu cuối.

Giáo viên bắt đầu từng trận sau khi đã chấm xong. Máy chủ lưu cấu hình, HP và lịch sử câu Boss riêng với câu cá nhân trong cùng bản ghi quizzes. Mỗi lần chốt, máy chủ kiểm tra phiên bản rồi cập nhật máu, kết quả và độ dài trong một giao dịch SQLite. Nếu câu cuối vừa trừ vừa thưởng, máy chủ gửi độ dài sau trừ để hoạt ảnh thể hiện đúng thứ tự trước khi vẽ độ dài cuối. Kết nối lại nhận trạng thái đã lưu, không chấm lại.

## 3. Trải nghiệm theo vai trò

| Giao diện | Trước ván | Trong ván | Cuối ván |
| --- | --- | --- | --- |
| Host · /host | Chọn bộ đề, đặt giờ, tạo phòng, mở Display, kiểm tra danh sách | Xem số em đã nộp và mất kết nối, tạm dừng, tiếp tục, khóa câu, chữa bài, chuyển lượt | Xem kết quả, kết thúc phòng hoặc tạo ván mới |
| Display · /display | Hiện QR, mã phòng và tên các em đã vào | Đấu trường, tiến độ 3 trạm, đồng hồ, câu hỏi, số bài đã nhận, máu Boss. Chỉ hiện đáp án sau khi khóa | Tuyên dương cá nhân và cả lớp |
| Player · /play | Quét QR hoặc nhập mã, chọn biệt danh và màu rắn | Xem câu hỏi, chọn và xác nhận, nhận trạng thái nộp, xem giải thích và thay đổi độ dài | Xem hạng, độ dài và đóng góp cho đội |

**Bố cục.** Màn chiếu ngang 16∶9 dành vùng lớn cho đấu trường, thu nhỏ khi cần đọc câu dài. Trên điện thoại dọc, ưu tiên câu hỏi và các nút đáp án cao ít nhất 48 px, đưa rắn cá nhân vào thanh tiến độ. iPad dùng hai cột khi đủ rộng. Host có nút chính theo trạng thái hiện tại, yêu cầu xác nhận khi kết thúc sớm.

**Phong cách.** Dùng nền xanh chàm, đường viền arcade sáng, biểu tượng tia chớp vàng cho Vật lí, bình thí nghiệm xanh ngọc cho Hóa học và lá xanh cho Sinh học. Phân biệt rắn bằng cả tên, màu và họa tiết. Dùng chữ có đủ dấu tiếng Việt, nhãn A–D, biểu tượng kèm chữ cho đúng/sai, tùy chọn giảm chuyển động và tắt âm. Không đọc tên thật hay công khai lựa chọn sai của từng em.

## 4. Thành phần kỹ thuật

~~~text
 Máy giáo viên                       Máy chiếu                 Thiết bị học sinh
 Host trên trình duyệt               Display chỉ xem           Player × N
          └───────────────────────────────┼───────────────────────────┘
                            HTTP + Socket.IO qua Wi‑Fi
                                          │
                         Node.js + TypeScript + Express
                       Phân quyền · điều phối theo phòng
                         Luật chơi · chấm bài · thời gian
                                │                 │
                         SQLite cục bộ      Bộ đề riêng trên máy chủ
~~~

| Lớp | Lựa chọn | Trách nhiệm |
| --- | --- | --- |
| Frontend | Vite, TypeScript, HTML, CSS, Canvas 2D | Dùng chung kết nối, đồng hồ và giao diện câu hỏi. Tách màn hình theo vai trò. Canvas chỉ vẽ đấu trường, nút và nội dung học dùng HTML. |
| Backend | Node.js, Express, Socket.IO | Phục vụ bản web đã đóng gói, tạo phiên, nhận lệnh, kiểm tra quyền, phát trạng thái. Một tiến trình quản lý nhiều phòng độc lập. |
| Miền trò chơi | Các hàm TypeScript độc lập | Tính độ dài, máu Boss, xếp hạng và bước tiếp theo. Kiểm thử được mà không mở trình duyệt. |
| Lưu trữ | SQLite trên ổ đĩa máy chủ, bộ đề JSON có phiên bản | Lưu trạng thái qua lần khởi động lại, không cần vận hành thêm dịch vụ cơ sở dữ liệu. |

**Chuyển động rắn.** Máy chủ gửi mã rắn, hạt giống tạo đường đi, độ dài và thời gian chơi đã trôi qua. Canvas trên mỗi máy tính vị trí từ cùng đường đi tuần hoàn trong hệ tọa độ chuẩn, rồi co giãn theo màn hình. Khi tạm dừng, thời gian chơi đứng yên. Hiệu ứng mọc đốt chỉ chạy khi nhận kết quả mới. Không truyền vị trí theo từng khung hình. Va chạm chỉ là hiệu ứng, không làm mất điểm. Nếu bổ sung va chạm tính điểm sau này, máy chủ phải tính cả chuyển động.

## 5. Vòng đời và đồng bộ phòng

Một phòng tương ứng một ván. Mã ngắn dùng để tìm phòng, mã nội bộ dùng để định danh ván. Đề xuất cho phép bắt đầu từ 3 em, khóa đăng ký mới sau khi bắt đầu và luôn cho người đã có phiên hợp lệ vào lại.

~~~text
Sảnh → Giới thiệu trạm → [Mở câu → Khóa và chữa bài] × 5
                       → Giới thiệu Boss → [Mở câu → Khóa và chữa bài] × 3
                       → Kết quả Boss → Trạm tiếp theo hoặc Tổng kết → Đóng phòng
~~~

Giáo viên mở, khóa, chấm, công bố và chuyển câu. Hết giờ khóa các lượt còn lại. Máy chủ giữ bài đã nộp và chặn công bố nếu còn bài chờ chấm. Chỉ Host được chuyển tới bước chuẩn bị Boss sau công bố hoặc khi hết giờ giữa hai câu.

### Giao thức câu hỏi

- HTTP tạo phòng và cấp phiên. Socket.IO gửi state công khai cho đấu trường. Sự kiện quiz được tạo riêng theo vai trò và danh tính của từng kết nối. Host nhận gợi ý và danh sách bài sau khóa. Player nhận bài của mình. Display chỉ nhận câu và phần chữa bài được công khai.
- quiz:action kiểm tra vai trò, phiên bản lượt và hạn nộp. Mỗi học sinh chỉ nộp một lần. Mỗi thao tác của giáo viên tăng phiên bản. Công bố và sửa điểm cập nhật SQLite trong một giao dịch. Đồng hồ đối chiếu giờ máy chủ qua sự kiện clock mỗi 15 giây và khi quay lại tab.
- Hiện dùng bảng rooms, players và quizzes. Mỗi phòng có một bản ghi quizzes gồm đề, bài làm, trạng thái, thời hạn và điểm đã cấp. Mô hình chuẩn hóa ở mục 6 dành cho bước mở rộng.

### Xử lý gián đoạn

| Tình huống | Cách xử lý đề xuất |
| --- | --- |
| Học sinh tải lại trang hoặc đổi Wi‑Fi | Dùng phiên đã cấp để trở về đúng rắn và trạng thái đã nộp. Không dùng biệt danh làm bằng chứng sở hữu. Host có thể cấp mã ghép lại một lần khi đổi máy. |
| Display mất kết nối | Hiện “Đang kết nối lại”, lấy trạng thái mới khi trở lại. Ván vẫn chạy. |
| Host mất kết nối | Đồng hồ tiếp tục chạy và tự khóa khi hết giờ. Chờ giáo viên kết nối lại để chấm và công bố. |
| Máy chủ khởi động lại | Khôi phục đề, bài và mốc hết giờ tuyệt đối từ SQLite. Kiểm tra hết giờ trước khi nhận bài. |
| Không ghi được dữ liệu | Dừng nhận bài, báo Host và giữ nguyên trạng thái đã lưu. Không trả biên nhận thành công cho dữ liệu chưa ghi. |

## 6. Dữ liệu và phân quyền

| Bảng | Trường chính | Ràng buộc |
| --- | --- | --- |
| rooms | id, code, phase, station, round_id, revision, ends_at, remaining_ms, rules_json, pack_version, boss_hp, boss_roster_json | Mã phòng đang hoạt động là duy nhất. Lưu cả trạng thái tạm dừng và thời gian hoạt ảnh. |
| players | id, room_id, nickname, skin, length, joined_at | Biệt danh duy nhất trong phòng sau khi chuẩn hóa. Mất kết nối không xóa người chơi. |
| sessions | id, room_id, role, player_id, token_hash, expires_at | Phiên giới hạn theo phòng, vai trò và thời hạn. Có thể thu hồi. |
| rounds | id, room_id, ordinal, station, kind, question_json, opened_at, closed_at, scored_at | Duy nhất theo phòng và số thứ tự 1–24. Lưu bản sao câu hỏi riêng để bộ đề sửa sau đó không ảnh hưởng ván. |
| answers | round_id, player_id, request_id, option_id, received_at, correct, length_delta, damage | Khóa chính ghép theo lượt và người chơi. Lưu kết quả để đối soát sau ván. |
| commands | room_id, command_id, resulting_revision | Chống thực thi lặp khi Host bấm hai lần hoặc gửi lại. |

**Bộ đề.** Mỗi câu có mã, môn, loại, nội dung, lựa chọn có mã riêng, đáp án, giải thích và nguồn. Kiểm tra đủ cơ cấu 5 + 3 mỗi môn, mã không trùng, có đúng một lựa chọn đúng và tài nguyên đính kèm đọc được trước khi tạo ván. Có thể biên tập từ ngân hàng câu hỏi hiện có của SE sau khi kiểm tra khối lớp, công thức, hình và đáp án. Không tự động đưa toàn bộ ngân hàng lên trình duyệt.

**Quyền truy cập.** Mặc định chỉ cho tạo Host từ máy chủ cục bộ có mã giáo viên. Host cấp liên kết chỉ xem riêng cho Display. QR học sinh chỉ chứa địa chỉ tham gia và mã phòng. Máy chủ kiểm tra từng lệnh, giới hạn thử mã và tần suất gửi, chỉ gửi các trường được phép cho mỗi vai trò. Không gửi đáp án, lời giải, câu tiếp theo hoặc mã phiên của người khác trước khi được phép công bố.

**Dữ liệu lớp học.** Dùng biệt danh, không yêu cầu email hoặc số điện thoại. Đề xuất xóa phiên khi đóng phòng và tự xóa dữ liệu chi tiết sau 7 ngày, chờ SE xác nhận thời hạn. Không đặt SQLite, bộ đề gốc hoặc bản sao lưu trong thư mục web công khai.

## 7. Cấu trúc mã nguồn dự kiến

~~~text
se-snake-quest/
├── KIEN-TRUC.md
├── package.json                 Các lệnh phát triển, kiểm thử và chạy lớp
├── client/
│   ├── screens/                 host, display, player
│   ├── components/              Câu hỏi, đồng hồ, bảng hạng
│   ├── arena/                   Canvas, đường đi, hiệu ứng
│   ├── realtime/                Kết nối, phiên, khôi phục trạng thái
│   └── styles/                  Màu, chữ, bố cục responsive
├── server/
│   ├── http/                    Tạo phòng, tham gia, cấp phiên
│   ├── realtime/                Socket.IO, phân quyền, lọc dữ liệu
│   ├── rooms/                   Hàng đợi, đồng hồ, phục hồi
│   ├── game/                    Chuyển bước, chấm bài, Boss
│   └── db/                      Truy vấn, giao dịch, migrations
├── shared/                      Kiểu dữ liệu công khai và kiểm tra thông điệp
├── content/                     Bộ đề riêng có phiên bản
├── data/                        SQLite cục bộ, loại khỏi Git
└── tests/                       Luật chơi, tích hợp, nhiều thiết bị, tải
~~~

Cây trên là kế hoạch dài hạn. Hiện tại server.ts quản lý phòng, shared.ts định nghĩa dữ liệu chung và client/arena.ts vẽ đấu trường. Chế độ thử sử dụng phòng riêng có cờ practice và lệnh adjust chỉ dành cho Host. Máy chủ lưu điểm cùng độ dài trong một lần cập nhật, rồi phát trạng thái chính thức. Canvas chỉ diễn hoạt thay đổi độ dài.

## 8. Vận hành tại SE và mở rộng

1. **Trước buổi học**, kết nối máy giáo viên với mạng lớp, cắm nguồn và tắt chế độ ngủ trong giờ học. Chạy ứng dụng đã đóng gói sẵn, kiểm tra bộ đề và mở Host. Đóng gói phông, ảnh, âm thanh và thư viện để chạy khi mất Internet.
2. **Kiểm tra mạng**, dùng điện thoại thật quét QR chứa địa chỉ LAN của máy giáo viên. Không đưa localhost vào QR. Nếu Wi‑Fi khách cô lập thiết bị, dùng mạng lớp do SE quản lý hoặc triển khai máy chủ trực tuyến có HTTPS/WSS. Chỉ dùng HTTP nội bộ khi thử với dữ liệu giả trên mạng riêng tin cậy vì lưu lượng không được mã hóa.
3. **Khi chiếu**, dùng chính trang Host cho sân rắn, câu hỏi, chữa bài, Boss và vinh danh. Không cần chuyển tab hoặc mở Display. Backend chỉ gửi đáp án sau giai đoạn nhận bài để trang Host có thể chiếu an toàn.
4. **Sau buổi học**, đối chiếu kết quả và đóng phòng. Máy chủ có thể phục vụ phòng mới mà không trộn dữ liệu ván cũ.

**Chi phí và giới hạn.** Chạy trên thiết bị hiện có giúp tránh phí thuê máy chủ định kỳ. Máy giáo viên và Wi‑Fi là hai điểm phụ thuộc chính. Nếu cần nhiều lớp, thử chạy nhiều phòng độc lập trên một máy chủ có ổ đĩa bền vững. Đo độ trễ, thời gian ghi và tải CPU trước khi đổi kiến trúc. Khi cần nhiều tiến trình, phân công một tiến trình điều phối mỗi phòng, dùng PostgreSQL cho dữ liệu chung và bộ chuyển tiếp Socket.IO qua Redis để phát sự kiện giữa các tiến trình.

## 9. Kế hoạch triển khai và nghiệm thu

| Giai đoạn | Kết quả cần chứng minh |
| --- | --- |
| 1 · Phòng chơi | Một Host, một Display và 3 học sinh trên thiết bị riêng vào cùng phòng qua QR. Thử hai phòng để kiểm tra cách ly. Player không điều khiển được Host. |
| 2 · Một trạm mẫu | Chạy đủ 5 câu và 3 câu Boss. Đối chiếu ví dụ tại mục 2. Thử nộp trùng, nộp sát hạn, tạm dừng, mất mạng và tải lại trang. |
| 3 · Ván đầy đủ | Chạy đúng 24 lượt theo thứ tự, giữ độ dài qua các trạm, đặt lại máu mỗi Boss, kiểm tra cả thắng, thua, đồng hạng và khởi động lại máy chủ. |
| 4 · Thử tại lớp | Kiểm tra điện thoại dọc 360 px, iPad hai chiều và máy chiếu 1280 × 720. Thử 30 rồi 60 người chơi mô phỏng nộp gần đồng thời, sau đó đo lại trên Wi‑Fi thật. |

**Mục tiêu đo thử**, chưa phải cam kết năng lực. Ở mức 30 học sinh, ít nhất 95% lượt nộp nhận xác nhận trong 500 ms trên mạng lớp ổn định. Đồng hồ giữa các máy lệch dưới 1 giây sau đồng bộ. Không mất bài đã xác nhận, không cộng điểm trùng, không lộ đáp án trước khi khóa. Ghi lại cấu hình máy và mạng cùng kết quả để SE quyết định quy mô lớp phù hợp.


