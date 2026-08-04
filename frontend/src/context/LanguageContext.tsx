'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export type Language = 'vi' | 'en';

export const translations = {
  vi: {
    hello: "Xin chào,",
    today: "Hôm nay",
    notCheckedIn: "Chưa điểm danh",
    checkedIn: "Đã điểm danh",
    quickActions: "Thao tác nhanh",
    checkin: "Điểm danh",
    checkinDesc: "Xác thực khuôn mặt và vị trí",
    history: "Lịch sử",
    historyDesc: "Xem lịch sử điểm danh",
    myLocation: "Vị trí của tôi",
    myLocationDesc: "Xem vị trí hiện tại trên bản đồ",
    notifications: "Thông báo",
    notificationsDesc: "Xem thông báo từ hệ thống",
    todaySchedule: "Lịch học hôm nay",
    sessionsCount: "buổi học",
    logoutConfirm: "Bạn có chắc chắn muốn đăng xuất?",
    logout: "Đăng xuất",
    cancel: "Hủy",
    day_0: "Chủ Nhật",
    day_1: "Thứ Hai",
    day_2: "Thứ Ba",
    day_3: "Thứ Tư",
    day_4: "Thứ Năm",
    day_5: "Thứ Sáu",
    day_6: "Thứ Bảy",
    status_present: "Có mặt",
    status_late: "Đi trễ",
    status_absent: "Vắng mặt",
    status_excused: "Có phép",
    status_pending: "Chưa điểm danh",
    homeTab: "Trang chủ",
    historyTab: "Lịch sử",

    // Login page
    loginTitle: "ĐIỂM DANH",
    loginSubtitle: "Xác thực bằng khuôn mặt & vị trí",
    username: "Tên đăng nhập",
    usernamePlaceholder: "Nhập tên đăng nhập",
    password: "Mật khẩu",
    passwordPlaceholder: "Nhập mật khẩu",
    rememberMe: "Ghi nhớ đăng nhập",
    forgotPassword: "Quên mật khẩu?",
    loginButton: "Đăng nhập",
    orLoginWith: "hoặc đăng nhập với",
    googleLogin: "Đăng nhập với Google",
    noAccount: "Chưa có tài khoản?",
    signUp: "Đăng ký",
    loginFieldsRequired: "Vui lòng điền đầy đủ thông tin đăng nhập.",
    loginSuccessAdmin: "Đăng nhập Admin thành công!",
    loginSuccessStudent: "Đăng nhập Sinh viên thành công!",
    loginError: "Tên đăng nhập hoặc mật khẩu không chính xác.",

    // Admin layout & components
    adminHeaderSearch: "Tìm kiếm lớp học, sinh viên...",
    adminHeaderProfileRole: "Quản trị viên",
    adminHeaderSwitchLight: "Chuyển sang Light Mode",
    adminHeaderSwitchDark: "Chuyển sang Dark Mode",
    adminSidebarTitle: "Menu chính",
    adminSidebarDashboard: "Dashboard",
    adminSidebarClasses: "Lớp học",
    adminSidebarUsers: "Người dùng",
    adminSidebarSubjects: "Môn học & Học kỳ",
    adminSidebarRooms: "Phòng học & GPS",
    adminSidebarSettings: "Cài đặt",

    // Admin Dashboard
    adminDashboardTitle: "Dashboard",
    adminDashboardSubtitle: "Tổng quan tình hình điểm danh hôm nay",
    adminDashboardExport: "Xuất Báo Cáo",
    adminDashboardWeekTrend: "so với tuần trước",
    adminDashboardClassMonitor: "Giám sát Lớp học",
    adminDashboardClassMonitorDesc: "Theo dõi trực tiếp các lớp đang diễn ra",
    adminDashboardViewAll: "Xem tất cả",
    classId: "Mã Môn",
    className: "Môn Học",
    classRoom: "Phòng",
    classLecturer: "Giảng Viên",
    classSchedule: "Lịch Học",
    classSize: "Sĩ Số",
    classStatus: "Trạng Thái",
    classOngoing: "Đang diễn ra",
    classUpcoming: "Sắp tới",

    // Admin Classes & Detail
    adminClassesTitle: "Quản lý Lớp học",
    adminClassesSubtitle: "Xem và quản lý tất cả các lớp học trong học kỳ",
    searchClassPlaceholder: "Tìm kiếm mã môn...",
    filter: "Lọc",
    classDetailTitle: "Chi tiết lớp:",
    searchStudentPlaceholder: "Tìm MSSV, tên...",
    saveChanges: "Lưu thay đổi",
    studentCode: "MSSV",
    studentName: "Tên sinh viên",
    studentEmail: "Email",
    studentDevice: "Thiết bị",
    attendanceTime: "Giờ điểm danh",
    attendanceStatus: "Điểm danh",

    // Admin Users
    adminUsersTitle: "Quản lý Người dùng",
    adminUsersSubtitle: "Xem, chỉnh sửa thông tin và quản lý tài khoản",
    searchUserPlaceholder: "Tìm MSSV, tên, email...",
    all: "Tất cả",
    student: "Sinh viên",
    lecturer: "Giảng viên",
    addUser: "Thêm người dùng",
    role: "Vai trò",
    status: "Trạng thái",
    actions: "Thao tác",
    active: "Hoạt động",
    inactive: "Khóa",
    edit: "Chỉnh sửa",
    userDetail: "Chi tiết người dùng",
    fullName: "Họ và tên",
    save: "Lưu",
    add: "Thêm",
    faceDataStatus: "Dữ liệu khuôn mặt",
    registered: "Đã đăng ký",
    notRegistered: "Chưa đăng ký",

    // Admin Subjects & Rooms
    adminSubjectsTitle: "Quản lý Môn học & Học kỳ",
    adminSubjectsSubtitle: "Cấu hình chương trình học và phân bổ thời gian",
    subjectList: "Danh sách môn học",
    semesterList: "Danh sách học kỳ",
    adminRoomsTitle: "Quản lý Phòng học & Vị trí GPS",
    adminRoomsSubtitle: "Cấu hình tọa độ GPS cho các phòng học",
    searchRoomPlaceholder: "Tìm phòng học, tòa nhà...",
    addRoom: "Thêm phòng",
    building: "Tòa Nhà",
    gpsCoordinates: "Tọa Độ GPS",
    radius: "Bán Kính (m)",
    subjectName: "Tên Môn",
    credits: "Tín Chỉ",
    classesCount: "Số Lớp",
    startDate: "Ngày Bắt Đầu",
    endDate: "Ngày Kết Thúc",
    activeStatus: "Đang hoạt động",
    finishedStatus: "Đã kết thúc",
    search: "Tìm",
    subjectSingular: "môn học",
    semesterSingular: "học kỳ",
    subjects: "Môn học",
    semesters: "Học kỳ",

    // Student pages
    historyTitle: "Lịch sử điểm danh",
    historySubtitle: "Theo dõi tình hình điểm danh của bạn",
    noData: "Không có dữ liệu",
    noAttendanceRecord: "Chưa có bản ghi điểm danh nào",
    faceRegisterTitle: "Đăng ký khuôn mặt",
    faceRegisterDesc: "Để sử dụng tính năng điểm danh, bạn cần đăng ký khuôn mặt của mình.",
    checkinSuccess: "Điểm danh thành công!",
    checkinSuccessDesc: "Thông tin đã được ghi nhận",
    checkinTime: "Thời gian điểm danh",
    checkinDate: "Ngày",
    checkinStatus: "Trạng thái",
    backToHistory: "Xem lịch sử điểm danh",
    ongoing: "Đang diễn ra",
    next: "Kế tiếp",
    inTime: "trong",
    noMoreClasses: "Đã hết tiết học hôm nay",
    minutesShort: "p",
    faceRegisterSuccess: "Đăng ký khuôn mặt thành công!",
    faceRegisterSuccessDesc: "Khuôn mặt của bạn đã được đăng ký. Bạn có thể sử dụng tính năng điểm danh bằng khuôn mặt ngay bây giờ.",
    completed: "Hoàn thành!",
    backToHome: "Về trang chủ",
    registerAgain: "Đăng ký lại",
    virtualCameraBlocked: "Camera ảo bị chặn",
    detected: "Phát hiện:",
    virtualCameraBlockedDesc: "Tắt phần mềm camera ảo và sử dụng camera thật.",
    retry: "Thử lại",
    faceGuideCircle: "Hãy đưa khuôn mặt vào giữa khung tròn",
    startingCamera: "Đang khởi động camera...",
    uploadingImage: "Đang tải ảnh lên...",
    lookStraightCamera: "Hãy nhìn thẳng vào camera",
    processing: "Đang xử lý...",
    preparingCamera: "Đang chuẩn bị camera...",
    faceGuideFrame: "Hãy đưa khuôn mặt vào giữa khung",
    capture: "Chụp ảnh",
    faceSystem: "Hệ thống kiểm tra khuôn mặt",
    ready: "Sẵn sàng",
    error: "Lỗi",
    loading: "Đang tải...",
    faceVerifyFailed: "Xác thực khuôn mặt thất bại",
    faceVerifyFailedDesc: "Khuôn mặt không khớp với cơ sở dữ liệu hoặc phát hiện ảnh giả mạo.",
    savingFace: "Đang lưu ảnh góc mặt...",
    faceVerifySuccess: "Đã xác thực khuôn mặt thành công",
    tips: "Lưu ý",
    tip1: "Giữ yên khuôn mặt trong khung hình",
    tip2: "Căn chỉnh đúng góc mặt: nhìn thẳng",
    tip3: "Không đeo khẩu trang, kính râm",
    tip4: "Nếu rời khung hình, đếm ngược sẽ dừng",
    locationVerifyTitle: "Xác thực vị trí",
    locationVerifySubtitle: "Cho phép truy cập vị trí để điểm danh",
    distanceToRoom: "Khoảng cách tới phòng học",
    meters: "mét",
    locationAccuracy: "Độ chính xác vị trí",
    locating: "Đang xác định vị trí...",
    locationVerified: "Đã xác thực vị trí",
    checkLocationNow: "Kiểm tra Vị trí ngay",
    
    // Checkin errors / toasts
    browserNoGPS: "Trình duyệt của bạn không hỗ trợ lấy vị trí GPS.",
    locationVerifySuccessToast: "Xác thực vị trí thành công!",
    locationInvalidToast: "Vị trí không hợp lệ. Vui lòng di chuyển lại gần phòng học.",
    locationServerErrToast: "Lỗi kết nối server khi xác thực vị trí. Vui lòng thử lại.",
    locationPermDenied: "Bạn đã từ chối cấp quyền truy cập Vị trí. Vui lòng cho phép trên trình duyệt để điểm danh.",
    locationUnavailable: "Không thể lấy được thông tin Vị trí (Không có tín hiệu GPS).",
    locationTimeout: "Quá thời gian yêu cầu lấy Vị trí. Vui lòng thử lại.",
    locationUnknownErr: "Đã xảy ra lỗi không xác định khi lấy Vị trí.",
    faceModelErr: "Không thể tải model nhận diện khuôn mặt",
    
    // Checkin Steps
    stepFace: "Xác thực khuôn mặt",
    stepLocation: "Xác thực Mạng & Vị trí",
    
    // Network Info
    networkCheck: "Xác thực mạng nội bộ",
    ipAddress: "Địa chỉ IP",
    networkValid: "Mạng trường hợp lệ",
    networkInvalid: "Mạng không hợp lệ",

    // Lecturer layout & sidebar
    lecturerSidebarTitle: "Giảng viên",
    lecturerSidebarMenuTitle: "Menu chính",
    lecturerSidebarDashboard: "Dashboard",
    lecturerSidebarClasses: "Lớp học",
    lecturerSidebarStudents: "Sinh viên",
    lecturerSidebarDisputes: "Khiếu nại",
    lecturerSidebarSettings: "Cài đặt",
    lecturerHeaderSearch: "Tìm kiếm lớp học, sinh viên...",
    lecturerHeaderProfileName: "Giảng viên",
    lecturerHeaderProfileRole: "Giảng viên",

    // Lecturer Dashboard
    lecturerDashboardTitle: "Dashboard",
    lecturerDashboardSubtitle: "Tổng quan lớp giảng dạy hôm nay",
    lecturerDashboardExport: "Xuất Báo Cáo",
    lecturerDashboardTodaySchedule: "Lịch dạy hôm nay",
    lecturerDashboardTodayScheduleDesc: "Theo dõi trực tiếp các lớp đang diễn ra",

    // Lecturer Classes
    lecturerClassesTitle: "Lớp học phụ trách",
    lecturerClassesSubtitle: "Danh sách tất cả các lớp học phần được phân công",

    // Login
    loginSuccessLecturer: "Đăng nhập Giảng viên thành công!",
  },
  en: {
    hello: "Hello,",
    today: "Today",
    notCheckedIn: "Not checked in",
    checkedIn: "Checked in",
    quickActions: "Quick Actions",
    checkin: "Check-in",
    checkinDesc: "Verify face and location",
    history: "History",
    historyDesc: "View attendance history",
    myLocation: "My Location",
    myLocationDesc: "View current location on map",
    notifications: "Notifications",
    notificationsDesc: "View system notifications",
    todaySchedule: "Today's Schedule",
    sessionsCount: "sessions",
    logoutConfirm: "Are you sure you want to log out?",
    logout: "Log out",
    cancel: "Cancel",
    day_0: "Sunday",
    day_1: "Monday",
    day_2: "Tuesday",
    day_3: "Wednesday",
    day_4: "Thursday",
    day_5: "Friday",
    day_6: "Saturday",
    status_present: "Present",
    status_late: "Late",
    status_absent: "Absent",
    status_excused: "Excused",
    status_pending: "Pending",
    homeTab: "Home",
    historyTab: "History",

    // Login page
    loginTitle: "ATTENDANCE",
    loginSubtitle: "Verify by face & location",
    username: "Username",
    usernamePlaceholder: "Enter username",
    password: "Password",
    passwordPlaceholder: "Enter password",
    rememberMe: "Remember me",
    forgotPassword: "Forgot password?",
    loginButton: "Log in",
    orLoginWith: "or log in with",
    googleLogin: "Log in with Google",
    noAccount: "Don't have an account?",
    signUp: "Sign up",
    loginFieldsRequired: "Please fill in all login details.",
    loginSuccessAdmin: "Admin login successful!",
    loginSuccessStudent: "Student login successful!",
    loginError: "Incorrect username or password.",

    // Admin layout & components
    adminHeaderSearch: "Search classes, students...",
    adminHeaderProfileRole: "System Administrator",
    adminHeaderSwitchLight: "Switch to Light Mode",
    adminHeaderSwitchDark: "Switch to Dark Mode",
    adminSidebarTitle: "Main Menu",
    adminSidebarDashboard: "Dashboard",
    adminSidebarClasses: "Classes",
    adminSidebarUsers: "Users",
    adminSidebarSubjects: "Subjects & Semesters",
    adminSidebarRooms: "Rooms & GPS",
    adminSidebarSettings: "Settings",

    // Admin Dashboard
    adminDashboardTitle: "Dashboard",
    adminDashboardSubtitle: "Overview of today's attendance",
    adminDashboardExport: "Export Report",
    adminDashboardWeekTrend: "compared to last week",
    adminDashboardClassMonitor: "Class Monitor",
    adminDashboardClassMonitorDesc: "Live tracking of ongoing classes",
    adminDashboardViewAll: "View all",
    classId: "Class ID",
    className: "Subject Name",
    classRoom: "Room",
    classLecturer: "Lecturer",
    classSchedule: "Schedule",
    classSize: "Class Size",
    classStatus: "Status",
    classOngoing: "Ongoing",
    classUpcoming: "Upcoming",

    // Admin Classes & Detail
    adminClassesTitle: "Manage Classes",
    adminClassesSubtitle: "View and manage all classes in the semester",
    searchClassPlaceholder: "Search class code...",
    filter: "Filter",
    classDetailTitle: "Class details:",
    searchStudentPlaceholder: "Search student ID, name...",
    saveChanges: "Save changes",
    studentCode: "Student ID",
    studentName: "Student Name",
    studentEmail: "Email",
    studentDevice: "Device",
    attendanceTime: "Time",
    attendanceStatus: "Attendance",

    // Admin Users
    adminUsersTitle: "Manage Users",
    adminUsersSubtitle: "View, edit info and manage accounts",
    searchUserPlaceholder: "Search ID, name, email...",
    all: "All",
    student: "Student",
    lecturer: "Lecturer",
    addUser: "Add User",
    role: "Role",
    status: "Status",
    actions: "Actions",
    active: "Active",
    inactive: "Locked",
    edit: "Edit",
    userDetail: "User details",
    fullName: "Full Name",
    save: "Save",
    add: "Add",
    faceDataStatus: "Face Data Status",
    registered: "Registered",
    notRegistered: "Not registered",

    // Admin Subjects & Rooms
    adminSubjectsTitle: "Manage Subjects & Semesters",
    adminSubjectsSubtitle: "Configure subjects program and semesters duration",
    subjectList: "Subjects List",
    semesterList: "Semesters List",
    adminRoomsTitle: "Manage Classrooms & GPS Locations",
    adminRoomsSubtitle: "Configure GPS coordinates for classrooms",
    searchRoomPlaceholder: "Search classroom, building...",
    addRoom: "Add Room",
    building: "Building",
    gpsCoordinates: "GPS Coordinates",
    radius: "Radius (m)",
    subjectName: "Subject Name",
    credits: "Credits",
    classesCount: "Classes Count",
    startDate: "Start Date",
    endDate: "End Date",
    activeStatus: "Active",
    finishedStatus: "Finished",
    search: "Search",
    subjectSingular: "subject",
    semesterSingular: "semester",
    subjects: "Subjects",
    semesters: "Semesters",

    // Student pages
    historyTitle: "Attendance History",
    historySubtitle: "Track your attendance progress",
    noData: "No data",
    noAttendanceRecord: "No attendance records yet",
    faceRegisterTitle: "Face Registration",
    faceRegisterDesc: "To use the attendance system, you need to register your face.",
    checkinSuccess: "Check-in successful!",
    checkinSuccessDesc: "Your attendance has been recorded",
    checkinTime: "Check-in time",
    checkinDate: "Date",
    checkinStatus: "Status",
    backToHistory: "View attendance history",
    ongoing: "Ongoing",
    next: "Next",
    inTime: "in",
    noMoreClasses: "No more classes today",
    minutesShort: "m",
    faceRegisterSuccess: "Face registration successful!",
    faceRegisterSuccessDesc: "Your face has been registered. You can use face attendance feature now.",
    completed: "Completed!",
    backToHome: "Back to home",
    registerAgain: "Register again",
    virtualCameraBlocked: "Virtual camera blocked",
    detected: "Detected:",
    virtualCameraBlockedDesc: "Turn off virtual camera software and use physical camera.",
    retry: "Retry",
    faceGuideCircle: "Please fit your face inside the circle",
    startingCamera: "Starting camera...",
    uploadingImage: "Uploading image...",
    lookStraightCamera: "Please look straight at the camera",
    processing: "Processing...",
    preparingCamera: "Preparing camera...",
    faceGuideFrame: "Please fit your face inside the frame",
    capture: "Capture",
    faceSystem: "Face verification system",
    ready: "Ready",
    error: "Error",
    loading: "Loading...",
    faceVerifyFailed: "Face verification failed",
    faceVerifyFailedDesc: "Face does not match the database or photo spoofing detected.",
    savingFace: "Saving face photo...",
    faceVerifySuccess: "Face verified successfully",
    tips: "Tips",
    tip1: "Keep your face steady inside the frame",
    tip2: "Align your face: look straight",
    tip3: "Do not wear masks or sunglasses",
    tip4: "Countdown stops if you leave the frame",
    locationVerifyTitle: "Location Verification",
    locationVerifySubtitle: "Allow location access for attendance check-in",
    distanceToRoom: "Distance to classroom",
    meters: "meters",
    locationAccuracy: "Location accuracy",
    locating: "Verifying location...",
    locationVerified: "Location verified",
    checkLocationNow: "Check Location Now",
    
    // Checkin errors / toasts
    browserNoGPS: "Your browser does not support GPS location.",
    locationVerifySuccessToast: "Location verification successful!",
    locationInvalidToast: "Invalid location. Please move closer to the classroom.",
    locationServerErrToast: "Server connection error during location verification. Please try again.",
    locationPermDenied: "You denied Location access. Please allow it in your browser to check in.",
    locationUnavailable: "Unable to get Location info (No GPS signal).",
    locationTimeout: "Location request timed out. Please try again.",
    locationUnknownErr: "An unknown error occurred while getting Location.",
    faceModelErr: "Unable to load face recognition model",
    
    // Checkin Steps
    stepFace: "Face Verification",
    stepLocation: "Network & Location",
    
    // Network Info
    networkCheck: "Campus Network Check",
    ipAddress: "IP Address",
    networkValid: "Valid Campus Network",
    networkInvalid: "Invalid Network",

    // Lecturer layout & sidebar
    lecturerSidebarTitle: "Lecturer",
    lecturerSidebarMenuTitle: "Main Menu",
    lecturerSidebarDashboard: "Dashboard",
    lecturerSidebarClasses: "Classes",
    lecturerSidebarStudents: "Students",
    lecturerSidebarDisputes: "Disputes",
    lecturerSidebarSettings: "Settings",
    lecturerHeaderSearch: "Search classes, students...",
    lecturerHeaderProfileName: "Lecturer",
    lecturerHeaderProfileRole: "Lecturer",

    // Lecturer Dashboard
    lecturerDashboardTitle: "Dashboard",
    lecturerDashboardSubtitle: "Overview of today's teaching schedule",
    lecturerDashboardExport: "Export Report",
    lecturerDashboardTodaySchedule: "Today's Schedule",
    lecturerDashboardTodayScheduleDesc: "Live tracking of ongoing classes",

    // Lecturer Classes
    lecturerClassesTitle: "Assigned Classes",
    lecturerClassesSubtitle: "List of all class sections assigned to you",

    // Login
    loginSuccessLecturer: "Lecturer login successful!",
  }
}

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: keyof typeof translations['vi']) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('vi');

  useEffect(() => {
    const savedLang = localStorage.getItem('app_lang') as Language;
    if (savedLang === 'vi' || savedLang === 'en') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLanguageState(savedLang);
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('app_lang', lang);
  };

  const t = (key: keyof typeof translations['vi']): string => {
    return translations[language][key] || translations['vi'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
