'use client';

/**
 * 🔔 Toaster — Global toast notification component
 *
 * Sử dụng react-hot-toast với styling tùy chỉnh phù hợp design system.
 * Wrap trong root layout.tsx để sử dụng ở mọi nơi: toast.success('...')
 */

import { Toaster as HotToaster } from 'react-hot-toast';

export default function Toaster() {
  return (
    <HotToaster
      position="top-center"
      gutter={10}
      containerStyle={{
        top: 70, // Tránh đè lên Top Header (thường là 56px)
      }}
      toastOptions={{
        duration: 4000,
        style: {
          background: '#1f2937', // gray-800
          color: '#f9fafb', // gray-50
          borderRadius: '16px',
          padding: '12px 18px',
          fontSize: '14px',
          fontFamily: 'Inter, sans-serif',
          maxWidth: '380px',
          boxShadow: '0 10px 40px rgba(0, 0, 0, 0.15)',
        },
        success: {
          duration: 3000,
          iconTheme: {
            primary: '#10b981', // emerald-500
            secondary: '#ecfdf5', // emerald-50
          },
          style: {
            border: '1px solid rgba(16, 185, 129, 0.2)',
          },
        },
        error: {
          duration: 6000,
          iconTheme: {
            primary: '#ef4444', // red-500
            secondary: '#fef2f2', // red-50
          },
          style: {
            border: '1px solid rgba(239, 68, 68, 0.2)',
          },
        },
      }}
    />
  );
}
