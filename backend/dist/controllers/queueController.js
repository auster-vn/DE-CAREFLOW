"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QueueController = void 0;
const client_1 = require("@prisma/client");
const queueEngine_1 = require("../services/queueEngine");
const aiPredictor_1 = require("../services/aiPredictor");
const hl7Middleware_1 = require("../middleware/hl7Middleware");
const notificationService_1 = require("../services/notificationService");
const prisma = new client_1.PrismaClient();
class QueueController {
    io;
    constructor(io) {
        this.io = io;
    }
    /**
     * Lấy danh sách toàn bộ khoa khám
     */
    getDepartments = async (_req, res) => {
        try {
            const departments = await prisma.department.findMany({
                orderBy: { code: 'asc' },
            });
            return res.json(departments);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Lấy danh sách bác sĩ
     */
    getDoctors = async (_req, res) => {
        try {
            const doctors = await prisma.doctor.findMany({
                include: { department: true },
                orderBy: { name: 'asc' },
            });
            return res.json(doctors);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Lấy dữ liệu tất cả hàng đợi
     */
    getQueues = async (req, res) => {
        try {
            const { departmentId, status } = req.query;
            const filter = {};
            if (departmentId)
                filter.departmentId = departmentId;
            if (status)
                filter.status = status;
            const queues = await prisma.queue.findMany({
                where: filter,
                include: {
                    patient: true,
                    department: true,
                    doctor: true,
                },
                orderBy: [
                    { priorityScore: 'desc' },
                    { createdAt: 'asc' },
                ],
            });
            return res.json(queues);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Kiosk: Bệnh nhân đăng ký lấy số khám
     */
    createTicket = async (req, res) => {
        try {
            const { name, phone, dob, gender, priorityType, departmentId, skipPayment } = req.body;
            if (!name || !phone || !departmentId) {
                return res.status(400).json({ error: 'Thiếu thông tin bắt buộc (Họ tên, SĐT, Khoa khám).' });
            }
            // 1. Tạo hoặc cập nhật thông tin bệnh nhân
            let patient = await prisma.patient.findFirst({
                where: { phone },
            });
            if (!patient) {
                patient = await prisma.patient.create({
                    data: { name, phone, dob: dob || '1990-01-01', gender: gender || 'MALE', priorityType },
                });
            }
            else {
                patient = await prisma.patient.update({
                    where: { id: patient.id },
                    data: { name, dob: dob || patient.dob, gender: gender || patient.gender, priorityType },
                });
            }
            // 2. Lấy khoa khám để tạo mã số vé
            const dept = await prisma.department.findUnique({
                where: { id: departmentId },
            });
            if (!dept) {
                return res.status(404).json({ error: 'Không tìm thấy khoa khám.' });
            }
            // 3. Đếm số lượng vé đã tạo trong ngày để sinh số thứ tự tiếp theo
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const ticketCount = await prisma.queue.count({
                where: {
                    departmentId,
                    createdAt: { gte: today },
                },
            });
            const nextNumber = (ticketCount + 1).toString().padStart(3, '0');
            const ticketNumber = `${dept.code}${nextNumber}`; // e.g. CARD001
            // 4. Quyết định trạng thái khởi tạo: Cấp cứu hoặc vé VIP thì READY luôn, thông thường thì PENDING_PAYMENT
            const isEmergency = priorityType === 'EMERGENCY';
            const initialStatus = (isEmergency || skipPayment) ? 'READY' : 'PENDING_PAYMENT';
            const initialScore = queueEngine_1.QueueEngine.calculateScore(priorityType, new Date());
            const queueItem = await prisma.queue.create({
                data: {
                    ticketNumber,
                    patientId: patient.id,
                    departmentId,
                    status: initialStatus,
                    priorityScore: initialScore,
                    activatedAt: initialStatus === 'READY' ? new Date() : null,
                },
                include: {
                    patient: true,
                    department: true,
                },
            });
            // 5. Ghi log sự kiện khởi tạo
            await prisma.queueEvent.create({
                data: {
                    queueId: queueItem.id,
                    eventType: 'REGISTERED',
                    payload: JSON.stringify({
                        priorityType,
                        initialStatus,
                        initialScore,
                    }),
                },
            });
            // 6. Phát WebSocket nếu có trạng thái READY
            if (initialStatus === 'READY' && this.io) {
                this.io.emit('QUEUE_UPDATED', {
                    departmentId,
                    event: 'PATIENT_READY',
                    queueItem,
                });
                // Tự động kiểm tra để gửi tin nhắn nhắc nhở
                await notificationService_1.NotificationService.checkAndNotifyQueue(departmentId, this.io);
            }
            return res.status(201).json(queueItem);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Giả lập HIS: Thực hiện thanh toán phí khám để kích hoạt vé
     */
    triggerHISPayment = async (req, res) => {
        try {
            const { ticketNumber } = req.body;
            if (!ticketNumber) {
                return res.status(400).json({ error: 'Thiếu mã số vé ticketNumber.' });
            }
            // Giả lập tin nhắn FHIR ServiceRequest
            const fhirMessage = {
                resourceType: 'ServiceRequest',
                status: 'active',
                identifier: [
                    {
                        system: 'http://hospital.org/tickets',
                        value: ticketNumber,
                    },
                ],
            };
            const result = await hl7Middleware_1.HL7IntegrationService.handleFHIRPaymentEvent(fhirMessage, this.io);
            if (result.success) {
                // Tự động kiểm tra hàng đợi để bắn SMS/Zalo OA
                await notificationService_1.NotificationService.checkAndNotifyQueue(result.queueItem.departmentId, this.io);
                return res.json(result);
            }
            else {
                return res.status(400).json(result);
            }
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Bác sĩ: Gọi bệnh nhân tiếp theo (Theo thuật toán Xếp hàng Động)
     */
    callNextPatient = async (req, res) => {
        try {
            const { doctorId, departmentId } = req.body;
            if (!doctorId || !departmentId) {
                return res.status(400).json({ error: 'Thiếu doctorId hoặc departmentId.' });
            }
            // 1. Kiểm tra xem bác sĩ có đang bận khám ca nào không (Trạng thái CALLING hoặc IN_PROGRESS)
            // Nếu có, chuyển ca đó sang SKIPPED hoặc yêu cầu hoàn thành trước
            const activeQueue = await prisma.queue.findFirst({
                where: {
                    doctorId,
                    status: { in: ['CALLING', 'IN_PROGRESS'] },
                },
            });
            if (activeQueue) {
                return res.status(400).json({
                    error: 'Bác sĩ hiện đang có ca khám dở dang. Vui lòng hoàn thành hoặc bỏ qua ca hiện tại trước khi gọi số tiếp theo.',
                    currentActiveTicket: activeQueue.ticketNumber,
                });
            }
            // 2. Lấy bệnh nhân có điểm ưu tiên cao nhất qua Engine
            const nextQueueItem = await queueEngine_1.QueueEngine.getNextPatient(departmentId);
            if (!nextQueueItem) {
                return res.status(404).json({ message: 'Không có bệnh nhân nào đang chờ trong hàng đợi.' });
            }
            // 3. Cập nhật trạng thái vé sang CALLING
            const updatedQueue = await prisma.queue.update({
                where: { id: nextQueueItem.id },
                data: {
                    status: 'CALLING',
                    doctorId,
                    calledAt: new Date(),
                },
                include: {
                    patient: true,
                    department: true,
                    doctor: true,
                },
            });
            // 4. Lưu vết sự kiện
            await prisma.queueEvent.create({
                data: {
                    queueId: updatedQueue.id,
                    eventType: 'CALLED',
                    payload: JSON.stringify({ doctorId, calledAt: updatedQueue.calledAt }),
                },
            });
            // 5. Phát sóng realtime: Toàn bộ bảng TV, điều dưỡng, bệnh nhân sẽ nhận được cập nhật tức thời
            if (this.io) {
                this.io.emit('QUEUE_UPDATED', {
                    departmentId,
                    event: 'PATIENT_CALLED',
                    queueItem: updatedQueue,
                });
                // Gọi âm thanh tự động trên TV
                this.io.emit('VOICE_CALL', {
                    ticketNumber: updatedQueue.ticketNumber,
                    room: updatedQueue.department.location,
                    patientName: updatedQueue.patient.name,
                });
            }
            return res.json(updatedQueue);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Bác sĩ: Gọi lại số hiện tại (Recall)
     */
    recallPatient = async (req, res) => {
        try {
            const { queueId } = req.body;
            if (!queueId)
                return res.status(400).json({ error: 'Thiếu queueId.' });
            const item = await prisma.queue.findUnique({
                where: { id: queueId },
                include: { patient: true, department: true },
            });
            if (!item || item.status !== 'CALLING') {
                return res.status(400).json({ error: 'Vé khám không ở trạng thái đang gọi.' });
            }
            if (this.io) {
                this.io.emit('VOICE_CALL', {
                    ticketNumber: item.ticketNumber,
                    room: item.department.location,
                    patientName: item.patient.name,
                });
            }
            return res.json({ success: true, message: `Đã phát lại âm thanh gọi vé ${item.ticketNumber}` });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Bác sĩ: Bắt đầu khám (In progress)
     */
    startExamination = async (req, res) => {
        try {
            const { queueId } = req.body;
            if (!queueId)
                return res.status(400).json({ error: 'Thiếu queueId.' });
            const updated = await prisma.queue.update({
                where: { id: queueId },
                data: { status: 'IN_PROGRESS' },
                include: { patient: true, department: true, doctor: true },
            });
            await prisma.queueEvent.create({
                data: {
                    queueId: updated.id,
                    eventType: 'IN_PROGRESS',
                    payload: JSON.stringify({ startedAt: new Date() }),
                },
            });
            if (this.io) {
                this.io.emit('QUEUE_UPDATED', {
                    departmentId: updated.departmentId,
                    event: 'EXAM_STARTED',
                    queueItem: updated,
                });
            }
            return res.json(updated);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Bác sĩ: Bỏ qua số khám (Skipped / No-show)
     */
    skipPatient = async (req, res) => {
        try {
            const { queueId } = req.body;
            if (!queueId)
                return res.status(400).json({ error: 'Thiếu queueId.' });
            const updated = await prisma.queue.update({
                where: { id: queueId },
                data: { status: 'SKIPPED' },
                include: { patient: true, department: true, doctor: true },
            });
            await prisma.queueEvent.create({
                data: {
                    queueId: updated.id,
                    eventType: 'SKIPPED',
                    payload: JSON.stringify({ skippedAt: new Date() }),
                },
            });
            if (this.io) {
                this.io.emit('QUEUE_UPDATED', {
                    departmentId: updated.departmentId,
                    event: 'PATIENT_SKIPPED',
                    queueItem: updated,
                });
                // Tự động kiểm tra hàng đợi gửi thông báo cho các bệnh nhân sau
                await notificationService_1.NotificationService.checkAndNotifyQueue(updated.departmentId, this.io);
            }
            return res.json(updated);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Bác sĩ: Hoàn thành khám. Có hỗ trợ chuyển tuyến khám luồng (Lab, Pharmacy)
     */
    completeExamination = async (req, res) => {
        try {
            const { queueId, nextStepDepartmentCode } = req.body; // nextStepDepartmentCode: 'LAB' hoặc 'PHAR'
            if (!queueId)
                return res.status(400).json({ error: 'Thiếu queueId.' });
            const currentQueue = await prisma.queue.findUnique({
                where: { id: queueId },
                include: { patient: true, department: true },
            });
            if (!currentQueue) {
                return res.status(404).json({ error: 'Không tìm thấy vé khám.' });
            }
            // 1. Cập nhật trạng thái hoàn thành cho vé khám hiện tại
            const updated = await prisma.queue.update({
                where: { id: queueId },
                data: {
                    status: 'COMPLETED',
                    completedAt: new Date(),
                },
                include: { patient: true, department: true, doctor: true },
            });
            await prisma.queueEvent.create({
                data: {
                    queueId: updated.id,
                    eventType: 'COMPLETED',
                    payload: JSON.stringify({ completedAt: updated.completedAt, nextStepDepartmentCode }),
                },
            });
            let nextQueueItem = null;
            // 2. Nếu bác sĩ chỉ định chuyển tiếp khám CLS (Xét nghiệm) hoặc lĩnh thuốc (Dược)
            if (nextStepDepartmentCode) {
                const nextDept = await prisma.department.findUnique({
                    where: { code: nextStepDepartmentCode },
                });
                if (nextDept) {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const ticketCount = await prisma.queue.count({
                        where: {
                            departmentId: nextDept.id,
                            createdAt: { gte: today },
                        },
                    });
                    const nextNumber = (ticketCount + 1).toString().padStart(3, '0');
                    const ticketNumber = `${nextDept.code}${nextNumber}`;
                    // Đóng vai trò Patient Journey Token chuyển tiếp
                    // Điểm ưu tiên được tính dựa trên thời gian bắt đầu hành trình ban đầu của bệnh nhân
                    // để những bệnh nhân chuyển khoa được ưu tiên hơn bệnh nhân mới vào viện
                    const score = queueEngine_1.QueueEngine.calculateScore(updated.patient.priorityType, currentQueue.createdAt);
                    nextQueueItem = await prisma.queue.create({
                        data: {
                            ticketNumber,
                            patientId: updated.patientId,
                            departmentId: nextDept.id,
                            status: 'READY', // Không cần thanh toán lại nếu đã gộp gói khám
                            priorityScore: score,
                            activatedAt: new Date(),
                        },
                        include: {
                            patient: true,
                            department: true,
                        },
                    });
                    await prisma.queueEvent.create({
                        data: {
                            queueId: nextQueueItem.id,
                            eventType: 'REGISTERED',
                            payload: JSON.stringify({
                                sourceQueueId: queueId,
                                note: `Chuyển tiếp tự động từ khoa ${updated.department.name}`,
                            }),
                        },
                    });
                    if (this.io) {
                        this.io.emit('QUEUE_UPDATED', {
                            departmentId: nextDept.id,
                            event: 'PATIENT_READY',
                            queueItem: nextQueueItem,
                        });
                        await notificationService_1.NotificationService.checkAndNotifyQueue(nextDept.id, this.io);
                    }
                }
            }
            if (this.io) {
                this.io.emit('QUEUE_UPDATED', {
                    departmentId: updated.departmentId,
                    event: 'EXAM_COMPLETED',
                    queueItem: updated,
                });
                await notificationService_1.NotificationService.checkAndNotifyQueue(updated.departmentId, this.io);
            }
            return res.json({
                completedQueueItem: updated,
                transferredQueueItem: nextQueueItem,
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Điều dưỡng: Thay đổi độ ưu tiên thủ công (Can thiệp Triage)
     */
    overridePriority = async (req, res) => {
        try {
            const { queueId, newPriorityType } = req.body;
            if (!queueId || !newPriorityType) {
                return res.status(400).json({ error: 'Thiếu thông tin queueId hoặc newPriorityType.' });
            }
            const queueItem = await prisma.queue.findUnique({
                where: { id: queueId },
                include: { patient: true },
            });
            if (!queueItem) {
                return res.status(404).json({ error: 'Không tìm thấy vé khám.' });
            }
            // 1. Cập nhật phân loại ưu tiên cho bệnh nhân
            await prisma.patient.update({
                where: { id: queueItem.patientId },
                data: { priorityType: newPriorityType },
            });
            // 2. Tính lại điểm ưu tiên hàng đợi
            const newScore = queueEngine_1.QueueEngine.calculateScore(newPriorityType, queueItem.createdAt);
            const updatedQueue = await prisma.queue.update({
                where: { id: queueId },
                data: { priorityScore: newScore },
                include: { patient: true, department: true },
            });
            // 3. Ghi sự kiện điều dưỡng can thiệp
            await prisma.queueEvent.create({
                data: {
                    queueId,
                    eventType: 'READY', // Reset trạng thái sẵn sàng khám theo độ ưu tiên mới
                    payload: JSON.stringify({
                        note: 'Điều dưỡng thay đổi mức độ ưu tiên thủ công',
                        oldPriority: queueItem.patient.priorityType,
                        newPriority: newPriorityType,
                        newScore,
                    }),
                },
            });
            if (this.io) {
                this.io.emit('QUEUE_UPDATED', {
                    departmentId: updatedQueue.departmentId,
                    event: 'PRIORITY_OVERRIDDEN',
                    queueItem: updatedQueue,
                });
                await notificationService_1.NotificationService.checkAndNotifyQueue(updatedQueue.departmentId, this.io);
            }
            return res.json(updatedQueue);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Bệnh nhân QR: Quét mã QR tra cứu số chờ hiện tại và thời gian dự kiến từ xa
     */
    getPatientStatus = async (req, res) => {
        try {
            const { ticketNumber } = req.params;
            if (!ticketNumber) {
                return res.status(400).json({ error: 'Thiếu mã số vé.' });
            }
            const queueItem = await prisma.queue.findUnique({
                where: { ticketNumber },
                include: { patient: true, department: true, doctor: true },
            });
            if (!queueItem) {
                return res.status(404).json({ error: 'Không tìm thấy thông tin vé khám. Vui lòng kiểm tra lại mã QR.' });
            }
            // Dự báo vị trí và thời gian chờ
            const prediction = await aiPredictor_1.AIPredictor.predictWaitTime(queueItem.departmentId, queueItem.id);
            // Đếm số người đang khám trước mặt
            const currentExamining = await prisma.queue.findFirst({
                where: {
                    departmentId: queueItem.departmentId,
                    status: 'CALLING',
                },
            });
            return res.json({
                ticketNumber: queueItem.ticketNumber,
                patientName: queueItem.patient.name,
                departmentName: queueItem.department.name,
                departmentLocation: queueItem.department.location,
                status: queueItem.status,
                createdAt: queueItem.createdAt,
                activatedAt: queueItem.activatedAt,
                calledAt: queueItem.calledAt,
                completedAt: queueItem.completedAt,
                priorityType: queueItem.patient.priorityType,
                queuePosition: prediction.position,
                estimatedWaitTimeMins: prediction.waitingTimeMins,
                currentExaminingTicket: currentExamining?.ticketNumber || 'Không có',
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Dashboard: Thống kê hiệu suất bệnh viện thời gian thực
     */
    getHospitalAnalytics = async (_req, res) => {
        try {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            // 1. Tổng số bệnh nhân đăng ký hôm nay
            const totalTickets = await prisma.queue.count({
                where: { createdAt: { gte: today } },
            });
            // 2. Phân loại theo trạng thái
            const completedCount = await prisma.queue.count({
                where: { createdAt: { gte: today }, status: 'COMPLETED' },
            });
            const waitingCount = await prisma.queue.count({
                where: { createdAt: { gte: today }, status: 'READY' },
            });
            const skippedCount = await prisma.queue.count({
                where: { createdAt: { gte: today }, status: 'SKIPPED' },
            });
            // 3. Thời gian chờ đợi trung bình (Từ lúc kích hoạt READY -> Bác sĩ bấm CALLING)
            const servedQueues = await prisma.queue.findMany({
                where: {
                    createdAt: { gte: today },
                    activatedAt: { not: null },
                    calledAt: { not: null },
                },
                select: {
                    activatedAt: true,
                    calledAt: true,
                },
            });
            let totalWaitTimeMs = 0;
            servedQueues.forEach(q => {
                if (q.calledAt && q.activatedAt) {
                    totalWaitTimeMs += q.calledAt.getTime() - q.activatedAt.getTime();
                }
            });
            const avgWaitTimeMins = servedQueues.length > 0
                ? Math.round((totalWaitTimeMs / servedQueues.length) / 60000)
                : 0;
            // 4. Lưu lượng theo từng khoa khám
            const departments = await prisma.department.findMany({
                include: {
                    _count: {
                        select: {
                            queues: {
                                where: { createdAt: { gte: today } },
                            },
                        },
                    },
                },
            });
            const deptFlow = departments.map(d => ({
                name: d.name,
                code: d.code,
                count: d._count.queues,
            }));
            // 5. Tỷ lệ bỏ khám (No-show rate)
            const noShowRate = totalTickets > 0
                ? Number(((skippedCount / totalTickets) * 100).toFixed(1))
                : 0;
            return res.json({
                totalTickets,
                completedCount,
                waitingCount,
                skippedCount,
                avgWaitTimeMins,
                noShowRate,
                departmentFlow: deptFlow,
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    };
    /**
     * Lấy lịch sử thông báo gửi đi (SMS/Zalo simulation)
     */
    getNotificationLogs = (_req, res) => {
        return res.json(notificationService_1.NotificationService.getLogs());
    };
}
exports.QueueController = QueueController;
