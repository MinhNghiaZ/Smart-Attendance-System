'use client'; // Bắt buộc phải có dòng này để dùng hook và axios ở Client-side

import { useEffect, useState } from 'react';
import axios from 'axios';

// Định nghĩa kiểu dữ liệu (Nếu bạn dùng file .js thì có thể bỏ qua phần interface này)
interface ApiResponse {
  success: boolean;
  message: string;
  timestamp: string;
}

export default function Home() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Gọi API sang port 3001 của NestJS
    axios.get('http://localhost:3001')
      .then((response) => {
        setData(response.data);
        setLoading(false);
      })
      .catch((err) => {
        setError('❌ Không thể kết nối tới Backend. Hãy kiểm tra xem NestJS đã chạy chưa!');
        setLoading(false);
        console.error(err);
      });
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-gray-50">
      <div className="bg-white p-8 rounded-2xl shadow-xl max-w-lg w-full border border-gray-100">
        <h1 className="text-2xl font-bold text-center text-blue-600 mb-6">
          Next.js 🤝 NestJS
        </h1>

        {loading && (
          <p className="text-center text-gray-500 animate-pulse">Đang gọi API...</p>
        )}

        {error && (
          <p className="text-center text-red-500 font-medium">{error}</p>
        )}

        {data && (
          <div className="space-y-4">
            <div className="p-4 bg-green-50 rounded-lg border border-green-200">
              <p className="text-green-700 font-semibold">{data.message}</p>
            </div>
            <p className="text-sm text-gray-500 text-center">
              Thời gian từ server: {data.timestamp}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}