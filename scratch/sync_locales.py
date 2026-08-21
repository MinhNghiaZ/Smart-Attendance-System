import json
import sys

sys.stdout.reconfigure(encoding='utf-8')

# Load original backup or read current vi and en
with open('frontend/src/locales/vi/common.json', 'r', encoding='utf-8') as f:
    vi = json.load(f)

# Ensure git or clean read for en
try:
    with open('frontend/src/locales/en/common.json', 'r', encoding='utf-8') as f:
        en = json.load(f)
except Exception:
    # If en had a syntax error during previous replace, reconstruct from vi or git
    import subprocess
    content = subprocess.check_output(['git', 'show', 'HEAD:frontend/src/locales/en/common.json'], encoding='utf-8')
    en = json.loads(content)

# 1. Update Admin keys
vi['Admin']['adminSidebarHelpCenter'] = "Trung tâm trợ giúp"
vi['Admin']['adminSidebarSupport'] = "Hỗ trợ"
vi['Admin']['adminSidebarVersion'] = "Phiên bản"

en['Admin']['adminSidebarHelpCenter'] = "Help Center"
en['Admin']['adminSidebarSupport'] = "Support"
en['Admin']['adminSidebarVersion'] = "Version"

# 2. Update Common keys
common_additions_vi = {
    "switchLanguage": "Đổi ngôn ngữ",
    "switchToEnglish": "Switch to English",
    "switchToVietnamese": "Chuyển sang Tiếng Việt",
    "student": "Sinh viên",
    "notUpdated": "Chưa cập nhật",
}
common_additions_en = {
    "switchLanguage": "Switch Language",
    "switchToEnglish": "Switch to English",
    "switchToVietnamese": "Chuyển sang Tiếng Việt",
    "student": "Student",
    "notUpdated": "Not updated",
}
vi['Common'].update(common_additions_vi)
en['Common'].update(common_additions_en)

# 3. Update Student keys
student_additions_vi = {
    "aiModelLoadError": "Lỗi tải AI Model",
    "keepFaceStill": "Giữ yên khuôn mặt...",
    "loadingModelProgress": "Đang tải AI... {progress}%",
    "atRiskWarning": "Cảnh báo chuyên cần: {rate}% vắng (>{threshold}% ngưỡng quy định).",
    "cameraDataError": "Không lấy được dữ liệu ảnh từ Camera.",
    "cameraNetworkError": "Lỗi kết nối mạng hoặc lỗi máy ảnh.",
    "livenessCheckFailed": "Ảnh không qua được bài kiểm tra thực thể (Liveness). Vui lòng thử lại.",
    "multipleFacesInPhoto": "Phát hiện nhiều khuôn mặt trong ảnh. Vui lòng chỉ chụp một khuôn mặt duy nhất.",
    "Error": {
        "title": "Đã xảy ra lỗi",
        "description": "Hệ thống gặp lỗi khi tải trang sinh viên. Vui lòng thử lại hoặc quay lại trang chính.",
        "retry": "Thử lại",
        "backDashboard": "Về Dashboard"
    },
    "MobileHeader": {
        "back": "Quay lại",
        "switchLanguage": "Đổi ngôn ngữ",
        "switchToEnglish": "Switch to English",
        "switchToVietnamese": "Chuyển sang Tiếng Việt"
    }
}

student_additions_en = {
    "aiModelLoadError": "Failed to Load AI Model",
    "keepFaceStill": "Keep face steady...",
    "loadingModelProgress": "Loading AI... {progress}%",
    "atRiskWarning": "Attendance warning: {rate}% absent (>{threshold}% required threshold).",
    "cameraDataError": "Unable to capture image data from camera.",
    "cameraNetworkError": "Network connection error or camera fault.",
    "livenessCheckFailed": "Image failed the liveness test. Please try again.",
    "multipleFacesInPhoto": "Multiple faces detected. Please ensure only one face is in the photo.",
    "Error": {
        "title": "An Error Occurred",
        "description": "The system encountered an error loading the student page. Please try again or return to dashboard.",
        "retry": "Try Again",
        "backDashboard": "Back to Dashboard"
    },
    "MobileHeader": {
        "back": "Back",
        "switchLanguage": "Switch Language",
        "switchToEnglish": "Switch to English",
        "switchToVietnamese": "Chuyển sang Tiếng Việt"
    }
}

vi['Student'].update(student_additions_vi)
en['Student'].update(student_additions_en)

# 4. Error Pages Namespaces
vi['NotFound'] = {
    "title": "Không tìm thấy trang",
    "description": "Đường dẫn bạn truy cập không tồn tại hoặc đã bị di chuyển. Vui lòng kiểm tra lại địa chỉ hoặc quay về trang chủ.",
    "backHome": "Quay lại trang chủ",
    "help": "Nếu bạn cho rằng đây là lỗi, vui lòng liên hệ quản trị viên."
}
en['NotFound'] = {
    "title": "Page Not Found",
    "description": "The page you are looking for does not exist or has been moved. Please check the URL or return to home.",
    "backHome": "Back to Home",
    "help": "If you believe this is an error, please contact the administrator."
}

vi['Unauthorized'] = {
    "title": "Không có quyền truy cập",
    "description": "Bạn không có quyền truy cập vào trang này. Vui lòng đăng nhập bằng tài khoản có quyền phù hợp hoặc quay lại trang trước.",
    "relogin": "Đăng nhập lại",
    "goBack": "Quay lại trang trước",
    "help": "Nếu bạn cho rằng đây là lỗi, vui lòng liên hệ quản trị viên."
}
en['Unauthorized'] = {
    "title": "Access Denied",
    "description": "You do not have permission to access this page. Please log in with an appropriate account or return to the previous page.",
    "relogin": "Log In Again",
    "goBack": "Go Back",
    "help": "If you believe this is an error, please contact the administrator."
}

vi['GlobalError'] = {
    "title": "Đã xảy ra sự cố hệ thống",
    "description": "Ứng dụng gặp lỗi không mong muốn. Vui lòng tải lại trang hoặc quay lại trang chủ.",
    "retry": "Thử lại",
    "backHome": "Về trang chủ",
    "help": "Nếu sự cố tiếp tục xảy ra, vui lòng thông báo cho bộ phận kỹ thuật."
}
en['GlobalError'] = {
    "title": "System Error Occurred",
    "description": "The application encountered an unexpected error. Please reload the page or return to home.",
    "retry": "Try Again",
    "backHome": "Back to Home",
    "help": "If the issue persists, please notify technical support."
}

# Write both back with pretty indentation and utf-8
with open('frontend/src/locales/vi/common.json', 'w', encoding='utf-8') as f:
    json.dump(vi, f, ensure_ascii=False, indent=2)

with open('frontend/src/locales/en/common.json', 'w', encoding='utf-8') as f:
    json.dump(en, f, ensure_ascii=False, indent=2)

print("Synchronized vi/common.json and en/common.json successfully!")
