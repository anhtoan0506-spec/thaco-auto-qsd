# THACO AUTO — Quản Trị Xe Du Lịch Đã Qua Sử Dụng (V2)

## 1. Cấu trúc triển khai (GitHub + Vercel + Google Sheet Tổng)
- `index.html`, `styles.css`, `js/*.js`: Giao diện & nghiệp vụ quản trị 21 Công ty tỉnh thành (110 Showroom).
- `api/sheets-proxy.js`: Vercel Serverless Function (Node.js) làm cầu nối gọi Google Apps Script không lỗi CORS và tự động gắn `API_SECRET_KEY` ở phía máy chủ.
- `vercel.json`: Gắn đầy đủ HTTP Security Headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
- `google-apps-script/Code.gs`: Mã nguồn cầu nối Google Sheet Tổng (`DATA_TONG`, `BAO_CAO_TAP_DOAN`).
- `.gitignore` & `.vercelignore`: Tự động loại trừ dữ liệu khách hàng cục bộ (`data/`, `js/seed-data.js`, `*.xlsx`) để không bao giờ lộ lên GitHub/Vercel.

## 2. Cách đưa lên GitHub & tự động Deploy trên Vercel (5 phút)
1. Vào **https://github.com/new** (tài khoản `anhtoan0506-spec`), tạo repository mới tên `thaco-auto-qsd`, chọn chế độ **Private**.
2. Đưa các file sạch sau lên repo (kéo thả trực tiếp trên GitHub web hoặc đẩy bằng Git):
   - `index.html`, `styles.css`, `package.json`, `vercel.json`, `.gitignore`, `.vercelignore`, `HANDOVER.md`
   - Thư mục `api/` (`api/sheets-proxy.js`)
   - Thư mục `js/` (`master-data.js`, `store.js`, `analytics.js`, `sync.js`, `app.js` — **KHÔNG** tải `seed-data.js`)
   - Thư mục `google-apps-script/` (`Code.gs`)
3. Vào **Vercel Dashboard** → mở dự án **`thaco-auto-qsd`** (đã tạo sẵn) → **Settings → Git → Connect Git Repository** → chọn `anhtoan0506-spec/thaco-auto-qsd`.
4. Vercel sẽ tự động deploy và cấp link **HTTPS** (dạng `https://thaco-auto-qsd.vercel.app`) để gửi 21 công ty test ngay!

## 3. Kích hoạt Khóa bảo mật API khi chạy chính thức
1. Mở Google Sheet Tổng → **Extensions → Apps Script** → dán bản mới nhất của `google-apps-script/Code.gs` → lưu.
2. Vào **Project Settings → Script Properties** → thêm `API_SECRET_KEY` = một chuỗi bí mật dài (≥ 24 ký tự).
3. Bấm **Deploy → Manage deployments → New version → Deploy** (chọn *Execute as: Me*, *Who has access: Anyone*).
4. Vào **Vercel Dashboard → `thaco-auto-qsd` → Settings → Environment Variables** → thêm `API_SECRET_KEY` giống hệt bước 2 → bấm **Redeploy**.
   - Từ lúc này, khóa bí mật nằm hoàn toàn trên máy chủ Vercel, không cần nhập tay trên trình duyệt của từng công ty.

## 4. Quy trình bàn giao khi chuyển công tác / nghỉ việc
1. **GitHub:** Settings → Danger Zone → Transfer ownership sang tài khoản người tiếp nhận (hoặc tài khoản phòng ban).
2. **Vercel:** Team Settings → Members → mời người tiếp nhận làm **Owner**, sau đó rút quyền cá nhân.
3. **Google Sheet Tổng:** Chia sẻ quyền **Editor / Transfer Ownership** cho người tiếp nhận và bàn giao `API_SECRET_KEY`.
