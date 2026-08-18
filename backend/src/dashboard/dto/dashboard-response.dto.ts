import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Admin Dashboard KPI stats.
 */
export class AdminStatsResponseDto {
  @ApiProperty({ description: 'Class sections in the active semester' })
  totalClasses!: number;

  @ApiProperty({ description: 'Total active users with role "student"' })
  totalStudents!: number;

  @ApiProperty({
    description:
      'Overall (present + late) / total evaluated attendance * 100, rounded',
  })
  overallAttendanceRate!: number;

  @ApiProperty({ description: 'Class sessions currently ongoing right now' })
  activeClassesNow!: number;
}

/**
 * Lecturer Dashboard KPI stats.
 */
export class LecturerStatsResponseDto {
  @ApiProperty({ description: 'Total class sections assigned to the lecturer' })
  assignedClassesCount!: number;

  @ApiProperty({
    description: 'Total distinct students enrolled across assigned sections',
  })
  totalStudentsCount!: number;

  @ApiProperty({
    description:
      'Average attendance rate (present + late) / total sessions * 100 across all sections',
  })
  averageAttendanceRate!: number;

  @ApiProperty({ description: 'Number of sessions for this lecturer today' })
  todaySessionsCount!: number;
}

/**
 * Student Dashboard KPI stats.
 */
export class AtRiskCourseDto {
  @ApiProperty() sectionId!: string;
  @ApiProperty() subjectCode!: string;
  @ApiProperty() subjectName!: string;
  @ApiProperty({
    description: 'Percentage of absent sessions (absent / totalSessions * 100)',
  })
  absentRate!: number;
  @ApiProperty({ description: 'Human-readable warning message' })
  warning!: string;
}

export class StudentStatsResponseDto {
  @ApiProperty({ description: 'Total enrolled courses this semester' })
  enrolledCoursesCount!: number;

  @ApiProperty({
    description: '(present + late) / total evaluated sessions * 100',
  })
  overallAttendanceRate!: number;

  @ApiProperty() totalPresent!: number;
  @ApiProperty() totalLate!: number;
  @ApiProperty() totalAbsent!: number;
  @ApiProperty() totalExcused!: number;

  @ApiProperty({ description: 'Courses where absent rate exceeds 20%' })
  atRiskCoursesCount!: number;

  @ApiProperty({ type: [AtRiskCourseDto] }) atRiskCourses!: AtRiskCourseDto[];
}

/**
 * Active class item for admin live monitoring.
 */
export class ActiveClassItemDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() sectionId!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty() roomCode!: string;
  @ApiProperty() building!: string;
  @ApiProperty() lecturerName!: string;
  @ApiProperty({ description: 'HH:mm – HH:mm' }) scheduleTime!: string;
  @ApiProperty({ enum: ['ongoing', 'upcoming', 'completed'] }) status!:
    | 'ongoing'
    | 'upcoming'
    | 'completed';
  @ApiProperty() presentCount!: number;
  @ApiProperty() totalEnrolled!: number;
  @ApiProperty({ description: 'e.g. "18/35"' }) attendanceRatio!: string;
  @ApiProperty({ description: 'Percentage 0–100' }) progressPercentage!: number;
}

/**
 * Lecturer today session item.
 */
export class LecturerTodaySessionDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() sectionId!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty() roomCode!: string;
  @ApiProperty() building!: string;
  @ApiProperty({ description: 'HH:mm – HH:mm' }) timeRange!: string;
  @ApiProperty({ description: 'HH:mm' }) startTime!: string;
  @ApiProperty({ description: 'HH:mm' }) endTime!: string;
  @ApiProperty({ enum: ['upcoming', 'ongoing', 'completed', 'cancelled'] })
  status!: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  @ApiProperty() presentCount!: number;
  @ApiProperty() totalEnrolled!: number;
  @ApiProperty({ description: 'e.g. "18/35"' }) attendanceRatio!: string;
  @ApiProperty({ description: 'Percentage 0–100' }) progressPercentage!: number;
  @ApiProperty() validations!: {
    networkEnabled: boolean;
    gpsEnabled: boolean;
    faceEnabled: boolean;
  };
}
