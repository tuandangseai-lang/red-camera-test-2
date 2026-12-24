# Chạy và triển khai SE Snake Quest

## Chạy trên máy giáo viên Windows

Đã kiểm thử mã dự án với Node.js 24.23.0 và Chrome. Mở PowerShell trong thư mục se-snake-quest rồi chạy từng lệnh.

~~~powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
~~~

Hoặc nhấp đúp Khoi-dong.cmd. Tệp này cài thư viện nếu chưa có và tạo lại bản web trước khi chạy để tránh dùng giao diện cũ. Cần Internet cho lần cài thư viện. Những lần chạy sau có thể dùng mạng LAN khi nội dung ảnh đã được nhúng hoặc nằm trong dự án.

Mở http://localhost:3210/host hoặc http://localhost:3210/bank. PIN in trong cửa sổ máy chủ. Màn chiếu dùng liên kết chỉ xem từ Host. Học sinh dùng QR hoặc địa chỉ LAN có dạng http://IP-may-giao-vien:3210/play. Chọn card Wi-Fi đúng nếu máy có nhiều địa chỉ. Tắt chế độ ngủ và giữ cửa sổ máy chủ mở trong giờ học. Mạng cần cho phép điện thoại kết nối máy giáo viên qua cổng TCP 3210.

## Cấu hình backend

Sao chép .env.example thành .env và sửa bằng trình soạn thảo. npm start và Khoi-dong.cmd đọc tệp này. Biến môi trường đã đặt bên ngoài được Node ưu tiên.

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| PORT | 3210 | Cổng HTTP, số nguyên 1–65535 |
| SE_BIND | 0.0.0.0 | Giao diện mạng lắng nghe. Dùng 127.0.0.1 sau Caddy |
| SE_DB | data/quest.sqlite | Tệp SQLite. Đường dẫn tương đối tính từ thư mục chạy |
| SE_PIN | Sinh ngẫu nhiên | PIN giáo viên. Khi dùng trực tuyến hãy đặt mã riêng đủ dài, giữ kín |
| PUBLIC_ORIGIN | Trống | Địa chỉ HTTPS công khai, ví dụ https://snake.tenmien.vn. Dùng cho QR và kiểm tra nguồn kết nối |
| SE_REMOTE_HOST | 0 | Đặt 1 để giáo viên dùng PIN trên tên miền hoặc thiết bị khác. Khi bằng 0, tạo phòng và thư viện chỉ nhận truy cập localhost |
| SE_TRUST_PROXY | 0 | Đặt 1 để nhận IP chuyển tiếp từ proxy loopback. Dùng cùng SE_BIND=127.0.0.1 |

Chạy một tiến trình Node cho một tệp dữ liệu và trạng thái kết nối. Phòng, bài làm và bộ game nằm trong SQLite. Trạng thái đúng hạn dùng giờ máy chủ, khởi động lại không đặt lại đồng hồ. Phòng và dữ liệu học sinh được dọn sau 7 ngày kể từ lúc tạo. Bộ game được giữ lại. Xuất báo cáo trước khi đóng phòng.

## Website HTTPS trên một máy chủ Linux

Cấu hình mẫu dùng Node 24, ổ đĩa bền vững và Caddy. Toàn bộ giao diện và Socket.IO chạy chung backend. Cần máy chủ, tên miền và quyền cấu hình DNS. Phần này là hướng dẫn triển khai, chưa được chạy trên hạ tầng SE.

1. Đưa mã nguồn vào /opt/se-snake-quest, gồm client, server, nội dung, package.json và package-lock.json. Chạy npm ci và npm run build tại đó. Có thể kiểm thử bằng npm test trên máy có Chrome trước khi phát hành.
2. Tạo tài khoản dịch vụ sequest. Cấp quyền đọc dự án và quyền ghi thư mục data cho tài khoản này.
3. Tạo .env với cấu hình bên dưới. Thay tên miền và PIN.

~~~dotenv
PORT=3210
SE_BIND=127.0.0.1
SE_DB=/opt/se-snake-quest/data/quest.sqlite
SE_PIN=thay-bang-ma-rieng-cua-SE
PUBLIC_ORIGIN=https://snake.tenmien.vn
SE_REMOTE_HOST=1
SE_TRUST_PROXY=1
~~~

4. Sao chép deploy/se-snake-quest.service vào /etc/systemd/system/, kiểm tra đường dẫn node trên máy bằng command -v node và sửa ExecStart nếu cần. Chạy các lệnh sau.

~~~bash
sudo systemctl daemon-reload
sudo systemctl enable --now se-snake-quest
sudo systemctl status se-snake-quest
~~~

5. Cài Caddy, trỏ DNS tên miền về máy chủ và cho phép cổng 80, 443 tới Caddy. Sao chép nội dung deploy/Caddyfile.example vào /etc/caddy/Caddyfile, thay tên miền rồi chạy caddy validate --config /etc/caddy/Caddyfile và sudo systemctl reload caddy.
6. Mở /bank trên tên miền bằng máy giáo viên, nhập PIN, tạo phòng và mở /play từ điện thoại. Kiểm tra QR dùng HTTPS của tên miền. Mở Display, bắt đầu với ba học sinh rồi kiểm tra một câu và một lần kết nối lại.

Caddy tự cấu hình HTTPS khi biết tên miền và đủ điều kiện DNS, cổng truy cập theo [hướng dẫn Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy). Proxy cần chuyển tiếp kết nối Socket.IO và giữ thời gian chờ đủ dài theo [tài liệu Socket.IO](https://socket.io/docs/v4/reverse-proxy/). Mẫu Caddy chuyển tiếp toàn bộ ứng dụng. Cách nạp .env dùng tùy chọn trong [tài liệu Node](https://nodejs.org/docs/latest-v24.x/api/cli.html#--env-filefile).

## Cập nhật và sao lưu

Trước cập nhật, xuất báo cáo và kết thúc buổi học. Dừng dịch vụ, sao chép tệp SQLite sang nơi sao lưu, cập nhật mã rồi chạy npm ci và npm run build, sau đó khởi động lại. Khi máy chủ đã dừng hẳn, có thể sao chép toàn bộ thư mục data để giữ cả các tệp WAL còn lại. Không chép một tệp SQLite đang ghi mà bỏ qua WAL.

Giữ .env ngoài mã nguồn chia sẻ. Không đặt data hoặc bản sao chứa đáp án trong dist. Giao diện xuất JSON bộ game để tái sử dụng và báo cáo Excel/CSV/JSON để lưu kết quả. Thông tin đăng nhập học sinh đang dùng phiên của từng tab. Tải lại đúng tab giữ phiên. Đóng tab hoặc đổi máy hiện cần tham gia lại từ đầu ở phòng mới.

## Kiểm thử và xử lý sự cố

Chạy npm run build rồi npm test. Các kịch bản dùng cơ sở dữ liệu thử riêng và không sửa dữ liệu lớp đang dùng. Máy cần Chrome, hoặc đặt BROWSER=msedge để thử Edge. Kiểm tra lỗi máy chủ trong cửa sổ Node hoặc journalctl -u se-snake-quest.

Nếu điện thoại không vào được, kiểm tra IP, cổng và chế độ cô lập Wi-Fi. Nếu HTTPS vào được nhưng không đồng bộ, kiểm tra PUBLIC_ORIGIN và cấu hình proxy. Nếu không tạo phòng từ tên miền, kiểm tra SE_REMOTE_HOST=1 và PIN. Nếu máy chủ báo không lưu được, kiểm tra quyền ghi và dung lượng ổ đĩa. Giáo viên chỉ coi bài đã nộp khi thiết bị hiện xác nhận của máy chủ.
