"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QueueEngine = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
class QueueEngine {
    /**
     * Tính toán điểm ưu tiên động cho hàng đợi
     * @param priorityType Phân loại ưu tiên: REGULAR, ELDERLY, PREGNANT, CHILD, EMERGENCY
     * @param arrivalTime Thời gian tiếp nhận vé khám
     * @returns Điểm ưu tiên động (điểm càng cao càng được xếp lên trước)
     */
    static calculateScore(priorityType, arrivalTime) {
        let baseScore = 100;
        switch (priorityType) {
            case 'EMERGENCY':
                baseScore = 9999; // Cấp cứu được gọi ngay lập tức
                break;
            case 'ELDERLY':
            case 'PREGNANT':
                baseScore = 300; // Người già (>70) và phụ nữ mang thai
                break;
            case 'CHILD':
                baseScore = 200; // Trẻ em dưới 6 tuổi
                break;
            case 'REGULAR':
            default:
                baseScore = 100; // Khách hàng thông thường
                break;
        }
        // Thời gian chờ đợi tính bằng phút
        const waitingTimeMs = new Date().getTime() - new Date(arrivalTime).getTime();
        const waitingTimeMinutes = Math.max(0, waitingTimeMs / 60000);
        // Công thức tính điểm ưu tiên động:
        // Điểm = (Điểm cơ bản * 100) + (Thời gian chờ tính bằng phút * 1.5)
        // Tự động cộng điểm ưu tiên theo thời gian chờ để tránh việc bệnh nhân thường bị trôi vô hạn khi có ca ưu tiên liên tục
        const priorityScore = baseScore * 100 + waitingTimeMinutes * 1.5;
        return Number(priorityScore.toFixed(2));
    }
    /**
     * Cập nhật điểm ưu tiên cho toàn bộ bệnh nhân có trạng thái READY trong một khoa
     * @param departmentId ID khoa cần cập nhật
     */
    static async refreshQueueScores(departmentId) {
        const readyQueues = await prisma.queue.findMany({
            where: {
                departmentId,
                status: 'READY',
            },
            include: {
                patient: true,
            },
        });
        for (const item of readyQueues) {
            const score = this.calculateScore(item.patient.priorityType, item.createdAt);
            await prisma.queue.update({
                where: { id: item.id },
                data: { priorityScore: score },
            });
        }
    }
    /**
     * Lấy bệnh nhân tiếp theo theo thuật toán xếp hàng động
     * @param departmentId ID khoa khám
     * @returns Queue item tiếp theo hoặc null
     */
    static async getNextPatient(departmentId) {
        // 1. Cập nhật điểm ưu tiên động trước khi lấy dữ liệu để đảm bảo chính xác theo thời gian hiện tại
        await this.refreshQueueScores(departmentId);
        // 2. Lấy ra bệnh nhân có điểm ưu tiên cao nhất, ưu tiên người đến trước nếu bằng điểm
        const nextPatient = await prisma.queue.findFirst({
            where: {
                departmentId,
                status: 'READY',
            },
            orderBy: [
                { priorityScore: 'desc' },
                { createdAt: 'asc' },
            ],
        });
        return nextPatient;
    }
}
exports.QueueEngine = QueueEngine;
