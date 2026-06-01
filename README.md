# DE CareFlow 🏥 – Intelligent Patient Flow Platform
### *Giải pháp quản lý luồng bệnh nhân ngoại trú thông minh toàn diện tích hợp HIS*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/Node.js-v24.3.0-green.svg)](https://nodejs.org/)
[![Database: SQLite](https://img.shields.io/badge/Database-SQLite-lightgrey.svg)](https://www.sqlite.org/)
[![ORM: Prisma](https://img.shields.io/badge/ORM-Prisma-purple.svg)](https://www.prisma.io/)

**DE CareFlow** là một hệ thống quản lý hàng đợi thông minh (Smart Queue Management) được thiết kế đặc biệt để giải quyết **"nỗi ám ảnh sáng thứ Hai"** tại các bệnh viện lớn tuyến tỉnh. Không chỉ đơn thuần là giải pháp "gọi số thứ tự", CareFlow số hóa và tối ưu hóa **toàn bộ hành trình khám bệnh ngoại trú** của bệnh nhân từ khâu đăng ký, thanh toán viện phí, khám bệnh, làm xét nghiệm lâm sàng, cho tới khi nhận thuốc ra viện.

---

## 📸 Giao diện Hệ thống (System Showcase)

Hệ thống được thiết kế với giao diện **Glassmorphism (Kính mờ) tối giản, siêu sang trọng**, tối ưu hóa UI/UX cho cả bệnh nhân, điều dưỡng và bác sĩ trong môi trường y tế áp lực cao.

### 1. Màn Hình TV Trung Tâm (Central Digital Signage)
*Bảng hiển thị lớn treo tại hành lang sảnh chờ. Đồng bộ realtime hoàn toàn và **tích hợp công nghệ loa phát thanh gọi số bằng tiếng Việt (Text-to-Speech) tự nhiên**.*

![Màn Hình TV Chờ](./docs/screenshots/tv_screen.png)

### 2. Dashboard Bác Sĩ (Clinic Console)
*Bác sĩ gọi khám bệnh nhân tiếp theo (hệ thống tự động đề xuất ca ưu tiên), bắt đầu khám, hoặc chuyển tiếp thông minh sang phòng xét nghiệm (LAB)/nhà thuốc (PHAR) tự động.*

![Dashboard Bác Sĩ](./docs/screenshots/doctor_dashboard.png)

### 3. Bàn Điều Phối Triage (Nurse Desk)
*Bàn làm việc điều phối của Điều dưỡng Trưởng. Cho phép giám sát, tìm kiếm nhanh và can thiệp điều chỉnh phân hạng độ ưu tiên khẩn cấp của người bệnh.*

![Bàn Điều Phối Triage](./docs/screenshots/nurse_triage.png)

### 4. Cổng Tra Cứu Patient (Mobile QR View)
*Bệnh nhân quét mã QR trên phiếu khám nhiệt để kiểm tra trực tuyến vị trí chờ hiện tại, nhận thông báo Zalo OA/SMS tự động và xem **thời gian chờ dự báo thông minh bằng AI** từ xa.*

![Cổng Bệnh Nhân di động](./docs/screenshots/patient_mobile.png)

### 5. Hệ Thống Báo Cáo & AI Predict (Analytics Dashboard)
*Giám sát hiệu suất bệnh viện thời gian thực: tổng lượt khám, thời gian chờ trung bình, tỷ lệ bỏ khám (no-show), biểu đồ lưu lượng khoa và nhật ký tin nhắn SMS nhắc nhở.*

![Báo cáo Analytics](./docs/screenshots/analytics_dashboard.png)

---

## 🧠 Triết lý Thiết kế "Vị Nhân Sinh" & Nghiệp vụ Y tế

Khác với các hệ thống gọi số thông thường, **DE CareFlow** được thiết kế dưới góc nhìn của một Senior Business Analyst lâu năm trong ngành Healthcare:

1. **Đa kênh tiếp cận (Omni-channel Queue)**: Hỗ trợ người trẻ đăng ký qua Web/App, người trung niên lấy số tại Kiosk cảm ứng tự động, và người già/yếu lấy số tại quầy truyền thống. Hệ thống vẫn duy trì **phiếu in giấy nhiệt** kèm mã QR để bảo vệ sự an tâm tối đa cho các cụ già (như "Cụ Bảy") đi khám một mình.
2. **Thuật toán Xếp hàng Động (Dynamic Priority Engine)**: Hàng đợi không chỉ chạy theo thứ tự 1, 2, 3 tuyến tính. Điểm ưu tiên được tính toán liên tục theo thời gian thực:
   $$\text{Priority Score} = (\text{Base Score} \times 100) + (\text{Waiting Time Minutes} \times 1.5)$$
   - *Base Score*: Cấp cứu (`EMERGENCY` = 9999), Người già & Thai sản (`ELDERLY`/`PREGNANT` = 300), Trẻ em (`CHILD` = 200), Thường (`REGULAR` = 100).
   - *Bù trừ thời gian chờ*: Điểm số tự động cộng dồn 1.5 điểm cho mỗi phút bệnh nhân phải chờ đợi. Điều này giúp các ca khám thông thường không bị "trôi vô hạn" khi phòng khám tiếp nhận liên tục các ca ưu tiên khác.
3. **Mô phỏng Tích hợp HIS chuẩn HL7/FHIR**: Middleware xử lý tin nhắn tích hợp trực tiếp với cổng thanh toán bệnh viện cũ (HIS). Khi thu ngân báo thanh toán viện phí thành công, HIS bắn webhook FHIR ServiceRequest sang hệ thống CareFlow để tự động kích hoạt vé khám từ `PENDING_PAYMENT` sang `READY` ngay lập tức.
4. **Hành trình Bệnh nhân liền mạch (Patient Journey Token)**: Bệnh nhân khám xong được bác sĩ chỉ định Xét nghiệm lâm sàng sẽ không phải quay lại quầy lấy số xếp hàng lại. Vé khám CLS được sinh tự động và kế thừa điểm ưu tiên hành trình cũ giúp rút ngắn 50% thời gian di chuyển.

---

## 🏗️ Kiến trúc Hệ thống đề xuất (Event-Driven Architecture)

Hệ thống được thiết kế theo mô hình kiến trúc hướng sự kiện giúp phản hồi thời gian thực tức thì:

```mermaid
sequenceDiagram
    autonumber
    actor Patient as Bệnh nhân
    actor Nurse as Điều dưỡng
    actor Doctor as Bác sĩ
    participant Kiosk as Kiosk Lấy Số
    participant HIS as Hệ thống HIS (Thanh toán)
    participant Engine as Queue Engine (Middleware)
    participant WS as Socket.IO (WS Gateway)
    participant TV as TV Signage / App Mobile

    Patient->>Kiosk: Đăng ký thông tin & chuyên khoa
    Kiosk->>Engine: Đăng ký vé mới (Status: PENDING_PAYMENT)
    Kiosk-->>Patient: In phiếu nhiệt có mã QR
    Patient->>HIS: Đóng tiền tại quầy Cashier
    HIS->>Engine: FHIR Webhook (ServiceRequest Active)
    Engine->>WS: Phát sự kiện PAYMENT_COMPLETED
    WS-->>TV: Vé chuyển màu xanh READY
    Doctor->>Engine: Nhấn gọi số tiếp theo
    Engine->>Engine: Chạy thuật toán điểm ưu tiên động
    Engine->>WS: Phát sự kiện PATIENT_CALLED
    WS-->>TV: Xướng âm giọng nói AI tiếng Việt + Nhấp nháy số vé
    WS-->>Patient: Zalo/SMS nhắc nhở còn 5 lượt khám
    Nurse->>Engine: [Tùy chọn] Can thiệp nâng độ ưu tiên Triage
```

---

## 💻 Công nghệ Sử dụng (Tech Stack)

- **Frontend**: React 18, Vite, Lucide-React, CSS Variables Premium Styling System.
- **Backend**: Node.js, Express.js, TypeScript, Socket.IO (WebSockets).
- **Database & Cache**: SQLite (cơ sở dữ liệu cục bộ gọn nhẹ, toàn vẹn quan hệ), Prisma ORM, In-memory Redis simulation.
- **Tích hợp y tế**: HL7 v2 Parser, FHIR JSON Message Broker.

---

## 🚀 Hướng dẫn Cài đặt & Vận hành cục bộ

Hệ thống đã được thiết kế sẵn sàng hoạt động trọn gói trong 1 thư mục monorepo mà không cần cài đặt dịch vụ database ngoài phức tạp.

### Bước 1: Clone dự án & Cài đặt Dependencies
```bash
cd de-careflow
npm install
npm install --prefix backend
npm install --prefix frontend
```

### Bước 2: Thiết lập Database & Seed dữ liệu mẫu
```bash
# Đồng bộ schema SQLite qua Prisma
npm run db:migrate

# Seed danh sách Khoa, Bác sĩ & Bệnh nhân mặc định
npm run db:seed
```

### Bước 3: Khởi động hệ thống
```bash
npm run dev
```

*Hệ thống sẽ chạy song song bằng Concurrently:*
- **Frontend App**: `http://localhost:5174` (Tích hợp menu 6 dashboard chuyên biệt).
- **Backend Socket.IO**: `http://localhost:8000`.
- **Database File**: `backend/prisma/dev.db`.

---

## 🧪 Kịch bản Trải nghiệm Demo đề xuất (Validation Guide)

Bạn hãy truy cập `http://localhost:5174` và thực hiện các bước sau để chứng kiến khả năng tương tác realtime:

1. **Kiosk**: Đăng ký một bệnh nhân thường (Ví dụ: `Nguyễn Văn A`). Phiếu in ảo xuất hiện ở trạng thái màu vàng **CHỜ THANH TOÁN**.
2. **HIS Integration**: Nhấp vào nút **"Giả lập Đóng tiền Cashier (HIS Webhook)"** trực tiếp trên phiếu. Trạng thái lập tức đổi sang xanh lá **READY** thông qua webhook FHIR giả lập.
3. **Đối tượng Ưu tiên (Cụ Bảy)**: Quay lại Kiosk, tạo một vé cho cụ già: `Nguyễn Văn Bảy (Cụ Bảy)`, chọn diện đối tượng **"Người cao tuổi"**. Nhấn nút *"Test Nhanh (Bỏ qua đóng tiền)"* để đưa thẳng cụ vào hàng đợi READY.
4. **Bật TV Chờ**: Chuyển sang tab **"Màn hình TV Chờ"** và bật âm thanh loa phát thanh.
5. **Bác sĩ gọi khám**: Chuyển sang tab **"Dashboard Bác Sĩ"** (vai BS. Nguyễn Anh Tuấn) -> Nhấn **"Gọi bệnh nhân tiếp theo"**.
   - *Kết quả*: TV sảnh lập tức phát thanh: *"Xin mời bệnh nhân Nguyễn Văn Bảy mang số thứ tự..."* bằng giọng đọc tiếng Việt chuẩn. Cụ Bảy được ưu tiên xếp gọi khám trước Nguyễn Văn A một cách thông minh và minh bạch.
6. **Patient QR**: Nhập số vé của Nguyễn Văn A (`CARD002`) bên tab **"Cổng Bệnh Nhân (Mobile QR)"** để xem tiến trình di chuyển, AI ước tính thời gian chờ thực tế cập nhật liên tục!
7. **Analytics**: Xem biểu đồ lưu lượng khoa khám và lịch sử tin nhắn SMS/Zalo gửi đi tự động tại tab **"Analytics & AI Predict"**.
