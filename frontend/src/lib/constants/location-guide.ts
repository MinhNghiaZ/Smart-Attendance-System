export interface GuideStep {
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  image: string;
}

export const ANDROID_STEPS: GuideStep[] = [
  {
    titleVi: 'Mở Cài đặt Android',
    titleEn: 'Open Android Settings',
    descVi: 'Vào Cài đặt > Vị trí (Location) và bật định vị.',
    descEn: 'Go to Settings > Location and turn on location services.',
    image: '/assest/AndroidGuide/AndroidSetting.jpg',
  },
  {
    titleVi: 'Bật vị trí chính xác',
    titleEn: 'Enable precise location',
    descVi: 'Trong mục Vị trí, bật "Vị trí chính xác" (Precise Location) hoặc "Dùng GPS" để hệ thống nhận diện chính xác.',
    descEn: 'In Location settings, enable "Precise Location" or "Use GPS" for accurate positioning.',
    image: '/assest/AndroidGuide/Androidlocatin.jpg',
  },
  {
    titleVi: 'Cấp quyền cho Chrome',
    titleEn: 'Grant permission to Chrome',
    descVi: 'Vào Cài đặt > Ứng dụng > Chrome > Quyền > Vị trí > chọn "Cho phép khi sử dụng" và bật "Sử dụng vị trí chính xác".',
    descEn: 'Go to Settings > Apps > Chrome > Permissions > Location > select "Allow while using" and enable "Use precise location".',
    image: '/assest/AndroidGuide/AndroidChrome.jpg',
  },
  {
    titleVi: 'Kiểm tra độ chính xác GPS',
    titleEn: 'Verify GPS accuracy',
    descVi: 'Đảm bảo "Độ chính xác của Google" (Google Location Accuracy) được bật trong Cài đặt > Vị trí > Dịch vụ vị trí.',
    descEn: 'Ensure "Google Location Accuracy" is turned on in Settings > Location > Location Services.',
    image: '/assest/AndroidGuide/AndroidPrecise.jpg',
  },
];

export const IOS_STEPS: GuideStep[] = [
  {
    titleVi: 'Mở Cài đặt iPhone',
    titleEn: 'Open iPhone Settings',
    descVi: 'Vào Cài đặt > Quyền riêng tư & Bảo mật > Dịch vụ định vị và bật.',
    descEn: 'Go to Settings > Privacy & Security > Location Services and turn on.',
    image: '/assest/IOSGuide/IOSSetting.jpg',
  },
  {
    titleVi: 'Cấp quyền cho Safari/Chrome',
    titleEn: 'Grant permission to Safari/Chrome',
    descVi: 'Trong Dịch vụ định vị, tìm Safari hoặc Chrome > chọn "Khi sử dụng ứng dụng".',
    descEn: 'In Location Services, find Safari or Chrome > select "While Using the App".',
    image: '/assest/IOSGuide/IOSSafari.jpg',
  },
  {
    titleVi: 'Bật vị trí chính xác',
    titleEn: 'Enable precise location',
    descVi: 'Trong cài đặt của Safari/Chrome, bật công tắc "Vị trí chính xác" (Precise Location).',
    descEn: 'In Safari/Chrome settings, turn on the "Precise Location" toggle.',
    image: '/assest/IOSGuide/IOSPrecise.jpg',
  },
  {
    titleVi: 'Bật Dịch vụ định vị',
    titleEn: 'Enable Location Services',
    descVi: 'Kiểm tra Dịch vụ định vị đã bật trong Cài đặt > Quyền riêng tư & Bảo mật.',
    descEn: 'Check that Location Services is enabled in Settings > Privacy & Security.',
    image: '/assest/IOSGuide/IOSLocation.jpg',
  },
  {
    titleVi: 'Cài đặt bảo mật',
    titleEn: 'Security settings',
    descVi: 'Đảm bảo không có cài đặt bảo mật nào chặn quyền truy cập vị trí của trình duyệt.',
    descEn: 'Make sure no security settings are blocking the browser\'s location access.',
    image: '/assest/IOSGuide/IOSSecure.jpg',
  },
  {
    titleVi: 'Phương án thay thế',
    titleEn: 'Alternative method',
    descVi: 'Nếu vẫn không được, thử tắt/bật lại Dịch vụ định vị hoặc khởi động lại thiết bị.',
    descEn: 'If it still doesn\'t work, try toggling Location Services off/on or restart the device.',
    image: '/assest/IOSGuide/IOSPlanB.jpg',
  },
];
