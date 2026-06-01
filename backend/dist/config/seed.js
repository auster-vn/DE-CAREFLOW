"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
async function main() {
    console.log('Bắt đầu seeding dữ liệu mẫu cho DE CareFlow...');
    // 1. Dọn dẹp dữ liệu cũ (Xóa theo thứ tự ràng buộc khóa ngoại)
    await prisma.queueEvent.deleteMany({});
    await prisma.queue.deleteMany({});
    await prisma.doctor.deleteMany({});
    await prisma.patient.deleteMany({});
    await prisma.department.deleteMany({});
    console.log('Đã dọn dẹp cơ sở dữ liệu cũ.');
    // 2. Tạo các khoa khám bệnh (Departments)
    const depts = [
        { name: 'Khoa Tim mạch', code: 'CARD', location: 'Phòng 101 - Lầu 1' },
        { name: 'Khoa Tai Mũi Họng', code: 'ENT', location: 'Phòng 102 - Lầu 1' },
        { name: 'Khoa Nhi', code: 'PED', location: 'Phòng 103 - Tầng trệt' },
        { name: 'Phòng Xét nghiệm (CLS)', code: 'LAB', location: 'Phòng 201 - Lầu 2' },
        { name: 'Nhà thuốc Bệnh viện', code: 'PHAR', location: 'Quầy phát thuốc - Tầng trệt' },
    ];
    const createdDepts = [];
    for (const dept of depts) {
        const d = await prisma.department.create({ data: dept });
        createdDepts.push(d);
        console.log(`Đã tạo khoa: ${d.name} (${d.code})`);
    }
    const cardDept = createdDepts.find(d => d.code === 'CARD');
    const entDept = createdDepts.find(d => d.code === 'ENT');
    const pedDept = createdDepts.find(d => d.code === 'PED');
    const labDept = createdDepts.find(d => d.code === 'LAB');
    const pharDept = createdDepts.find(d => d.code === 'PHAR');
    // 3. Tạo danh sách bác sĩ (Doctors)
    const doctors = [
        { name: 'BS. Nguyễn Anh Tuấn', specialty: 'Chuyên gia Tim mạch', specialtyCode: 'CARD', deptId: cardDept.id },
        { name: 'BS. Lê Thị Hồng', specialty: 'Thạc sĩ Tim mạch học', specialtyCode: 'CARD', deptId: cardDept.id },
        { name: 'BS. Trần Văn Hùng', specialty: 'Bác sĩ Tai Mũi Họng', specialtyCode: 'ENT', deptId: entDept.id },
        { name: 'BS. Phạm Minh Anh', specialty: 'Bác sĩ Nhi khoa', specialtyCode: 'PED', deptId: pedDept.id },
        { name: 'KTV. Hoàng Xuân Việt', specialty: 'Kỹ thuật viên Xét nghiệm', specialtyCode: 'LAB', deptId: labDept.id },
        { name: 'DS. Nguyễn Thị Mai', specialty: 'Dược sĩ cấp phát', specialtyCode: 'PHAR', deptId: pharDept.id },
    ];
    for (const doc of doctors) {
        const d = await prisma.doctor.create({
            data: {
                name: doc.name,
                specialty: doc.specialty,
                departmentId: doc.deptId,
                status: 'ACTIVE',
            },
        });
        console.log(`Đã tạo nhân sự y tế: ${d.name} - ${d.specialty}`);
    }
    // 4. Tạo một số bệnh nhân mẫu (nhập sẵn để kiểm thử)
    const patients = [
        { name: 'Nguyễn Văn Bảy (Cụ Bảy)', phone: '0907123456', dob: '1951-05-15', gender: 'MALE', priorityType: 'ELDERLY' },
        { name: 'Trần Minh Quân (Bé)', phone: '0988776655', dob: '2021-10-20', gender: 'MALE', priorityType: 'CHILD' },
        { name: 'Lê Thị Mai (Bầu)', phone: '0912345678', dob: '1995-08-12', gender: 'FEMALE', priorityType: 'PREGNANT' },
        { name: 'Phạm Thành Long', phone: '0977112233', dob: '1988-02-28', gender: 'MALE', priorityType: 'REGULAR' },
    ];
    for (const p of patients) {
        const createdPatient = await prisma.patient.create({ data: p });
        console.log(`Đã tạo bệnh nhân mẫu: ${createdPatient.name} (${createdPatient.priorityType})`);
    }
    console.log('Hoàn tất seeding dữ liệu mẫu thành công!');
}
main()
    .catch((e) => {
    console.error('Lỗi seeding:', e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
