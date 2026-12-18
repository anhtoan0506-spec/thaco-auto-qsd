# HƯỚNG DẪN SỬ DỤNG HỆ THỐNG QUẢN TRỊ XE DU LỊCH ĐÃ QUA SỬ DỤNG — THACO AUTO

Tài liệu hướng dẫn sử dụng chi tiết theo từng phân quyền tài khoản trên hệ thống **Quản trị Xe Du lịch Đã Qua Sử Dụng (V2)**.

---

## I. DÀNH CHO TÀI KHOẢN TVBH (`COMPANY_SUB`)
Tài khoản TVBH được phân quyền **chỉ xem và chỉnh sửa các khách hàng do chính tài khoản đó nhập** thuộc Công ty tỉnh thành của mình.

### 1. Nhập thông tin Khách hàng mới
1. Bấm nút **`+ Nhập khách hàng`** (hoặc **`+ Thêm hồ sơ KH mới`**).
2. Điền thông tin chung: **Showroom quản lý**, **Ngày tiếp xúc đầu**, **Họ tên khách hàng**, **Số điện thoại**.
3. Chọn **Nhu cầu Khách hàng** (4 luồng):
   - `1. BÁN XE QSD - MUA XE MỚI`
   - `2. BÁN XE QSD - KHÔNG MUA XE MỚI/QSD`
   - `3. BÁN XE QSD - MUA XE QSD`
   - `4. MUA XE QSD`
4. Chọn **Hình thức giao dịch** (hệ thống tự động lọc theo nhu cầu):
   - Nhóm `1.`, `2.`, `3.`: chọn `1. HÌNH THỨC MUA BÁN` hoặc `2. HÌNH THỨC KÝ GỬI`.
   - Nhóm `4. MUA XE QSD`: chọn `1. BÁN XE NỘI BỘ`, `2. BÁN XE KÝ GỬI`, hoặc `3. BÁN XE MUA NGOÀI`.
5. **Chọn xe từ `TỒN KHO HIỆN HỮU` (mục Khách hàng MUA xe QSD):**
   - Nếu chọn `4. MUA XE QSD` + `1. BÁN XE NỘI BỘ`: ô **`TỒN KHO HIỆN HỮU`** chỉ hiển thị danh sách **xe QSD nội bộ chưa có khách** của Công ty, mặc định `Nguồn xe = XE QSD NỘI BỘ`.
   - Các trường hợp khác: hiển thị xe tồn kho mua ngoài của Công ty, mặc định `Nguồn xe = XE MUA NGOÀI`.
   - Khi chọn xe tồn kho: **Thương hiệu, Loại xe, Phiên bản, Năm SX, Màu xe, Số khung** tự động điền. Nếu khách tìm xe ngoài kho, chọn **`Xe khác`** để nhập tay.
6. **Chọn Màu xe:** Danh sách màu tự động lọc theo đúng Thương hiệu & Loại xe chính hãng (kèm tên tiếng Anh & mã màu sơn).
7. **Quy tắc bắt buộc khi chọn trạng thái `BOOKING`:**
   - **Mục 2 (KH Bán xe):** Khi chọn trạng thái hiện tại = `BOOKING`, bắt buộc nhập **Số khung (VIN)**, **Giá mua vào / ký gửi (> 0)** và **Ngày mua vào** mới được bấm **Lưu**. (Trạng thái `KHQT`, `GDTD` không bắt buộc số khung).
   - **Mục 3 (KH Mua xe):** Khi chọn trạng thái hiện tại = `BOOKING`, bắt buộc nhập **Số khung (VIN)** và **Giá bán XHĐ (> 0)** mới được bấm **Lưu**.
8. Bấm **`💾 Lưu`** để hoàn tất.

### 2. Chăm sóc khách hàng quá 10 ngày
- Ngay trên đầu tab **Nhập thông tin KH** có 2 thẻ cảnh báo:
  - **KH MUA XE (quá 10 ngày chưa chăm sóc)**
  - **KH BÁN XE (quá 10 ngày chưa chăm sóc)**
- Hệ thống tự tính: `Ngày hiện tại - Ngày tiếp xúc cuối > 10 ngày` (loại trừ khách đã `BOOKING`, `FAIL`, hoặc đã ký HĐ/XHĐ).
- **Cách xử lý:** Bấm vào thẻ để xem danh sách → bấm **Chăm sóc** ở dòng khách hàng → cập nhật thông tin & bấm **Lưu**. Hệ thống tự động cập nhật **Ngày tiếp xúc cuối = hôm nay** và gỡ khỏi danh sách quá hạn.

### 3. Tìm kiếm & Đổi mật khẩu
- Thanh tìm kiếm hỗ trợ gõ **tiếng Việt có dấu hoặc không dấu** (theo Tên KH, SĐT, Showroom, Số khung VIN, Biển số, Dòng xe).
- Bấm **`🔒 Đổi mật khẩu`** ở góc dưới thanh Menu để tự đổi mật khẩu cá nhân (tối thiểu 8 ký tự, gồm chữ HOA, chữ thường, chữ số, không khoảng trắng).

---

## II. DÀNH CHO TÀI KHOẢN QUẢN TRỊ CÔNG TY (`COMPANY_ADMIN`)
Tài khoản Quản trị Công ty xem và quản lý **toàn bộ dữ liệu độc lập của riêng Công ty mình**:

1. **Dashboard Quản trị:**
   - Theo dõi KPI theo **Tháng** hoặc **Cả năm**: Mua vào (KHĐ), Bán ra (XHĐ), Lợi nhuận gộp, Thực hiện tháng/năm trước, **TỒN KHO** (chi tiết Mua ngoài/ký gửi & Xe nội bộ theo thương hiệu), Xe QSD Nội bộ, và 2 thẻ **KH quá 10 ngày chưa chăm sóc**.
   - Xem biểu đồ Bán ra theo Thương hiệu, Biểu đồ cột + đường theo từng Showroom và bảng tổng hợp Showroom.
2. **Báo cáo (6 tab báo cáo):**
   - **Báo cáo Real-time (25 cột):** Bấm `▸` để mở rộng theo dòng xe; nhấp vào ô **Dự kiến TH** của dòng xe để phân bổ **Dự kiến TH theo từng Showroom** (tự động cộng lên Công ty & Khối Bán Lẻ).
   - **Kế hoạch 2027 / 2026 & Thực hiện 2027 / 2026 / 2025:** Nhấp trực tiếp vào ô tháng trong bảng Kế hoạch để điều chỉnh số liệu nếu cần.
3. **Chỉ tiêu:**
   - Chọn **Năm**, **Showroom**, **Tháng** → nhập chỉ tiêu Mua KHĐ / Bán XHĐ theo từng Dòng xe → bấm **Lưu chỉ tiêu** (tự động cộng dồn về Kế hoạch năm của Công ty).
4. **Nhập thông tin KH:** Xem, tìm kiếm và chỉnh sửa toàn bộ khách hàng của Công ty (bao gồm cả khách do các TVBH nhập).
5. **Lợi nhuận gộp:** Đối chiếu Giá bán XHĐ - Giá vốn - CP Tân trang theo VIN; lọc theo **Năm**, **Tháng**, tìm kiếm không dấu & **Xuất CSV**.
6. **Bảng kê mua bán:** Lọc theo Năm, Tháng, Nguồn xe (Mua ngoài / Nội bộ), Trạng thái cuối, Loại xe, tìm kiếm tự do & xuất CSV.
7. **Kho xe QSD Nội bộ:** Xem danh sách xe nội bộ của Công ty, cập nhật trực tiếp cột **Tình trạng đăng Website (`CHƯA ĐĂNG` ↔ `ĐÃ ĐĂNG`)**, thêm/sửa xe nội bộ mới. Khi xe được bán (XHĐ), hệ thống tự động trừ kho.

---

## III. DÀNH CHO TÀI KHOẢN QUẢN TRỊ MIỀN (`REGION_ADMIN`)
Tài khoản Quản trị Miền quản lý tập trung **10 Công ty Phía Bắc** hoặc **11 Công ty Phía Nam**:

1. **Dashboard Quản trị & Báo cáo Miền:** Tổng hợp số liệu Real-time 25 cột, Kế hoạch & Thực hiện 2025–2027 của riêng các Công ty thuộc Miền.
2. **Lợi nhuận gộp, Bảng kê mua bán & Kho xe QSD Nội bộ:** Lọc và theo dõi chi tiết toàn Miền hoặc từng Công ty trong Miền.
3. **Chuyển nhanh vào Công ty:** Ở góc trái thanh Menu (`THAO TÁC TẠI CÔNG TY`), chọn 1 Công ty thuộc Miền để vào thao tác trực tiếp như tài khoản Công ty đó, sau đó bấm **`← Quay lại Cổng Miền`**.

---

## IV. DÀNH CHO TÀI KHOẢN ADMIN (`ADMIN` — KHỐI BÁN LẺ)
Tài khoản Admin có **toàn quyền quản trị hệ thống** trên toàn quốc (21 Công ty tỉnh thành):

1. **Dashboard Quản trị & Báo cáo Tổng hợp:**
   - Xem số liệu toàn quốc (21 Công ty) & 5 Thương hiệu; kéo Kế hoạch 2026/2027 từ **Google Sheet** (`BW:DE`) hoặc **Tải file Excel (`.xlsx`)**; bấm **`📤 XUẤT BÁO CÁO`** để ghi đè toàn bộ 6 báo cáo sang tab `BAO_CAO_TAP_DOAN` trên Google Sheet Tổng.
2. **Chỉ tiêu:** Giao & theo dõi tiến độ chỉ tiêu cho tất cả 21 Công ty & từng Showroom.
3. **Lợi nhuận gộp & Bảng kê mua bán:** Chọn lọc theo `Tất cả` hoặc từng Công ty, Năm, Tháng, tìm kiếm không dấu & xuất CSV.
4. **Kho xe QSD Nội bộ:**
   - Dán Link Google Sheet chứa tab **`CUNG ỨNG BÁN HÀNG`** → bấm **`📥 Import xe Nội bộ (Chưa có khách)`** (hoặc tải file Excel `.xlsx`) để tự động lọc xe `XE QSD NỘI BỘ` chưa có khách.
   - Bổ sung xe mới bằng nút **`+ Thêm xe nội bộ`**, sửa/xóa, và cập nhật tình trạng đăng Website.
5. **Quản lý Tài khoản:**
   - Phê duyệt / từ chối yêu cầu đăng ký `@thaco.com.vn`.
   - Cấp nhanh 4 loại tài khoản (`ADMIN`, `REGION_ADMIN`, `COMPANY_ADMIN`, `COMPANY_SUB`), đổi vai trò, đổi mật khẩu, khóa/mở khóa hoặc xóa tài khoản.
6. **Sheet Tổng & 21 Cty:**
   - Cấu hình Link Sheet Tổng, Apps Script URL, khóa bảo mật `API_SECRET_KEY`.
   - Import dữ liệu 21 Công ty theo chế độ **`Chỉ sheet DATA KH`** (tự động xóa hồ sơ import cũ trùng lặp trong phạm vi năm đang chọn, giữ nguyên hồ sơ nhập tay), **`Chỉ sheet BÁO CÁO`** (`BW:DE` xếp dọc Tổng + N Showroom), hoặc **`Cả 2`**, hoặc tải file **`📤 Excel KH`**.
