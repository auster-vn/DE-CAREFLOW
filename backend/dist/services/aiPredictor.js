"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AIPredictor = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
class AIPredictor {
    static AVG_EXAM_TIME_MINS = 10; // Thời gian khám trung bình mặc định: 10 phút
    /**
     * Dự đoán thời gian chờ thông minh dựa trên số người chờ phía trước và số lượng bác sĩ đang hoạt động
     * @param departmentId ID khoa khám
     * @param queueId ID vé khám hiện tại
     * @returns Thời gian chờ dự kiến (phút) và vị trí hàng đợi
     */
    static async predictWaitTime(departmentId, queueId) {
        // Lấy vé hiện tại
        const currentTicket = await prisma.queue.findUnique({
            where: { id: queueId },
            include: { patient: true },
        });
        if (!currentTicket) {
            return { waitingTimeMins: 0, position: 0 };
        }
        // Nếu vé đã được gọi khám hoặc đã khám xong
        if (['CALLING', 'IN_PROGRESS', 'COMPLETED'].includes(currentTicket.status)) {
            return { waitingTimeMins: 0, position: 0 };
        }
        // Lấy danh sách bệnh nhân đang ở trạng thái READY sắp xếp theo độ ưu tiên
        const readyQueue = await prisma.queue.findMany({
            where: {
                departmentId,
                status: 'READY',
            },
            orderBy: [
                { priorityScore: 'desc' },
                { createdAt: 'asc' },
            ],
        });
        // Tìm vị trí của vé hiện tại trong hàng đợi READY
        const position = readyQueue.findIndex(item => item.id === queueId) + 1;
        // Lấy số lượng bác sĩ đang hoạt động (ACTIVE) trong khoa
        const activeDoctorsCount = await prisma.doctor.count({
            where: {
                departmentId,
                status: 'ACTIVE',
            },
        });
        const doctors = Math.max(1, activeDoctorsCount);
        // Tính toán thời gian chờ dự kiến dựa trên số người xếp trước (position - 1)
        // Áp dụng hệ số điều chỉnh nhỏ dựa trên độ ưu tiên của bản thân (người có độ ưu tiên cao sẽ được phục vụ sớm hơn)
        const baseWaitTime = ((position - 1) * this.AVG_EXAM_TIME_MINS) / doctors;
        // Giảm thời gian chờ dự kiến cho người có ưu tiên cao
        let adjustment = 1.0;
        if (currentTicket.patient.priorityType === 'EMERGENCY')
            adjustment = 0.05;
        else if (['ELDERLY', 'PREGNANT'].includes(currentTicket.patient.priorityType))
            adjustment = 0.6;
        else if (currentTicket.patient.priorityType === 'CHILD')
            adjustment = 0.8;
        const waitingTimeMins = Math.round(baseWaitTime * adjustment);
        return {
            waitingTimeMins: Math.max(0, waitingTimeMins),
            position: position || readyQueue.length + 1, // dự phòng
        };
    }
}
exports.AIPredictor = AIPredictor;
