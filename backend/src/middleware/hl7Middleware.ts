import { PrismaClient } from '@prisma/client';
import { QueueEngine } from '../services/queueEngine';

const prisma = new PrismaClient();

export class HL7IntegrationService {
  /**
   * Mô phỏng tiếp nhận tin nhắn FHIR (Fast Healthcare Interoperability Resources) từ hệ thống HIS.
   * Định dạng tin nhắn FHIR ServiceRequest để kích hoạt vé khám sau khi hoàn tất thanh toán.
   */
  public static async handleFHIRPaymentEvent(fhirMessage: any, io?: any): Promise<any> {
    try {
      const resourceType = fhirMessage.resourceType;
      if (resourceType !== 'ServiceRequest') {
        throw new Error('Định dạng tài nguyên FHIR không hợp lệ. Mong đợi "ServiceRequest".');
      }

      const status = fhirMessage.status; // 'active' biểu thị thanh toán thành công, dịch vụ sẵn sàng
      const ticketNumber = fhirMessage.identifier?.find((id: any) => id.system === 'http://hospital.org/tickets')?.value;

      if (!ticketNumber) {
        throw new Error('Không tìm thấy mã số ticketNumber trong tin nhắn FHIR.');
      }

      if (status !== 'active') {
        throw new Error(`Trạng thái ServiceRequest chưa kích hoạt: ${status}`);
      }

      // 1. Tìm vé khám tương ứng trong database có trạng thái PENDING_PAYMENT
      const queueItem = await prisma.queue.findFirst({
        where: {
          ticketNumber,
          status: 'PENDING_PAYMENT',
        },
        include: {
          patient: true,
          department: true,
        },
      });

      if (!queueItem) {
        return {
          success: false,
          message: `Không tìm thấy vé ${ticketNumber} ở trạng thái chờ thanh toán.`,
        };
      }

      // 2. Tính toán điểm ưu tiên ban đầu
      const initialScore = QueueEngine.calculateScore(queueItem.patient.priorityType, queueItem.createdAt);

      // 3. Đổi trạng thái sang READY và lưu thời điểm kích hoạt
      const updatedQueue = await prisma.queue.update({
        where: { id: queueItem.id },
        data: {
          status: 'READY',
          activatedAt: new Date(),
          priorityScore: initialScore,
        },
        include: {
          patient: true,
          department: true,
        },
      });

      // 4. Lưu vết sự kiện vào bảng QueueEvent
      await prisma.queueEvent.create({
        data: {
          queueId: updatedQueue.id,
          eventType: 'PAID',
          payload: JSON.stringify({
            activatedAt: updatedQueue.activatedAt,
            initialScore,
            fhirSourceMessage: fhirMessage,
          }),
        },
      });

      // 5. Phát sóng sự kiện cập nhật thời gian thực qua WebSocket
      if (io) {
        io.emit('QUEUE_UPDATED', {
          departmentId: updatedQueue.departmentId,
          event: 'PAYMENT_COMPLETED',
          queueItem: updatedQueue,
        });
      }

      return {
        success: true,
        message: `Tích hợp HIS thành công: Đã kích hoạt vé ${ticketNumber} sang READY.`,
        queueItem: updatedQueue,
      };
    } catch (error: any) {
      console.error('Lỗi tích hợp HL7/FHIR:', error.message);
      return {
        success: false,
        message: error.message,
      };
    }
  }

  /**
   * Giả lập một bản tin HL7 v2 ADT^A08 (Update Patient Information / Visit details)
   * dùng để gửi thông tin thanh toán dạng text truyền thống
   */
  public static async parseHL7v2Payment(hl7String: string, io?: any): Promise<any> {
    // Ví dụ bản tin HL7 v2:
    // MSH|^~\&|HIS|HOSPITAL|QUEUE_SYS|CAREFLOW|20260601150000||ADT^A08|MSG00001|P|2.5
    // EVN|A08|20260601150000
    // PID|||P001||Nguyen Van A||19800101|M
    // PV1||O|CARD|||||DOC001|
    // ORC|RE|C102|||||||20260601150000|||
    
    try {
      const lines = hl7String.split('\n');
      let ticketNumber = '';
      let status = 'active'; // Giả định khi nhận được là đã kích hoạt thanh toán

      for (const line of lines) {
        const fields = line.split('|');
        const segment = fields[0];

        if (segment === 'ORC') {
          // Trường thứ 2 trong ORC chứa mã Order Control & Ticket Number
          ticketNumber = fields[2];
        }
      }

      if (!ticketNumber) {
        throw new Error('Không thể phân tích ticketNumber từ phân đoạn ORC của tin nhắn HL7 v2.');
      }

      // Tạo tin nhắn FHIR giả để xử lý thông qua luồng chuẩn
      const fhirMessage = {
        resourceType: 'ServiceRequest',
        status: status,
        identifier: [
          {
            system: 'http://hospital.org/tickets',
            value: ticketNumber,
          },
        ],
      };

      return await this.handleFHIRPaymentEvent(fhirMessage, io);
    } catch (error: any) {
      return {
        success: false,
        message: `Lỗi phân tích HL7 v2: ${error.message}`,
      };
    }
  }
}
