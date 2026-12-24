# SE Snake Quest · Báo cáo kiểm thử trước triển khai

Ngày kiểm thử 24/12/2026. Mã được biên dịch bằng TypeScript và Vite, chạy trên Windows với Node.js 24.23.0. Dùng Chrome headless, SQLite riêng cho từng bộ kiểm thử. Không dùng dữ liệu lớp thực.

## Bản cập nhật trạm tự làm và Boss động

Đã chạy thành công kiểm tra TypeScript, `tests/boss.mjs`, `tests/self-flow.mjs`, cùng các bài hồi quy luật trạm, báo cáo và củng cố. Bài kiểm tra luồng mới dùng 3 danh tính học sinh độc lập qua backend SQLite, đi hết Vật lí → Hóa học → Sinh học.

`tests/simple-ui.mjs` kiểm tra thao tác thực trên 5 phiên trình duyệt tách biệt, gồm Host, Display và 3 Player. Đã xác minh sân chung, câu bắt buộc riêng từng em, chọn/bỏ qua, chữa bài, phục hồi, chốt một lần, Boss đủ 3 câu, thưởng một lần, tải lại và chuyển trạm. Giao diện được kiểm tra ở kích thước điện thoại, iPad và máy tính. Bản này chạy không âm thanh do chưa lưu được tệp hiệu ứng từ dịch vụ Sound.

| Tình huống mới          | Kết quả xác minh                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| 3 câu chung bắt buộc    | Từng em tiến độc lập, không được chọn thử thách sớm hoặc nộp câu chưa mở                                   |
| Chọn/bỏ qua câu tự chọn | Hai thử thách và một phục hồi có trạng thái riêng, không cần giáo viên mở từng câu                         |
| Đồng hồ và tải lại      | Giữ mốc hết giờ trạm và câu riêng; hết giờ câu chung tự chuyển câu, hết giờ trạm khóa toàn bộ              |
| Giữ kín kết quả         | Trong lúc làm không phát đáp án, đúng/sai hay điểm cho Player; không phát bài riêng qua Display            |
| Chữa và chốt một lần    | Điểm tự chấm cộng khi chữa bài; bài cần chấm hiện trực tiếp, tích đúng/sai cập nhật ngay                          |
| Phục hồi                | Học sinh đúng đủ 3 câu chung được 0 đốt phục hồi; em sai hoặc bỏ lỡ được +1 khi phục hồi đúng              |
| Ghi dữ liệu thất bại    | Giả lập lỗi giữa lúc chốt trạm; trạng thái và điểm cùng rollback, thử lại chỉ cộng một lần                 |
| R trước Boss            | Chỉ đếm các lượt chung/thử thách đã mở của đội hình đã khóa, bỏ phục hồi và câu chưa chọn                  |
| HP động                 | 261 tổ hợp kết quả với N = 1, 2, 3, 5, 10, 30; kiểm tra mốc R = 50%, 80%, mẫu số 0 và làm tròn             |
| Khả năng thắng          | Mọi tổ hợp đều hạ Boss nếu cả lớp đúng đủ 3 câu; kiểm tra cả sát thương tùy chỉnh                          |
| HP thủ công             | Từ chối HP vượt tổng sát thương tối đa của cả lớp trong 3 câu                                              |
| Phạt và lỗi kỹ thuật    | Phạt tăng 1/2/3, thân tối thiểu 1; sai đủ ba bị hạ; miễn phạt hoàn lại phần đã trừ và cập nhật vinh danh |
| Boss hết HP sớm         | Không âm HP, vẫn đủ 3 câu; thưởng cuối trận một lần, từ chối chốt lặp                                      |
| Khóa câu Boss           | Khóa tay hoặc hết giờ tự công bố và áp dụng đòn đánh khi không còn bài chờ chấm                            |
| Chuyển trạm             | Giữ điểm và lịch sử; rắn bị hạ trở lại với thân còn lại; có thể tổng kết sau một trạm                          |
| Tương thích phòng cũ    | Các bài hồi quy dùng chế độ legacy riêng, không đổi chế độ mặc định của phòng mới                          |

Các kiểm tra backend mới không thay thế thử nghiệm 5 phiên trình duyệt của giao diện mới. Phần bên dưới ghi lại phạm vi và kịch bản hồi quy trình duyệt; cần chạy lại sau mỗi bản build có thay đổi giao diện.

## Mô hình lớp thử

Một phiên Host, một Display và ba học sinh có bộ nhớ phiên trình duyệt độc lập. Kích thước lần lượt gồm máy giáo viên 1366 × 768, Display 1280 × 720, điện thoại 360 × 800, iPad giả lập kích thước 768 × 1024 và máy tính học sinh 1366 × 768. Bộ multiplayer bổ sung còn kiểm tra các kích thước khác và hai phòng cùng lúc.

Đây là mô phỏng nhiều thiết bị trên cùng máy qua backend thật. Chưa thay thế kiểm thử Safari/iPad thật, Wi-Fi tại trung tâm hoặc kết nối Internet tới máy chủ triển khai.

## Các kịch bản đã đạt

| Tình huống                       | Kết quả được xác minh                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| Ba em nộp cùng lúc               | Ba bài riêng được lưu, không mất bài hoặc ghi nhầm người                                |
| Nộp lại, bấm liên tục            | 25 yêu cầu lặp không tạo thêm bài hoặc cộng điểm                                        |
| Giả khai danh tính trong gói nộp | Máy chủ dùng danh tính phiên, bỏ qua điểm và người chơi do client khai                  |
| Học sinh mất mạng và tải lại     | Phiên được khôi phục, điểm và tiến trình còn nguyên                                     |
| Giáo viên tải lại                | Câu đang mở và mốc hết giờ được giữ                                                     |
| Khởi động lại máy chủ            | SQLite phục hồi người chơi, thời điểm và trạng thái                                     |
| Đồng hồ hết giờ                  | Khóa nhận bài muộn, giữ bài đã nhận, xử lý phần chờ chấm                                |
| Điều chỉnh kết quả chấm          | Chỉ áp dụng phần điểm chênh lệch, giữ nhật ký điều chỉnh                                |
| Phục hồi                         | Không thưởng học sinh đúng tất cả câu chung, không sửa kết quả câu gốc                  |
| Boss hết HP sớm                  | Vẫn chơi đủ ba lượt, HP không âm, thưởng đúng một lần                                   |
| Trừ nhiều đốt                    | Không thấp hơn một đốt và không trừ cho người khác                                      |
| Chuyển trạm                      | Điểm và lịch sử được giữ, hỗ trợ số câu khác nhau từng trạm                             |
| Đồng bộ kết quả                  | Đối chiếu trạng thái Host, Display và ba Player                                         |
| Giao diện                        | Không tràn ngang trang ở các kích thước thử. Bảng chi tiết dài cuộn trong vùng riêng    |
| Quyền học sinh                   | Không điều khiển Host, chỉnh điểm, đổi trạng thái hoặc dùng khóa phòng khác             |
| Đáp án và bài làm                | Không phát đáp án trước công bố, không lộ bài làm người khác                            |
| Báo cáo                          | Host có bài chi tiết. Player chỉ có thống kê cá nhân. Display chỉ có tổng hợp công khai |
| Lượt củng cố                     | Tải lại, hết giờ, chấm tự luận, lưu riêng, không đổi điểm hay kết quả lần đầu           |
| Xuất báo cáo                     | Tải và đọc lại Excel, CSV, JSON, có dữ liệu củng cố                                     |
| Ngân hàng                        | Thêm, sửa, xóa, sao chép, sắp xếp, xem trước, nhập xuất và tái sử dụng bộ đã lưu        |
| Cấu hình website                 | Kiểm tra PUBLIC_ORIGIN, quyền giáo viên từ xa, proxy và đường dẫn SQLite                |
| Lỗi ghi dữ liệu                  | Giả lập lỗi SQLite. Cả trạng thái và điểm rollback cùng nhau. Thử lại cộng đúng một lần |

## Lỗi phát hiện và thay đổi đã áp dụng

- Lệnh Socket.IO có op sai kiểu dữ liệu có thể gây ngoại lệ. Đã kiểm tra đầu vào, từ chối gói sai và bảo vệ handler khỏi lỗi ghi.
- Một lần chạy xuất hiện lỗi giao dịch SQLite bị lỗi ROLLBACK che mất nguyên nhân gốc. Đã giữ nguyên lỗi ban đầu, thêm thời gian chờ khi SQLite bận và kiểm thử rollback có chủ đích. Các lượt chạy sau đạt. Chưa tái hiện được lỗi thoáng qua để xác định nguyên nhân gốc.
- Màn tổng kết Display còn cột trống do quy tắc CSS của màn câu hỏi. Đã sửa và kiểm tra thuộc tính bố cục thực tế bằng trình duyệt.
- Bảng xếp hạng điện thoại cần thu gọn. Đã dùng ba cột công khai và giữ số liệu học tập ở khu vực riêng.
- Tệp khởi động có thể giữ bản web cũ khi đã có dist. Đã tạo lại bản build mỗi lần chạy.
- Website HTTPS cần nhận origin đã cấu hình để đồng bộ và tạo QR đúng tên miền. Đã bổ sung cấu hình và mẫu vận hành.

## Cách chạy lại

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
```

Lệnh test gồm boss.mjs, self-flow.mjs, stations.mjs, report.mjs, review.mjs, config.mjs, library.mjs, multiplayer.mjs và system.mjs. Hai tệp đầu kiểm tra luồng trạm/Boss mới; các tệp còn lại giữ kiểm tra luật cũ, báo cáo, giao dịch, cấu hình, ngân hàng và thao tác trình duyệt. Các bài thử dùng cơ sở dữ liệu riêng và dọn tệp khi xong. Bài hồi quy cũ dùng cờ legacy trong chính kịch bản thử, không bật trên website mặc định.

## Giới hạn cần đối chiếu khi vận hành

Cần đối chiếu bản cập nhật với website sau khi phát hành, thử mạng và thiết bị vật lý tại SE trước buổi học chính thức. Chưa đo năng lực phục vụ lớp lớn hoặc nhiều lớp đồng thời. Phiên đăng nhập hiện gắn với tab, tải lại giữ phiên nhưng đóng tab hoặc đổi máy chưa có quy trình ghép lại. Báo cáo phải xuất trước khi đóng phòng và trước thời hạn dọn dữ liệu 7 ngày.

Build có cảnh báo dung lượng gói Excel khoảng 926 KB trước nén. Gói này tải theo yêu cầu khi dùng Excel. Các kiểm thử chức năng đều đạt, cảnh báo này không chặn build.

Bản một màn hình đã chạy trọn 13 bộ kiểm thử và build đạt. Bài simple-ui đi qua 5 phiên tách biệt, chấm tự luận tăng đốt tức thời, ẩn đáp án Boss, vinh danh, phạt tăng 1/2/3, bị hạ và trở lại ở trạm tiếp theo. Bài leave phân biệt thoát chủ động với tải lại/mất mạng, thu hồi khóa cũ và không kế thừa danh hiệu sang phòng mới. Không triển khai hồ sơ lâu dài hoặc cơ chế mạng/hồi sinh trong demo 3 trạm.
