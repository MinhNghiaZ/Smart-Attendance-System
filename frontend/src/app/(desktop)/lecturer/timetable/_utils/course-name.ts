/**
 * Course name localization helper for Timetable
 * Automatically resolves course name into English or Vietnamese based on the active locale.
 */

const COURSE_DICTIONARY: Record<string, { vi: string; en: string }> = {
  CS101: { vi: "Nhập môn Lập trình", en: "Introduction to Programming" },
  CS201: { vi: "Cấu trúc Dữ liệu & Giải thuật", en: "Data Structures and Algorithms" },
  CS301: { vi: "Hệ Cơ sở Dữ liệu", en: "Database Systems" },
  CS401: { vi: "Mạng Máy tính", en: "Computer Networks" },
  CS501: { vi: "Công nghệ Phần mềm", en: "Software Engineering" },
  MATH101: { vi: "Giải tích", en: "Calculus" },
  SE301: { vi: "Kiến trúc & Thiết kế Phần mềm", en: "Software Architecture" },
};

export function getLocalizedCourseName(
  courseName: string,
  courseCode: string,
  locale: string
): string {
  // 1. If dictionary has an exact translation for this course code, use it
  const codeKey = courseCode?.trim().toUpperCase();
  if (codeKey && COURSE_DICTIONARY[codeKey]) {
    return locale === "vi" ? COURSE_DICTIONARY[codeKey].vi : COURSE_DICTIONARY[codeKey].en;
  }

  // 2. If the courseName is bilingual: "Tên tiếng Việt (English Name)"
  const bilingualMatch = courseName?.match(/^([^(]+)\s*\(([^)]+)\)$/);
  if (bilingualMatch) {
    const viPart = bilingualMatch[1].trim();
    const enPart = bilingualMatch[2].trim();
    return locale === "en" ? enPart : viPart;
  }

  return courseName || courseCode || "";
}
