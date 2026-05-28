import type { Metadata } from "next";
import StudentLayoutWrapper from "@/components/layout/student/StudentLayoutWrapper";

export const metadata: Metadata = {
  title: "Smart Attendance - Sinh viên",
  description: "Hệ thống điểm danh thông minh dành cho sinh viên",
};

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StudentLayoutWrapper>{children}</StudentLayoutWrapper>;
}
