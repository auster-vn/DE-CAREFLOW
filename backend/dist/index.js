"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const server_1 = require("./server");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const PORT = process.env.PORT || 8000;
const { server } = (0, server_1.createServer)();
server.listen(PORT, () => {
    console.log(`===================================================`);
    console.log(`🚀 DE CareFlow Backend - Intelligent Patient Flow  `);
    console.log(`   Đang chạy tại: http://localhost:${PORT}        `);
    console.log(`   Môi trường: Development                        `);
    console.log(`===================================================`);
});
