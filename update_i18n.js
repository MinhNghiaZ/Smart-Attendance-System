const fs = require('fs');
const path = require('path');

function updateJson(file, updater) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  updater(data);
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

['vi', 'en'].forEach(lang => {
  const filePath = path.join(__dirname, 'frontend/src/locales', lang, 'common.json');
  updateJson(filePath, (data) => {
    // ClassesPage
    if (!data.Lecturer.ClassesPage) data.Lecturer.ClassesPage = {};
    if (lang === 'vi') {
      data.Lecturer.ClassesPage.filter = "Lọc";
      data.Lecturer.ClassesPage.students = "Sinh viên";
      data.Lecturer.ClassesPage.noClassesFound = "Không tìm thấy lớp học nào.";
    } else {
      data.Lecturer.ClassesPage.filter = "Filter";
      data.Lecturer.ClassesPage.students = "Students";
      data.Lecturer.ClassesPage.noClassesFound = "No classes found.";
    }

    // ClassDetailPage
    if (!data.Lecturer.ClassDetailPage) data.Lecturer.ClassDetailPage = {};
    if (lang === 'vi') {
      data.Lecturer.ClassDetailPage.notFound = "Không tìm thấy lớp học";
      data.Lecturer.ClassDetailPage.selectSession = "Chọn một buổi học để xem điểm danh";
    } else {
      data.Lecturer.ClassDetailPage.notFound = "Class not found";
      data.Lecturer.ClassDetailPage.selectSession = "Select a session to view attendance";
    }

    // SessionsList
    if (!data.Lecturer.SessionsList) data.Lecturer.SessionsList = {};
    if (lang === 'vi') {
      data.Lecturer.SessionsList.title = "Các buổi học";
      data.Lecturer.SessionsList.session = "Tiết";
      data.Lecturer.SessionsList.noSessionsFound = "Không có buổi học nào.";
    } else {
      data.Lecturer.SessionsList.title = "Class Sessions";
      data.Lecturer.SessionsList.session = "Session";
      data.Lecturer.SessionsList.noSessionsFound = "No sessions found.";
    }

    // SessionControlsPanel
    if (!data.Lecturer.SessionControlsPanel) data.Lecturer.SessionControlsPanel = {};
    if (lang === 'vi') {
      data.Lecturer.SessionControlsPanel.title = "Cấu hình Bảo mật";
      data.Lecturer.SessionControlsPanel.faceRecognition = "Xác thực Khuôn mặt";
      data.Lecturer.SessionControlsPanel.faceRecognitionDesc = "Xác minh danh tính qua AI";
      data.Lecturer.SessionControlsPanel.gpsGeofencing = "Giới hạn GPS";
      data.Lecturer.SessionControlsPanel.gpsGeofencingDesc = "Yêu cầu có mặt tại phòng học";
      data.Lecturer.SessionControlsPanel.campusNetwork = "Mạng Wi-Fi Nội bộ";
      data.Lecturer.SessionControlsPanel.campusNetworkDesc = "Yêu cầu kết nối Wi-Fi HCMUT";
      data.Lecturer.SessionControlsPanel.updateError = "Cập nhật thất bại";
    } else {
      data.Lecturer.SessionControlsPanel.title = "Security Controls";
      data.Lecturer.SessionControlsPanel.faceRecognition = "Face Recognition";
      data.Lecturer.SessionControlsPanel.faceRecognitionDesc = "Verify identity via AI";
      data.Lecturer.SessionControlsPanel.gpsGeofencing = "GPS Geofencing";
      data.Lecturer.SessionControlsPanel.gpsGeofencingDesc = "Require physical presence in class";
      data.Lecturer.SessionControlsPanel.campusNetwork = "Campus Network";
      data.Lecturer.SessionControlsPanel.campusNetworkDesc = "Require HCMUT Wi-Fi connection";
      data.Lecturer.SessionControlsPanel.updateError = "Failed to update";
    }
  });
});

console.log("JSON files updated.");
