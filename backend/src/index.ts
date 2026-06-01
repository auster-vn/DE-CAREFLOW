import { createServer } from './server';
import dotenv from 'dotenv';

dotenv.config();

const PORT = process.env.PORT || 8000;
const { server } = createServer();

server.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(`🚀 DE CareFlow Backend - Intelligent Patient Flow  `);
  console.log(`   Đang chạy tại: http://localhost:${PORT}        `);
  console.log(`   Môi trường: Development                        `);
  console.log(`===================================================`);
});
