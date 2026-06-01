import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { 
  Building2, 
  Tv, 
  UserSquare2, 
  Activity, 
  Layers, 
  QrCode, 
  Volume2, 
  Clock, 
  Users, 
  UserCheck, 
  UserX, 
  Plus, 
  Bell, 
  ShieldAlert, 
  Sparkles,
  CreditCard,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  Search
} from 'lucide-react';

// Cấu hình Socket URL kết nối Backend
const SOCKET_URL = 'http://localhost:8000';

// Interfaces định nghĩa kiểu dữ liệu
interface Patient {
  id: string;
  name: string;
  phone: string;
  dob: string;
  gender: string;
  priorityType: string;
}

interface Department {
  id: string;
  name: string;
  code: string;
  location: string;
}

interface Doctor {
  id: string;
  name: string;
  specialty: string;
  departmentId: string;
  department?: Department;
  status: string;
}

interface QueueItem {
  id: string;
  ticketNumber: string;
  patientId: string;
  patient: Patient;
  departmentId: string;
  department: Department;
  doctorId: string | null;
  doctor: Doctor | null;
  status: string; // PENDING_PAYMENT, READY, CALLING, IN_PROGRESS, SKIPPED, COMPLETED
  priorityScore: number;
  createdAt: string;
  activatedAt: string | null;
  calledAt: string | null;
  completedAt: string | null;
}

interface NotificationLog {
  id: string;
  patientName: string;
  phone: string;
  ticketNumber: string;
  message: string;
  sentAt: string;
}

export default function App() {
  const [isConnected, setIsConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<'kiosk' | 'tv' | 'doctor' | 'nurse' | 'patient' | 'analytics'>('kiosk');
  
  // Dữ liệu danh mục
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  
  // Kiosk Form States
  const [kioskName, setKioskName] = useState('');
  const [kioskPhone, setKioskPhone] = useState('');
  const [kioskDob, setKioskDob] = useState('1980-01-01');
  const [kioskGender, setKioskGender] = useState('MALE');
  const [kioskPriority, setKioskPriority] = useState('REGULAR');
  const [kioskDeptId, setKioskDeptId] = useState('');
  const [lastCreatedTicket, setLastCreatedTicket] = useState<QueueItem | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);

  // Doctor States
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [currentDoctor, setCurrentDoctor] = useState<Doctor | null>(null);
  
  // Patient States
  const [patientSearchTicket, setPatientSearchTicket] = useState('');
  const [patientStatusData, setPatientStatusData] = useState<any>(null);
  const [showNotificationPopup, setShowNotificationPopup] = useState(false);
  const [latestPopupMsg, setLatestPopupMsg] = useState('');

  // Analytics KPI States
  const [analyticsData, setAnalyticsData] = useState<any>({
    totalTickets: 0,
    completedCount: 0,
    waitingCount: 0,
    skippedCount: 0,
    avgWaitTimeMins: 0,
    noShowRate: 0,
    departmentFlow: []
  });

  // Nurse Search & Filters
  const [nurseSearchQuery, setNurseSearchQuery] = useState('');

  // Sound Synth Ref
  const isSpeechEnabled = useRef(true);

  // 1. Kết nối Socket.IO & Load danh mục
  useEffect(() => {
    const socketCon = io(SOCKET_URL);

    socketCon.on('connect', () => {
      setIsConnected(true);
    });

    socketCon.on('disconnect', () => {
      setIsConnected(false);
    });

    // Nhận sự kiện cập nhật hàng đợi thời gian thực
    socketCon.on('QUEUE_UPDATED', () => {
      fetchQueues();
      fetchAnalytics();
    });

    // Nhận sự kiện thông báo SMS/Zalo OA giả lập
    socketCon.on('NOTIFICATION_SENT', (log: NotificationLog) => {
      setNotifications(prev => [log, ...prev]);
      
      // Hiển thị Popup đẩy tin giả lập ở góc màn hình cho người dùng quan sát
      setLatestPopupMsg(log.message);
      setShowNotificationPopup(true);
      setTimeout(() => setShowNotificationPopup(false), 8000);
    });

    // Nhận sự kiện gọi số loa phát TV (Text-to-Speech)
    socketCon.on('VOICE_CALL', (data: { ticketNumber: string; room: string; patientName: string }) => {
      if (isSpeechEnabled.current) {
        speakText(`Xin mời bệnh nhân ${data.patientName}, mang số thứ tự ${data.ticketNumber}, di chuyển vào ${data.room} để khám bệnh.`);
      }
    });

    // Load dữ liệu ban đầu
    fetchInitialData();

    return () => {
      socketCon.disconnect();
    };
  }, []);

  // Gọi API lấy dữ liệu ban đầu
  const fetchInitialData = async () => {
    try {
      const [deptsRes, docsRes] = await Promise.all([
        fetch(`${SOCKET_URL}/api/departments`),
        fetch(`${SOCKET_URL}/api/doctors`)
      ]);
      const deptsData = await deptsRes.json();
      const docsData = await docsRes.json();
      
      setDepartments(deptsData);
      setDoctors(docsData);
      
      if (deptsData.length > 0) setKioskDeptId(deptsData[0].id);
      if (docsData.length > 0) {
        setSelectedDoctorId(docsData[0].id);
        setCurrentDoctor(docsData[0]);
      }
      
      await fetchQueues();
      await fetchAnalytics();
      await fetchNotificationLogs();
    } catch (e) {
      console.error("Lỗi lấy dữ liệu ban đầu:", e);
    }
  };

  const fetchQueues = async () => {
    try {
      const res = await fetch(`${SOCKET_URL}/api/queues`);
      const data = await res.json();
      setQueues(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch(`${SOCKET_URL}/api/analytics`);
      const data = await res.json();
      setAnalyticsData(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchNotificationLogs = async () => {
    try {
      const res = await fetch(`${SOCKET_URL}/api/notifications/logs`);
      const data = await res.json();
      setNotifications(data);
    } catch (e) {
      console.error(e);
    }
  };

  // Giọng nói AI TV tiếng Việt
  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      // Hủy mọi âm thanh đang đọc dở để tránh xếp hàng phát âm thanh dài
      window.speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'vi-VN';
      utterance.rate = 0.85; // Tốc độ vừa phải dễ nghe
      utterance.pitch = 1.0;
      
      // Cố gắng chọn giọng đọc tiếng Việt nếu trình duyệt có sẵn
      const voices = window.speechSynthesis.getVoices();
      const viVoice = voices.find(v => v.lang.includes('vi') || v.name.includes('Vietnamese'));
      if (viVoice) {
        utterance.voice = viVoice;
      }
      
      window.speechSynthesis.speak(utterance);
    }
  };

  // 2. NGHIỆP VỤ KIOSK
  const handleKioskRegister = async (e: React.FormEvent, skipPayment = false) => {
    e.preventDefault();
    if (!kioskName || !kioskPhone) {
      alert("Vui lòng điền đầy đủ họ tên và số điện thoại.");
      return;
    }

    setIsPrinting(true);
    try {
      const res = await fetch(`${SOCKET_URL}/api/kiosk/ticket`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: kioskName,
          phone: kioskPhone,
          dob: kioskDob,
          gender: kioskGender,
          priorityType: kioskPriority,
          departmentId: kioskDeptId,
          skipPayment // Nếu click nút test nhanh sẽ skip payment
        })
      });

      const ticket = await res.json();
      setLastCreatedTicket(ticket);
      
      // Reset form
      setKioskName('');
      setKioskPhone('');
      setKioskPriority('REGULAR');
      
      // Mô phỏng hiệu ứng in phiếu
      setTimeout(() => {
        setIsPrinting(false);
      }, 1500);

    } catch (err) {
      console.error(err);
      setIsPrinting(false);
    }
  };

  // 3. GIẢ LẬP HIS THANH TOÁN
  const simulatePayment = async (ticketNumber: string) => {
    try {
      const res = await fetch(`${SOCKET_URL}/api/his/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketNumber })
      });
      const data = await res.json();
      if (data.success) {
        // Cập nhật lại vé đang in nếu trùng
        if (lastCreatedTicket && lastCreatedTicket.ticketNumber === ticketNumber) {
          setLastCreatedTicket(prev => prev ? { ...prev, status: 'READY' } : null);
        }
        fetchQueues();
        fetchAnalytics();
        alert(`Đã đóng tiền phí khám cho số thứ tự: ${ticketNumber}. Vé đã được kích hoạt sang trạng thái READY!`);
      } else {
        alert("Lỗi: " + data.message);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // 4. NGHIỆP VỤ BÁC SĨ (DOCTOR CLINIC)
  const handleDoctorChange = (docId: string) => {
    setSelectedDoctorId(docId);
    const doc = doctors.find(d => d.id === docId);
    if (doc) setCurrentDoctor(doc);
  };

  const handleCallNext = async () => {
    if (!currentDoctor) return;
    try {
      const res = await fetch(`${SOCKET_URL}/api/doctor/call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctorId: currentDoctor.id,
          departmentId: currentDoctor.departmentId
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        alert(errData.error || "Không thể gọi bệnh nhân tiếp theo.");
        return;
      }
      
      fetchQueues();
      fetchAnalytics();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRecall = async (queueId: string) => {
    try {
      await fetch(`${SOCKET_URL}/api/doctor/recall`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId })
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleStartExam = async (queueId: string) => {
    try {
      await fetch(`${SOCKET_URL}/api/doctor/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId })
      });
      fetchQueues();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSkip = async (queueId: string) => {
    try {
      await fetch(`${SOCKET_URL}/api/doctor/skip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId })
      });
      fetchQueues();
      fetchAnalytics();
    } catch (err) {
      console.error(err);
    }
  };

  const handleComplete = async (queueId: string, nextStepCode?: string) => {
    try {
      const res = await fetch(`${SOCKET_URL}/api/doctor/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId, nextStepDepartmentCode: nextStepCode })
      });
      const data = await res.json();
      
      if (nextStepCode && data.transferredQueueItem) {
        alert(`Bác sĩ chỉ định chuyển tiếp bệnh nhân sang ${nextStepCode === 'LAB' ? 'Phòng Xét nghiệm CLS' : 'Nhà thuốc Bệnh viện'}. Vé khám mới ${data.transferredQueueItem.ticketNumber} đã được tạo tự động với điểm ưu tiên tối ưu!`);
      }
      
      fetchQueues();
      fetchAnalytics();
    } catch (err) {
      console.error(err);
    }
  };

  // 5. NGHIỆP VỤ ĐIỀU DƯỠNG (NURSE TRIAGE)
  const handleOverridePriority = async (queueId: string, newPriority: string) => {
    try {
      const res = await fetch(`${SOCKET_URL}/api/nurse/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId, newPriorityType: newPriority })
      });
      if (res.ok) {
        fetchQueues();
      } else {
        alert("Lỗi cập nhật độ ưu tiên.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  // 6. BỆNH NHÂN QR SEARCH
  const handlePatientQRSearch = async (ticketNum: string) => {
    const code = ticketNum || patientSearchTicket;
    if (!code) return;
    
    try {
      const res = await fetch(`${SOCKET_URL}/api/patient/status/${code.toUpperCase()}`);
      if (!res.ok) {
        alert("Không tìm thấy số thứ tự này.");
        setPatientStatusData(null);
        return;
      }
      const data = await res.json();
      setPatientStatusData(data);
    } catch (err) {
      console.error(err);
    }
  };

  const viewPatientQRRemotely = (ticketNum: string) => {
    setPatientSearchTicket(ticketNum);
    setActiveTab('patient');
    handlePatientQRSearch(ticketNum);
  };

  // Lọc hàng đợi trong bảng Nurse
  const filteredQueues = queues.filter(q => {
    const matchesSearch = q.patient.name.toLowerCase().includes(nurseSearchQuery.toLowerCase()) ||
                          q.patient.phone.includes(nurseSearchQuery) ||
                          q.ticketNumber.toLowerCase().includes(nurseSearchQuery.toLowerCase());
    return matchesSearch;
  });

  return (
    <div className="app-container">
      
      {/* Real-time SMS / Zalo OA simulated overlay notification */}
      {showNotificationPopup && (
        <div className="glass-panel" style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 9999,
          maxWidth: '380px',
          borderLeft: '4px solid var(--color-blue)',
          padding: '16px',
          boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
          background: 'rgba(9, 15, 30, 0.95)',
          animation: 'slideUp 0.3s ease-out'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Bell size={18} color="var(--color-blue)" style={{ animation: 'float 2s infinite' }} />
            <strong style={{ fontSize: '14px', color: 'white' }}>Zalo OA Bệnh Viện (Giả Lập)</strong>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>{latestPopupMsg}</p>
        </div>
      )}

      {/* 1. SIDEBAR WORKSPACE SWITCHER */}
      <aside className="sidebar">
        <div className="brand-section">
          <div className="brand-icon">
            <Building2 size={22} color="white" />
          </div>
          <div>
            <h1 className="brand-name">DE CareFlow</h1>
            <span className="brand-tagline">Smart Patient Flow</span>
          </div>
        </div>

        <nav className="nav-menu">
          <div className="nav-section-title">Hành trình ngoại trú</div>
          <div 
            className={`nav-item ${activeTab === 'kiosk' ? 'active' : ''}`}
            onClick={() => setActiveTab('kiosk')}
          >
            <Plus size={16} />
            <span>Kiosk Lấy Số Tự Động</span>
          </div>
          
          <div 
            className={`nav-item ${activeTab === 'patient' ? 'active' : ''}`}
            onClick={() => setActiveTab('patient')}
          >
            <QrCode size={16} />
            <span>Cổng Bệnh Nhân (Mobile QR)</span>
          </div>

          <div className="nav-section-title">Quản trị & Màn hình sảnh</div>
          <div 
            className={`nav-item ${activeTab === 'tv' ? 'active' : ''}`}
            onClick={() => setActiveTab('tv')}
          >
            <Tv size={16} />
            <span>Màn Hình TV Chờ</span>
          </div>

          <div 
            className={`nav-item ${activeTab === 'doctor' ? 'active' : ''}`}
            onClick={() => setActiveTab('doctor')}
          >
            <UserSquare2 size={16} />
            <span>Dashboard Bác Sĩ</span>
          </div>

          <div 
            className={`nav-item ${activeTab === 'nurse' ? 'active' : ''}`}
            onClick={() => setActiveTab('nurse')}
          >
            <Users size={16} />
            <span>Bàn Điều Phối Triage</span>
          </div>

          <div 
            className={`nav-item ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => setActiveTab('analytics')}
          >
            <Activity size={16} />
            <span>Analytics & AI Predict</span>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="server-status">
            <div className={`status-dot ${isConnected ? '' : 'offline'}`}></div>
            <span>WebSocket Gateway: <strong>{isConnected ? 'ONLINE' : 'OFFLINE'}</strong></span>
          </div>
          <div style={{ padding: '8px', fontSize: '11px', color: 'var(--text-muted)' }}>
            Phiên bản HIS Mock: v1.0.4 (HL7/FHIR ready)
          </div>
        </div>
      </aside>

      {/* 2. MAIN CONTENT WRAPPER */}
      <main className="content-wrapper">
        
        {/* ======================================= */}
        {/* KIOSK VIEW: PATIENT REGISTRATION PORTAL */}
        {/* ======================================= */}
        {activeTab === 'kiosk' && (
          <div className="animate-slide-up">
            <h2 className="page-title">Kiosk Tự Phục Vụ</h2>
            <p className="page-subtitle">Nhận diện thông tin người khám nhanh chóng, hỗ trợ BHYT/Dịch vụ và phân luồng Triage tự động.</p>
            
            <div className="dashboard-grid" style={{ gridTemplateColumns: '3fr 2fr' }}>
              
              {/* Form lấy số */}
              <div className="glass-panel">
                <h3 style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={18} color="var(--color-blue)" /> Đăng ký khám bệnh ngoại trú
                </h3>
                
                <form onSubmit={(e) => handleKioskRegister(e, false)}>
                  <div className="form-group">
                    <label className="form-label">Họ và tên bệnh nhân <span style={{ color: 'var(--color-rose)' }}>*</span></label>
                    <input 
                      type="text" 
                      className="form-input" 
                      placeholder="Ví dụ: Nguyễn Thị Mai" 
                      value={kioskName}
                      onChange={(e) => setKioskName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">Số điện thoại liên hệ <span style={{ color: 'var(--color-rose)' }}>*</span></label>
                      <input 
                        type="tel" 
                        className="form-input" 
                        placeholder="Số di động để nhận Zalo/SMS" 
                        value={kioskPhone}
                        onChange={(e) => setKioskPhone(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Giới tính</label>
                      <select 
                        className="form-select"
                        value={kioskGender}
                        onChange={(e) => setKioskGender(e.target.value)}
                      >
                        <option value="MALE">Nam</option>
                        <option value="FEMALE">Nữ</option>
                        <option value="OTHER">Khác</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">Ngày sinh</label>
                      <input 
                        type="date" 
                        className="form-input"
                        value={kioskDob}
                        onChange={(e) => setKioskDob(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Diện đối tượng khám</label>
                      <select 
                        className="form-select"
                        value={kioskPriority}
                        onChange={(e) => setKioskPriority(e.target.value)}
                      >
                        <option value="REGULAR">Khám thường / Dịch vụ</option>
                        <option value="ELDERLY">Người cao tuổi (&ge; 70 tuổi)</option>
                        <option value="PREGNANT">Phụ nữ mang thai</option>
                        <option value="CHILD">Trẻ em dưới 6 tuổi</option>
                        <option value="EMERGENCY">Cấp cứu khẩn cấp (Ưu tiên tuyệt đối)</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Chuyên khoa khám chỉ định <span style={{ color: 'var(--color-rose)' }}>*</span></label>
                    <select 
                      className="form-select"
                      value={kioskDeptId}
                      onChange={(e) => setKioskDeptId(e.target.value)}
                    >
                      {departments.map(d => (
                        <option key={d.id} value={d.id}>{d.name} ({d.location})</option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', marginTop: '28px' }}>
                    <button type="submit" className="btn btn-primary" style={{ flexGrow: 1 }} disabled={isPrinting}>
                      {isPrinting ? "Đang xử lý & in phiếu..." : "Đăng ký nhận phiếu (Chờ đóng tiền)"}
                    </button>
                    <button 
                      type="button" 
                      className="btn btn-emerald"
                      onClick={(e) => handleKioskRegister(e, true)}
                      disabled={isPrinting}
                    >
                      Test Nhanh (Bỏ qua đóng tiền)
                    </button>
                  </div>
                </form>
              </div>

              {/* Mô phỏng phiếu in thực tế */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', alignItems: 'center' }}>
                <div style={{ width: '100%' }}>
                  <div className="glass-panel" style={{ textAlign: 'center', padding: '16px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>MÔ PHỎNG IN PHIẾU TICKET NHIỆT</span>
                  </div>
                </div>

                {lastCreatedTicket ? (
                  <div className="ticket-print-box">
                    <div className="ticket-header">
                      <div style={{ fontWeight: 'bold', fontSize: '14px' }}>BỆNH VIỆN ĐA KHOA X</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>HỆ THỐNG GỌI SỐ THÔNG MINH CAREFLOW</div>
                    </div>
                    
                    <div style={{ fontSize: '12px', margin: '8px 0', textTransform: 'uppercase', fontWeight: 600 }}>
                      KHOA: {lastCreatedTicket.department.name}
                    </div>

                    <div className="ticket-number">
                      {lastCreatedTicket.ticketNumber}
                    </div>

                    <div style={{ fontSize: '12px', color: '#1e293b' }}>
                      Bệnh nhân: <strong>{lastCreatedTicket.patient.name}</strong>
                    </div>

                    <div style={{ margin: '8px 0' }}>
                      <span className={`badge badge-${lastCreatedTicket.patient.priorityType.toLowerCase()}`}>
                        {lastCreatedTicket.patient.priorityType === 'REGULAR' ? 'Thường' : 
                         lastCreatedTicket.patient.priorityType === 'ELDERLY' ? 'Người cao tuổi' : 
                         lastCreatedTicket.patient.priorityType === 'PREGNANT' ? 'Thai sản' : 
                         lastCreatedTicket.patient.priorityType === 'CHILD' ? 'Trẻ em' : 'CẤP CỨU'}
                      </span>
                    </div>

                    <div className="ticket-qr-mock">
                      <QrCode size={120} color="#0f172a" />
                      <div style={{ position: 'absolute', background: 'white', padding: '2px', borderRadius: '4px' }}>
                        <span style={{ fontSize: '8px', fontWeight: 'bold', color: '#0284c7' }}>CAREFLOW</span>
                      </div>
                    </div>

                    <div style={{ fontSize: '9px', color: '#64748b', lineHeight: '1.3' }}>
                      Quét mã QR bằng điện thoại để xem trực tuyến số đang khám và thời gian chờ dự kiến.<br/>
                      Giờ in: {new Date(lastCreatedTicket.createdAt).toLocaleTimeString('vi-VN')}
                    </div>

                    {lastCreatedTicket.status === 'PENDING_PAYMENT' ? (
                      <div style={{ 
                        marginTop: '16px', 
                        padding: '12px', 
                        background: '#fffbeb', 
                        borderRadius: '8px',
                        border: '1px solid #fef3c7'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#b45309', fontSize: '11px', fontWeight: 'bold', marginBottom: '8px', justifyContent: 'center' }}>
                          <CreditCard size={14} /> CHỜ THANH TOÁN (HIS MOCK)
                        </div>
                        <button 
                          onClick={() => simulatePayment(lastCreatedTicket.ticketNumber)}
                          className="btn btn-emerald"
                          style={{ padding: '6px 12px', fontSize: '11px', width: '100%' }}
                        >
                          Giả lập Đóng tiền Cashier (HIS Webhook)
                        </button>
                      </div>
                    ) : (
                      <div style={{ 
                        marginTop: '16px', 
                        padding: '8px', 
                        background: '#ecfdf5', 
                        borderRadius: '8px', 
                        color: '#065f46', 
                        fontSize: '11px',
                        fontWeight: 'bold',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}>
                        <CheckCircle2 size={14} color="#059669" /> VÉ ĐÃ KÍCH HOẠT (ĐÃ THANH TOÁN)
                      </div>
                    )}

                    <button 
                      onClick={() => viewPatientQRRemotely(lastCreatedTicket.ticketNumber)}
                      className="btn btn-secondary" 
                      style={{ width: '100%', marginTop: '12px', padding: '6px', fontSize: '11px' }}
                    >
                      Mở giao diện Patient QR di động
                    </button>
                  </div>
                ) : (
                  <div className="glass-panel" style={{ width: '320px', height: '420px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed', color: 'var(--text-muted)' }}>
                    <Plus size={36} style={{ marginBottom: '12px', opacity: 0.3 }} />
                    <p style={{ fontSize: '13px' }}>Nhập thông tin đăng ký bên trái</p>
                    <p style={{ fontSize: '11px' }}>Phiếu khám in nhiệt ảo sẽ xuất hiện tại đây.</p>
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* ======================================= */}
        {/* PATIENT VIEW: MOBILE QR PORTAL */}
        {/* ======================================= */}
        {activeTab === 'patient' && (
          <div className="animate-slide-up">
            <h2 className="page-title">Cổng Tra Cứu Patient (Mobile QR Portal)</h2>
            <p className="page-subtitle">Giả lập màn hình điện thoại của bệnh nhân sau khi quét mã QR trên phiếu khám mà không cần tải ứng dụng.</p>

            <div className="dashboard-grid" style={{ gridTemplateColumns: '1.5fr 2fr', alignItems: 'flex-start' }}>
              
              {/* Vỏ bọc điện thoại */}
              <div className="mobile-view-container">
                <div className="mobile-notch"></div>
                
                <div className="mobile-header">
                  <div className="mobile-logo" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Building2 size={16} color="var(--color-blue)" />
                    <span>CAREFLOW PORTAL</span>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>15:40</span>
                </div>

                <div style={{ padding: '0 8px' }}>
                  {/* Tìm kiếm nhanh */}
                  <div className="form-group" style={{ marginBottom: '16px' }}>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="Nhập mã vé của bạn (Ví dụ: CARD001)"
                        value={patientSearchTicket}
                        onChange={(e) => setPatientSearchTicket(e.target.value)}
                        style={{ paddingRight: '48px', textTransform: 'uppercase' }}
                      />
                      <button 
                        onClick={() => handlePatientQRSearch('')}
                        style={{
                          position: 'absolute',
                          right: '6px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'var(--color-blue)',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '6px 10px',
                          cursor: 'pointer',
                          color: 'white'
                        }}
                      >
                        <Search size={14} />
                      </button>
                    </div>
                  </div>

                  {patientStatusData ? (
                    <div className="animate-slide-up">
                      {/* Vòng trạng thái */}
                      <div className={`waiting-progress-ring ${
                        patientStatusData.status === 'CALLING' ? 'calling' : 
                        patientStatusData.status === 'READY' ? 'active' : ''
                      }`}>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>SỐ THỨ TỰ</span>
                        <div className="waiting-progress-num">{patientStatusData.ticketNumber}</div>
                        <span className={`badge badge-status ${
                          patientStatusData.status === 'PENDING_PAYMENT' ? 'status-pending' :
                          patientStatusData.status === 'READY' ? 'status-ready' :
                          patientStatusData.status === 'CALLING' ? 'status-calling' :
                          patientStatusData.status === 'IN_PROGRESS' ? 'status-examining' :
                          patientStatusData.status === 'SKIPPED' ? 'status-skipped' : 'status-completed'
                        }`}>
                          {patientStatusData.status === 'PENDING_PAYMENT' ? 'Chờ thanh toán' :
                           patientStatusData.status === 'READY' ? 'Đang xếp hàng' :
                           patientStatusData.status === 'CALLING' ? 'ĐANG GỌI KHÁM' :
                           patientStatusData.status === 'IN_PROGRESS' ? 'Đang khám' :
                           patientStatusData.status === 'SKIPPED' ? 'Bị bỏ qua' : 'Khám xong'}
                        </span>
                      </div>

                      {/* Thông tin chi tiết */}
                      <div className="glass-panel" style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '16px', borderRadius: '12px', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>Bệnh nhân:</span>
                          <strong>{patientStatusData.patientName}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>Phòng khám:</span>
                          <strong>{patientStatusData.departmentName}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>Vị trí phòng:</span>
                          <strong style={{ color: 'var(--color-blue)' }}>{patientStatusData.departmentLocation}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>Phân hạng đối tượng:</span>
                          <span className={`badge badge-${patientStatusData.priorityType.toLowerCase()}`} style={{ fontSize: '10px', padding: '2px 8px' }}>
                            {patientStatusData.priorityType}
                          </span>
                        </div>
                      </div>

                      {/* Ước tính AI */}
                      {['READY', 'PENDING_PAYMENT'].includes(patientStatusData.status) ? (
                        <div style={{
                          background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.1), rgba(168, 85, 247, 0.1))',
                          border: '1px solid rgba(56, 189, 248, 0.2)',
                          borderRadius: '12px',
                          padding: '16px',
                          textAlign: 'center'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: 'var(--color-blue)', fontSize: '13px', fontWeight: 'bold', marginBottom: '8px' }}>
                            <Sparkles size={16} /> AI Dự báo thời gian chờ
                          </div>
                          
                          {patientStatusData.status === 'PENDING_PAYMENT' ? (
                            <p style={{ fontSize: '12px', color: 'var(--color-amber)' }}>
                              Vui lòng hoàn tất thanh toán tại quầy thu ngân để kích hoạt dự báo thời gian chờ và xếp hàng khám.
                            </p>
                          ) : (
                            <>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '12px' }}>
                                <div style={{ background: 'rgba(0,0,0,0.2)', padding: '8px', borderRadius: '8px' }}>
                                  <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>Người đợi trước bạn</div>
                                  <div style={{ fontSize: '20px', fontWeight: 'bold', color: 'white' }}>{patientStatusData.queuePosition - 1}</div>
                                </div>
                                <div style={{ background: 'rgba(0,0,0,0.2)', padding: '8px', borderRadius: '8px' }}>
                                  <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>Thời gian chờ dự kiến</div>
                                  <div style={{ fontSize: '20px', fontWeight: 'bold', color: 'var(--color-emerald)' }}>~{patientStatusData.estimatedWaitTimeMins} phút</div>
                                </div>
                              </div>
                              <p style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '12px' }}>
                                * Hệ thống AI liên tục cập nhật theo hiệu suất phòng khám thực tế.
                              </p>
                            </>
                          )}
                        </div>
                      ) : patientStatusData.status === 'CALLING' ? (
                        <div style={{
                          background: 'rgba(244, 63, 94, 0.15)',
                          border: '1px solid var(--color-rose)',
                          borderRadius: '12px',
                          padding: '16px',
                          textAlign: 'center',
                          animation: 'pulseGlow 2s infinite'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: 'var(--color-rose)', fontSize: '14px', fontWeight: 'bold', marginBottom: '8px' }}>
                            <Volume2 size={18} /> ĐANG GỌI VÀO PHÒNG KHÁM!
                          </div>
                          <p style={{ fontSize: '12px', color: 'white' }}>
                            Số thứ tự của bạn đang được xướng âm gọi. Vui lòng vào ngay <strong>{patientStatusData.departmentLocation}</strong> để gặp bác sĩ.
                          </p>
                        </div>
                      ) : (
                        <div style={{ background: 'rgba(255, 255, 255, 0.05)', borderRadius: '12px', padding: '16px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                          Vé khám này đã hoàn tất chẩn đoán hoặc không khả dụng.
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '16px', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '8px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                        <ShieldAlert size={14} color="var(--color-blue)" />
                        <span>Bạn đã đăng ký nhận thông báo Zalo OA tự động. Hệ thống sẽ nhắn tin khi cách lượt 5 người.</span>
                      </div>

                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)' }}>
                      <QrCode size={48} style={{ margin: '0 auto 16px auto', opacity: 0.2 }} />
                      <p style={{ fontSize: '13px' }}>Chưa có vé nào được chọn.</p>
                      <p style={{ fontSize: '11px', marginTop: '8px' }}>
                        Bạn có thể chuyển sang tab Kiosk lấy một vé và click <strong>"Mở giao diện Patient QR di động"</strong> để xem thử nghiệm realtime!
                      </p>
                    </div>
                  )}

                </div>
              </div>

              {/* Giải thích tính năng */}
              <div className="glass-panel" style={{ height: '100%' }}>
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><Sparkles size={18} color="var(--color-blue)" /> Triết lý "Vị nhân sinh" trong Thiết kế</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.6', marginBottom: '16px' }}>
                  Với bệnh nhân, sự mệt mỏi nhất không hẳn là thời gian chờ dài, mà là **cảm giác không biết bao giờ mới tới lượt mình**. Điều này buộc họ phải tập trung lố nhố trước cửa phòng khám gây ùn ứ và áp lực cho bác sĩ.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', gap: '10px', background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ color: 'var(--color-blue)', fontWeight: 'bold' }}>01.</div>
                    <div>
                      <strong>Quét QR không cần Login:</strong> Bệnh nhân cao tuổi hay bận rộn chỉ cần dùng camera thường quét mã QR, trình duyệt mở trang web trực tiếp lập tức hiển thị trạng thái hàng đợi mà không cần cài đặt App hay đăng ký tài khoản phức tạp.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ color: 'var(--color-blue)', fontWeight: 'bold' }}>02.</div>
                    <div>
                      <strong>Dự báo AI:</strong> Dự kiến thời gian chờ dựa trên số ca chờ trước mặt và năng suất trung bình của các bác sĩ đang ngồi khám. Hàng đợi động tự động trừ bù điểm đối tượng ưu tiên để đưa ra dự kiến thực tế nhất.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ color: 'var(--color-blue)', fontWeight: 'bold' }}>03.</div>
                    <div>
                      <strong>Độc lập và Thoải mái:</strong> Khi thấy còn cách 10-15 người và ước tính chờ 30 phút, bệnh nhân hoàn toàn có thể ra căn tin ăn sáng hoặc uống nước ở khuôn viên thoáng mát thay vì phải chen chúc ở sảnh chờ chật hẹp.
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* ======================================= */}
        {/* CENTRAL TV VIEW: CENTRAL waiting SIGNAGE */}
        {/* ======================================= */}
        {activeTab === 'tv' && (
          <div className="animate-slide-up">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <div>
                <h2 className="page-title">Màn Hình TV Trung Tâm (Digital Signage)</h2>
                <p className="page-subtitle">Bảng hiển thị lớn treo tại sảnh bệnh viện/dọc hành lang gọi tên bệnh nhân.</p>
              </div>
              
              <div className="glass-panel" style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <label className="form-label" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Volume2 size={16} /> Phát âm thanh gọi loa (Vietnamese Speech Synthesis):
                </label>
                <input 
                  type="checkbox" 
                  checked={isSpeechEnabled.current} 
                  onChange={(e) => {
                    isSpeechEnabled.current = e.target.checked;
                    // Kích hoạt tiếng nói bằng một tiếng bíp nhỏ
                    if (e.target.checked) speakText("Đã bật loa phát âm thanh Care Flow.");
                  }} 
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
              </div>
            </div>

            <div className="tv-screen">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '3px solid var(--border-glass)', paddingBottom: '20px', marginBottom: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, var(--color-blue), var(--color-purple))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Building2 size={24} color="white" />
                  </div>
                  <div>
                    <h1 style={{ fontSize: '28px', fontWeight: 'bold', fontFamily: 'var(--font-display)', color: 'white' }}>BẢNG THÔNG TIN GỌI SỐ TỰ ĐỘNG</h1>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '1px' }}>Khu Vực Phòng Khám Ngoại Trú</span>
                  </div>
                </div>

                <div className="tv-clock">
                  15:40:00 (SÁNG THỨ HAI)
                </div>
              </div>

              {/* Layout 3 cột hiển thị TV */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '32px' }}>
                
                {/* Cột Đang khám (Đang được gọi) */}
                <div>
                  <h3 className="tv-column-header" style={{ color: 'var(--color-blue)', borderColor: 'var(--color-blue)' }}>
                    🔔 Đang gọi khám
                  </h3>
                  
                  {queues.filter(q => q.status === 'CALLING').length > 0 ? (
                    queues.filter(q => q.status === 'CALLING').map(q => (
                      <div key={q.id} className="tv-ticket-card calling animate-slide-up">
                        <div>
                          <div className="tv-ticket-num">{q.ticketNumber}</div>
                          <div style={{ fontSize: '14px', color: 'white', marginTop: '6px', fontWeight: 600 }}>
                            {q.patient.name}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="tv-room-num">{q.department.location}</div>
                          <div style={{ fontSize: '11px', color: 'var(--color-blue)', marginTop: '4px', fontWeight: 'bold' }}>
                            {q.doctor?.name}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 16px', background: 'rgba(255,255,255,0.01)', borderRadius: '12px', border: '1px dashed var(--border-glass)' }}>
                      Không có bệnh nhân đang gọi.
                    </div>
                  )}
                </div>

                {/* Cột Chuẩn Bị (Danh sách READY đầu bảng) */}
                <div>
                  <h3 className="tv-column-header" style={{ color: 'var(--color-emerald)', borderColor: 'var(--color-emerald)' }}>
                    ⏳ Chuẩn bị khám
                  </h3>

                  {queues.filter(q => q.status === 'READY').slice(0, 5).length > 0 ? (
                    queues.filter(q => q.status === 'READY').slice(0, 5).map(q => (
                      <div key={q.id} className="tv-ticket-card">
                        <div>
                          <div className="tv-ticket-num" style={{ fontSize: '20px', color: 'var(--color-emerald)' }}>{q.ticketNumber}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                            Khoa: {q.department.name}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span className={`badge badge-${q.patient.priorityType.toLowerCase()}`} style={{ fontSize: '9px', padding: '2px 8px' }}>
                            {q.patient.priorityType}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 16px', background: 'rgba(255,255,255,0.01)', borderRadius: '12px', border: '1px dashed var(--border-glass)' }}>
                      Không có bệnh nhân đang chuẩn bị.
                    </div>
                  )}
                </div>

                {/* Cột Lịch Sử Gọi khám (Đang khám & Hoàn thành gần đây) */}
                <div>
                  <h3 className="tv-column-header" style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-glass)' }}>
                    🔄 Vừa gọi / Đang khám
                  </h3>

                  {queues.filter(q => ['IN_PROGRESS', 'COMPLETED'].includes(q.status)).slice(0, 5).length > 0 ? (
                    queues.filter(q => ['IN_PROGRESS', 'COMPLETED'].includes(q.status)).slice(0, 5).map(q => (
                      <div key={q.id} className="tv-ticket-card" style={{ opacity: 0.7 }}>
                        <div>
                          <div className="tv-ticket-num" style={{ fontSize: '18px', color: 'var(--text-secondary)' }}>{q.ticketNumber}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                            {q.patient.name}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '12px', color: 'white', fontWeight: 600 }}>{q.department.location}</div>
                          <span style={{ fontSize: '10px', color: q.status === 'COMPLETED' ? 'var(--color-emerald)' : 'var(--color-purple)' }}>
                            {q.status === 'COMPLETED' ? 'Đã khám xong' : 'Đang khám...'}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 16px', background: 'rgba(255,255,255,0.01)', borderRadius: '12px', border: '1px dashed var(--border-glass)' }}>
                      Chưa có bệnh nhân nào khám.
                    </div>
                  )}
                </div>

              </div>

              {/* Dòng chạy chữ ngang (Ticker) chân TV */}
              <div style={{ marginTop: '40px', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.2)', padding: '12px 24px', borderRadius: '12px', display: 'flex', gap: '20px', alignItems: 'center', overflow: 'hidden' }}>
                <span className="badge badge-emergency" style={{ animation: 'none', flexShrink: 0, zIndex: 1 }}>Thông báo</span>
                <div style={{ flexGrow: 1, overflow: 'hidden', position: 'relative' }}>
                  <div className="ticker-text" style={{ color: '#bae6fd', fontSize: '14px', fontWeight: 500 }}>
                    Chào mừng Quý khách đến với phòng khám! Vui lòng giữ trật tự chung. Bệnh nhân có đối tượng ưu tiên (người già, trẻ em dưới 6 tuổi, phụ nữ có thai) được ưu tiên xếp số tự động theo quy trình thông minh CareFlow. Quét mã QR trên phiếu khám để theo dõi số chờ cá nhân từ xa qua điện thoại.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================= */}
        {/* DOCTOR VIEW: CLINIC CONSOLE */}
        {/* ======================================= */}
        {activeTab === 'doctor' && (
          <div className="animate-slide-up">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <div>
                <h2 className="page-title">Dashboard Bác Sĩ (Clinic Console)</h2>
                <p className="page-subtitle">Giao diện làm việc thực tế của bác sĩ trong phòng khám chuyên khoa.</p>
              </div>
              
              {/* Chọn Bác sĩ giả lập role */}
              <div className="glass-panel" style={{ padding: '12px 20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <label className="form-label" style={{ margin: 0 }}>Đang đóng vai Bác sĩ:</label>
                <select 
                  className="form-select"
                  value={selectedDoctorId}
                  onChange={(e) => handleDoctorChange(e.target.value)}
                  style={{ width: '220px', background: 'rgba(0,0,0,0.3)' }}
                >
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.specialty})</option>
                  ))}
                </select>
              </div>
            </div>

            {currentDoctor && (
              <div className="dashboard-grid" style={{ gridTemplateColumns: '2.2fr 1.8fr' }}>
                
                {/* Bệnh nhân hiện tại đang gọi/đang khám */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                  <div className="glass-panel" style={{ borderLeft: '4px solid var(--color-blue)' }}>
                    <h3 style={{ marginBottom: '20px', color: 'var(--color-blue)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Activity size={18} /> Ca khám hiện tại (Phòng {currentDoctor.department?.location || 'Mặc định'})
                    </h3>

                    {queues.find(q => q.doctorId === currentDoctor.id && ['CALLING', 'IN_PROGRESS'].includes(q.status)) ? (
                      (() => {
                        const activeItem = queues.find(q => q.doctorId === currentDoctor.id && ['CALLING', 'IN_PROGRESS'].includes(q.status))!;
                        return (
                          <div className="animate-slide-up">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
                              <div>
                                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>MÃ SỐ VÉ KHÁM</span>
                                <h1 style={{ fontSize: '42px', fontWeight: 'bold', fontFamily: 'var(--font-display)', color: 'white' }}>{activeItem.ticketNumber}</h1>
                              </div>
                              <span className={`badge badge-${activeItem.patient.priorityType.toLowerCase()}`} style={{ fontSize: '12px', padding: '6px 12px' }}>
                                {activeItem.patient.priorityType}
                              </span>
                            </div>

                            {/* Thông tin chi tiết */}
                            <div className="glass-panel" style={{ background: 'rgba(255,255,255,0.02)', border: 'none', padding: '16px', borderRadius: '12px', marginBottom: '24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                              <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Họ tên Bệnh nhân</div>
                                <div style={{ fontSize: '15px', fontWeight: 'bold', color: 'white', marginTop: '4px' }}>{activeItem.patient.name}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Số điện thoại</div>
                                <div style={{ fontSize: '15px', fontWeight: 'bold', color: 'white', marginTop: '4px' }}>{activeItem.patient.phone}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Ngày sinh / Tuổi</div>
                                <div style={{ fontSize: '15px', fontWeight: 'bold', color: 'white', marginTop: '4px' }}>
                                  {activeItem.patient.dob} ({new Date().getFullYear() - new Date(activeItem.patient.dob).getFullYear()} tuổi)
                                </div>
                              </div>
                              <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Trạng thái khám</div>
                                <span className={`badge ${activeItem.status === 'CALLING' ? 'status-calling' : 'status-examining'}`} style={{ marginTop: '4px' }}>
                                  {activeItem.status === 'CALLING' ? 'Đang gọi vào phòng' : 'Đang trong phòng khám'}
                                </span>
                              </div>
                            </div>

                            {/* Các nút hành động nghiệp vụ */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <button 
                                  onClick={() => handleRecall(activeItem.id)}
                                  className="btn btn-secondary"
                                >
                                  <Volume2 size={16} /> Loa gọi lại (Recall)
                                </button>
                                
                                {activeItem.status === 'CALLING' && (
                                  <button 
                                    onClick={() => handleStartExam(activeItem.id)}
                                    className="btn btn-primary"
                                  >
                                    <UserCheck size={16} /> Bắt đầu khám bệnh
                                  </button>
                                )}
                              </div>

                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <button 
                                  onClick={() => handleSkip(activeItem.id)}
                                  className="btn btn-secondary"
                                  style={{ color: 'var(--color-rose)' }}
                                >
                                  <UserX size={16} /> Bỏ qua số (No-show)
                                </button>
                                
                                <button 
                                  onClick={() => handleComplete(activeItem.id)}
                                  className="btn btn-emerald"
                                >
                                  <CheckCircle2 size={16} /> Hoàn thành khám (Đơn thuốc)
                                </button>
                              </div>

                              {/* Gộp luồng chỉ định CLS & Nhà Thuốc (Patient Journey) */}
                              <div style={{ 
                                borderTop: '1px solid var(--border-glass)', 
                                paddingTop: '16px', 
                                marginTop: '12px' 
                              }}>
                                <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
                                  Chỉ định chuyên khoa chuyển tuyến tự động:
                                </span>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                  <button 
                                    onClick={() => handleComplete(activeItem.id, 'LAB')}
                                    className="btn btn-purple"
                                    style={{ padding: '8px 16px', fontSize: '12px' }}
                                  >
                                    Chuyển Xét nghiệm (LAB) <ArrowRight size={14} />
                                  </button>
                                  <button 
                                    onClick={() => handleComplete(activeItem.id, 'PHAR')}
                                    className="btn btn-purple"
                                    style={{ padding: '8px 16px', fontSize: '12px' }}
                                  >
                                    Chuyển Nhà Thuốc (PHAR) <ArrowRight size={14} />
                                  </button>
                                </div>
                              </div>

                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                        <UserSquare2 size={40} style={{ margin: '0 auto 12px auto', opacity: 0.2 }} />
                        <p style={{ fontSize: '14px', fontWeight: 600 }}>Không có bệnh nhân đang khám dở dang.</p>
                        <p style={{ fontSize: '12px', marginTop: '6px' }}>Click nút "Gọi Bệnh Nhân Tiếp Theo" ở dưới hoặc kiểm tra danh sách chờ phía bên phải.</p>
                        
                        <button 
                          onClick={handleCallNext}
                          className="btn btn-primary"
                          style={{ marginTop: '20px', width: '100%' }}
                        >
                          Gọi bệnh nhân tiếp theo (Engine đề xuất)
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Danh sách hàng đợi chờ khám của khoa này */}
                <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', height: '100%', maxHeight: '580px' }}>
                  <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Layers size={18} color="var(--color-emerald)" /> Bệnh nhân chờ khám khoa ({currentDoctor.department?.name})
                  </h3>

                  <div style={{ overflowY: 'auto', flexGrow: 1, paddingRight: '4px' }}>
                    {queues.filter(q => q.departmentId === currentDoctor.departmentId && q.status === 'READY').length > 0 ? (
                      queues.filter(q => q.departmentId === currentDoctor.departmentId && q.status === 'READY').map((q, idx) => (
                        <div 
                          key={q.id} 
                          className="glass-panel animate-slide-up"
                          style={{
                            background: 'rgba(255,255,255,0.01)',
                            border: '1px solid var(--border-glass)',
                            padding: '12px 16px',
                            borderRadius: '10px',
                            marginBottom: '10px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>#{idx + 1}</span>
                              <strong style={{ fontSize: '16px', color: 'white', fontFamily: 'var(--font-display)' }}>{q.ticketNumber}</strong>
                              <span className={`badge badge-${q.patient.priorityType.toLowerCase()}`} style={{ fontSize: '9px', padding: '1px 6px' }}>
                                {q.patient.priorityType === 'REGULAR' ? 'Thường' : q.patient.priorityType}
                              </span>
                            </div>
                            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>{q.patient.name}</div>
                          </div>
                          
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '11px', color: 'var(--color-blue)', fontWeight: 600 }}>
                              Điểm: {q.priorityScore}
                            </div>
                            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                              Chờ: {Math.round((new Date().getTime() - new Date(q.createdAt).getTime()) / 60000)} phút
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)', border: '1px dashed var(--border-glass)', borderRadius: '12px' }}>
                        Hàng đợi trống. Không có bệnh nhân ở trạng thái READY chờ khám.
                      </div>
                    )}
                  </div>
                </div>

              </div>
            )}
          </div>
        )}

        {/* ======================================= */}
        {/* NURSE VIEW: TRIAGE COORDINATION CONSOLE */}
        {/* ======================================= */}
        {activeTab === 'nurse' && (
          <div className="animate-slide-up">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <div>
                <h2 className="page-title">Bàn Điều Phối Triage (Nurse Console)</h2>
                <p className="page-subtitle">Công cụ dành cho điều dưỡng trưởng can thiệp, phân loại lại độ ưu tiên và kiểm tra trạng thái tất cả hàng đợi.</p>
              </div>
              
              {/* Ô tìm kiếm nhanh */}
              <div style={{ position: 'relative', width: '300px' }}>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="Tìm tên, SĐT, Số vé..."
                  value={nurseSearchQuery}
                  onChange={(e) => setNurseSearchQuery(e.target.value)}
                  style={{ paddingLeft: '40px' }}
                />
                <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
              </div>
            </div>

            <div className="glass-panel">
              <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={18} color="var(--color-blue)" /> Danh sách hàng đợi toàn bệnh viện ({filteredQueues.length} vé khám)
              </h3>

              <div className="custom-table-container">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>Số Thứ Tự</th>
                      <th>Bệnh Nhân</th>
                      <th>Thông tin liên hệ</th>
                      <th>Khoa Đăng ký</th>
                      <th>Bác Sĩ</th>
                      <th>Phân hạng Triage</th>
                      <th>Trạng Thái</th>
                      <th>Hành Động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredQueues.length > 0 ? (
                      filteredQueues.map(q => (
                        <tr key={q.id}>
                          <td>
                            <strong style={{ fontSize: '15px', color: 'white', fontFamily: 'var(--font-display)' }}>{q.ticketNumber}</strong>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{q.patient.name}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Ngày sinh: {q.patient.dob}</div>
                          </td>
                          <td>
                            <div>{q.patient.phone}</div>
                          </td>
                          <td>
                            <div>{q.department.name}</div>
                            <span style={{ fontSize: '11px', color: 'var(--color-blue)' }}>{q.department.location}</span>
                          </td>
                          <td>
                            <div style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                              {q.doctor?.name || 'Chưa chỉ định'}
                            </div>
                          </td>
                          <td>
                            <select 
                              className="form-select"
                              value={q.patient.priorityType}
                              onChange={(e) => handleOverridePriority(q.id, e.target.value)}
                              style={{ padding: '4px 8px', fontSize: '12px', width: '130px', background: 'rgba(0,0,0,0.2)' }}
                            >
                              <option value="REGULAR">Regular (Khám Thường)</option>
                              <option value="ELDERLY">Elderly (Người Già)</option>
                              <option value="PREGNANT">Pregnant (Thai Sản)</option>
                              <option value="CHILD">Child (Trẻ Em)</option>
                              <option value="EMERGENCY">Emergency (Cấp Cứu)</option>
                            </select>
                          </td>
                          <td>
                            <span className={`badge ${
                              q.status === 'PENDING_PAYMENT' ? 'status-pending' :
                              q.status === 'READY' ? 'status-ready' :
                              q.status === 'CALLING' ? 'status-calling' :
                              q.status === 'IN_PROGRESS' ? 'status-examining' :
                              q.status === 'SKIPPED' ? 'status-skipped' : 'status-completed'
                            }`}>
                              {q.status}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              {q.status === 'PENDING_PAYMENT' && (
                                <button 
                                  onClick={() => simulatePayment(q.ticketNumber)}
                                  className="btn btn-emerald" 
                                  style={{ padding: '6px 12px', fontSize: '11px' }}
                                >
                                  Thanh toán
                                </button>
                              )}
                              <button 
                                onClick={() => viewPatientQRRemotely(q.ticketNumber)}
                                className="btn btn-secondary" 
                                style={{ padding: '6px 12px', fontSize: '11px' }}
                              >
                                Xem di động
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px' }}>
                          Không tìm thấy hàng đợi tương ứng với từ khóa tìm kiếm.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================= */}
        {/* ANALYTICS: REPORT & SMS/ZALO OA LOGS */}
        {/* ======================================= */}
        {activeTab === 'analytics' && (
          <div className="animate-slide-up">
            <h2 className="page-title">Hệ Thống Báo Cáo & Dự Đoán Thời Gian Thực</h2>
            <p className="page-subtitle">Thống kê hiệu quả hoạt động phòng khám ngoại trú và giám sát thông báo SMS/Zalo gửi cho bệnh nhân.</p>

            {/* KPI Cards Grid */}
            <div className="dashboard-grid" style={{ marginBottom: '32px' }}>
              
              <div className="glass-panel" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(56, 189, 248, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Users size={24} color="var(--color-blue)" />
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Tổng lượt đăng ký trong ngày</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{analyticsData.totalTickets}</div>
                </div>
              </div>

              <div className="glass-panel" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <UserCheck size={24} color="var(--color-emerald)" />
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Đã hoàn thành khám</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{analyticsData.completedCount}</div>
                </div>
              </div>

              <div className="glass-panel" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(168, 85, 247, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={24} color="var(--color-purple)" />
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Thời gian chờ trung bình</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold', color: 'var(--color-purple)' }}>{analyticsData.avgWaitTimeMins} phút</div>
                </div>
              </div>

              <div className="glass-panel" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(244, 63, 94, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <UserX size={24} color="var(--color-rose)" />
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Tỷ lệ bỏ khám (No-show)</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold', color: 'var(--color-rose)' }}>{analyticsData.noShowRate}%</div>
                </div>
              </div>

            </div>

            <div className="dashboard-grid" style={{ gridTemplateColumns: '2fr 1.5fr' }}>
              
              {/* Lịch sử SMS/Zalo OA Notification Logs */}
              <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', maxHeight: '500px' }}>
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bell size={18} color="var(--color-blue)" /> Nhật ký gửi tin nhắn Zalo OA / SMS
                </h3>

                <div style={{ overflowY: 'auto', flexGrow: 1, paddingRight: '4px' }}>
                  {notifications.length > 0 ? (
                    notifications.map(log => (
                      <div 
                        key={log.id} 
                        style={{
                          background: 'rgba(255,255,255,0.01)',
                          border: '1px solid var(--border-glass)',
                          padding: '12px 16px',
                          borderRadius: '10px',
                          marginBottom: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 'bold', color: 'white' }}>
                            {log.patientName} ({log.phone})
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {new Date(log.sentAt).toLocaleTimeString('vi-VN')}
                          </span>
                        </div>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                          {log.message}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)', border: '1px dashed var(--border-glass)', borderRadius: '12px' }}>
                      Chưa có thông báo tự động nào được kích hoạt.
                    </div>
                  )}
                </div>
              </div>

              {/* Biểu đồ phân lượng lưu lượng khoa */}
              <div className="glass-panel">
                <h3 style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <TrendingUp size={18} color="var(--color-emerald)" /> Lưu lượng theo chuyên khoa
                </h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {analyticsData.departmentFlow && analyticsData.departmentFlow.length > 0 ? (
                    analyticsData.departmentFlow.map((flow: any) => {
                      const maxCount = Math.max(...analyticsData.departmentFlow.map((f: any) => f.count), 1);
                      const percent = (flow.count / maxCount) * 100;
                      return (
                        <div key={flow.code}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                            <span><strong>{flow.name}</strong> ({flow.code})</span>
                            <span style={{ color: 'var(--color-blue)', fontWeight: 'bold' }}>{flow.count} lượt</span>
                          </div>
                          <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.05)', borderRadius: '99px', overflow: 'hidden' }}>
                            <div style={{ width: `${percent}%`, height: '100%', background: 'linear-gradient(to right, var(--color-blue), var(--color-purple))', borderRadius: '99px' }}></div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 16px' }}>
                      Chưa có dữ liệu thống kê khoa hôm nay.
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>
        )}

      </main>
    </div>
  );
}
