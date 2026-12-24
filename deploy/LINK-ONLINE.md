# SE Snake Quest · Bản test online

Website đã được tạo trên gói Render Free.

- Giáo viên mở https://se-snake-quest-test.onrender.com/host
- Học sinh mở https://se-snake-quest-test.onrender.com/play
- Ngân hàng câu hỏi nằm tại https://se-snake-quest-test.onrender.com/bank
- Kiểm tra máy chủ tại https://se-snake-quest-test.onrender.com/healthz

Mã nguồn bản test dùng nhánh se-snake-quest-web riêng trong kho GitHub công khai tuandangseai-lang/red-camera-test-2 đã có sẵn. Nhánh chính của kho không bị thay đổi. Nguồn triển khai chỉ gồm mã ứng dụng và câu hỏi mẫu. Dữ liệu phòng, bộ đề giáo viên đã nhập, tệp .env, PIN và dữ liệu lớp cục bộ không được đưa lên kho.

Render service có mã srv-dcm8cluq1p3s73cc3cvg. Tài khoản hosting đã được đăng nhập, dịch vụ dùng Node 24.23.0 và một instance miễn phí. Tự động deploy theo commit đang tắt.

Đã thử trên đường dẫn HTTPS bằng một Host, một Display và ba Player trong các tab độc lập. Ba Player nhận cùng câu, nộp bài riêng, kết quả điểm và độ dài khớp giữa các giao diện. Phòng kiểm thử đã đóng.

Bản cập nhật đơn giản hóa ngày 24/12/2026 áp dụng cho phòng tạo mới. Học sinh tự làm các câu cá nhân trong một trạm, sau đó giáo viên chữa và chốt điểm cả trạm. Boss tự công bố khi khóa câu hoặc hết giờ nếu không còn bài chờ chấm. Rắn chạy chung một sân. Phòng cũ tiếp tục dùng luồng đã lưu đến khi kết thúc phiên hoặc bị xóa theo giới hạn máy chủ miễn phí.

PIN giáo viên hiện được máy chủ sinh ngẫu nhiên khi khởi động và in trong log Render. Nó có thể thay đổi khi dịch vụ restart. Không đưa PIN lên kho mã nguồn.

Theo giới hạn gói miễn phí, website có thể ngủ khi không hoạt động và cần chờ khi mở lại. SQLite và dữ liệu phiên có thể mất khi ngủ, restart hoặc deploy. Dùng xuất JSON bộ game và báo cáo để giữ dữ liệu test cần thiết.

Log build có cảnh báo từ cây ExcelJS. Rà soát chưa thấy backend gọi các API giải nén Node bị cảnh báo; Excel được xử lý bằng browser bundle. Không chạy ép hạ phiên bản ExcelJS trong lần phát hành này. Cần tiếp tục cập nhật thư viện trước khi dùng chính thức lâu dài.

Bản sửa tiếp theo giữ toàn bộ thao tác trên một trang Host, ẩn đáp án trong thời gian nhận bài, hiện sẵn bài cần chấm và cập nhật đốt khi chấm. Mỗi trạm có vinh danh riêng. Phạt Boss mặc định 1/2/3 đốt theo lượt sai, bị hạ sau ba lần sai và trở lại ở trạm sau với thân còn lại. Thoát chủ động kết thúc lượt và đặt lại 5 đốt; chơi lại trong phòng mới. Demo vẫn là 3 trạm, không có hồ sơ thành tích lâu dài.
