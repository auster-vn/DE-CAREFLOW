"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationService = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
class NotificationService {
    // Bộ nhớ đệm lưu log thông báo trong phiên làm việc để hiển thị trên UI Admin/Nurse
    static notificationLogs = [];
    /**
     * Kiểm tra hàng đợi và tự động gửi thông báo nếu bệnh nhân còn cách lượt khám <= 5 người
     * @param departmentId ID khoa khám
     * @param io Socket.io server instance để phát sóng sự kiện thông báo thời gian thực
     */
    static async checkAndNotifyQueue(departmentId, io) {
        // 1. Lấy danh sách hàng đợi READY hiện tại của khoa
        const readyQueue = await prisma.queue.findMany({
            where: {
                departmentId,
                status: 'READY',
            },
            include: {
                patient: true,
                department: true,
            },
            orderBy: [
                { priorityScore: 'desc' },
                { createdAt: 'asc' },
            ],
        });
        // 2. Với mỗi bệnh nhân trong hàng đợi, kiểm tra vị trí của họ
        for (let i = 0; i < readyQueue.length; i++) {
            const item = readyQueue[i];
            const position = i + 1;
            // Logic: Gửi thông báo khi còn đúng 5 người trước mặt (vị trí thứ 6 trong danh sách hàng đợi READY)
            if (position === 6) {
                await this.sendNotification(item.patient.name, item.patient.phone, item.ticketNumber, item.department.name, position - 1, io);
            }
        }
    }
    /**
     * Giả lập gửi thông báo SMS/Zalo OA
     */
    static async sendNotification(patientName, phone, ticketNumber, departmentName, peopleAhead, io) {
        const message = `[DE CareFlow] Kính gửi Quý khách ${patientName}, số thứ tự của quý khách là ${ticketNumber} tại ${departmentName}. Chỉ còn ${peopleAhead} người nữa là đến lượt khám của quý khách. Xin vui lòng di chuyển về khu vực phòng khám. Trân trọng!`;
        const log = {
            id: Math.random().toString(36).substring(7),
            patientName,
            phone,
            ticketNumber,
            message,
            sentAt: new Date(),
        };
        // Đẩy vào danh sách log
        this.notificationLogs.unshift(log);
        // Phát sóng sự kiện thông báo realtime
        if (io) {
            io.emit('NOTIFICATION_SENT', log);
        }
        console.log(`\n=== MOCK NOTIFICATION SENT ===`);
        console.log(`To: ${patientName} (${phone})`);
        console.log(`Msg: ${message}`);
        console.log(`=============================\n`);
    }
    /**
     * Lấy lịch sử thông báo đã gửi
     */
    static getLogs() {
        return this.notificationLogs;
    }
}
exports.NotificationService = NotificationService;
