"use client";

import { useEffect, useState } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [lang, setLang] = useState<"vi" | "en">("vi");

  useEffect(() => {
    console.error("[GlobalError]", error);
    try {
      const match = document.cookie.match(/(?:^|;\s*)NEXT_LOCALE=(vi|en)(?:;|$)/);
      if (match?.[1] === "en") {
        setLang("en");
      }
    } catch {
      // Ignore cookie read error
    }
  }, [error]);

  const isEn = lang === "en";

  return (
    <html lang={lang}>
      <body className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center shadow-2xl">
          <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <svg
              className="w-8 h-8 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
          </div>

          <span className="inline-block px-3 py-1 rounded-full bg-red-500/10 text-red-400 text-xs font-bold tracking-wider uppercase mb-3">
            {isEn ? "500 — System Error" : "500 — Lỗi hệ thống"}
          </span>

          <h1 className="text-2xl font-bold text-white mb-2">
            {isEn ? "Something went wrong" : "Đã xảy ra sự cố hệ thống"}
          </h1>

          <p className="text-sm text-slate-400 mb-6 leading-relaxed">
            {isEn
              ? "An unexpected error occurred while processing your request. Please try again or return to the home page."
              : "Ứng dụng gặp lỗi không mong muốn trong quá trình xử lý. Vui lòng thử tải lại trang hoặc quay về trang chủ."}
          </p>

          {error?.digest && (
            <p className="text-xs font-mono text-slate-500 bg-slate-950 rounded-lg py-2 px-3 mb-6 border border-slate-800">
              {isEn ? "Error ID" : "Mã lỗi"}: {error.digest}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => reset()}
              className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {isEn ? "Try again" : "Thử lại"}
            </button>
            <a
              href="/"
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition-colors"
            >
              {isEn ? "Back to home" : "Về trang chủ"}
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
