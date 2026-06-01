import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { QueueController } from './controllers/queueController';

export function createServer() {
  const app = express();
  const server = http.createServer(app);
  
  // Cấu hình CORS mở để dễ dàng kiểm thử từ cổng frontend
  const io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  app.use(cors());
  app.use(express.json());

  // Khởi tạo Controller
  const queueController = new QueueController(io);

  // === ĐỊNH NGHĨA CÁC ĐƯỜNG DẪN API ===

  // 1. Dữ liệu chung
  app.get('/api/departments', queueController.getDepartments);
  app.get('/api/doctors', queueController.getDoctors);
  app.get('/api/queues', queueController.getQueues);

  // 2. Kiosk Lấy Số
  app.post('/api/kiosk/ticket', queueController.createTicket);

  // 3. Tích hợp HIS Giả Lập
  app.post('/api/his/payment', queueController.triggerHISPayment);

  // 4. Bác sĩ (Clinic Console)
  app.post('/api/doctor/call', queueController.callNextPatient);
  app.post('/api/doctor/recall', queueController.recallPatient);
  app.post('/api/doctor/start', queueController.startExamination);
  app.post('/api/doctor/skip', queueController.skipPatient);
  app.post('/api/doctor/complete', queueController.completeExamination);

  // 5. Điều dưỡng (Nurse Triage)
  app.post('/api/nurse/override', queueController.overridePriority);

  // 6. Bệnh nhân QR Code Portal
  app.get('/api/patient/status/:ticketNumber', queueController.getPatientStatus);

  // 7. Thống kê Analytics & Notifications
  app.get('/api/analytics', queueController.getHospitalAnalytics);
  app.get('/api/notifications/logs', queueController.getNotificationLogs);

  // Thêm cổng test nhanh trạng thái server
  app.get('/health', (_req, res) => {
    res.json({ status: 'OK', message: 'DE CareFlow Server đang chạy ổn định.' });
  });

  // === THIẾT LẬP SOCKET.IO EVENT HANDLERS ===
  io.on('connection', (socket) => {
    console.log(`[WebSocket] Thiết bị kết nối mới: ${socket.id}`);

    socket.on('disconnect', () => {
      console.log(`[WebSocket] Thiết bị đã ngắt kết nối: ${socket.id}`);
    });

    // Sự kiện tùy chọn khi client tham gia phòng chuyên khoa cụ thể
    socket.on('join_department', (deptId) => {
      socket.join(deptId);
      console.log(`[WebSocket] Client ${socket.id} đã vào phòng khoa: ${deptId}`);
    });
  });

  return { server, io };
}
