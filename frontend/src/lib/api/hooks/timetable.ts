import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface TimetableSchedule {
  scheduleId: string;
  sectionId: string;
  courseCode: string;
  courseName: string;
  roomId: string;
  roomCode: string;
  building: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  startDate: string;
  endDate: string;
  enrollmentCount: number;
  semesterName: string;
  semesterCode: string | null;
}

export interface TimetableSession {
  sessionId: string;
  scheduleId: string;
  sectionId: string;
  courseCode: string;
  courseName: string;
  roomCode: string;
  building: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  effectiveStatus: "scheduled" | "ongoing" | "completed" | "cancelled";
  isOverride: boolean;
  overrideRoomCode?: string;
  overrideBuilding?: string;
}

export interface RescheduleSessionDto {
  newDate: string;
  newRoomId?: string;
  newStartTime?: string;
  newEndTime?: string;
  reason?: string;
}

export interface CancelSessionDto {
  reason?: string;
}

export interface CreateMakeUpSessionDto {
  sectionId: string;
  makeUpDate: string;
  roomId: string;
  startTime: string;
  endTime: string;
  reason?: string;
}

export interface RoomOption {
  roomId: string;
  room: string;
  building: string;
  floor: number;
}

// ── Hooks ─────────────────────────────────────────────────────────────────────

export function useLecturerSchedules(semesterId?: string) {
  return useQuery({
    queryKey: ["lecturer-timetable", "schedules", semesterId],
    queryFn: async () => {
      const params = semesterId ? { semesterId } : {};
      const res = await apiClient.get<TimetableSchedule[]>(
        "/lecturer/timetable/schedules",
        { params }
      );
      return res.data;
    },
  });
}

export function useLecturerWeeklySessions(weekStart?: string, semesterId?: string) {
  return useQuery({
    queryKey: ["lecturer-timetable", "sessions", weekStart, semesterId],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (weekStart) params.weekStart = weekStart;
      if (semesterId) params.semesterId = semesterId;
      const res = await apiClient.get<TimetableSession[]>(
        "/lecturer/timetable/sessions",
        { params }
      );
      return res.data;
    },
  });
}

export function useRoomOptions() {
  return useQuery({
    queryKey: ["rooms", "options"],
    queryFn: async () => {
      const res = await apiClient.get<RoomOption[]>("/rooms/options");
      return res.data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

export function useRescheduleSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      dto,
    }: {
      sessionId: string;
      dto: RescheduleSessionDto;
    }) =>
      apiClient
        .patch<TimetableSession>(
          `/lecturer/timetable/sessions/${sessionId}/reschedule`,
          dto
        )
        .then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["lecturer-timetable", "sessions"],
      });
    },
  });
}

export function useCancelSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      dto,
    }: {
      sessionId: string;
      dto: CancelSessionDto;
    }) =>
      apiClient
        .patch<{ message: string; sessionId: string }>(
          `/lecturer/timetable/sessions/${sessionId}/cancel`,
          dto
        )
        .then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["lecturer-timetable", "sessions"],
      });
    },
  });
}

export function useCreateMakeUpSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateMakeUpSessionDto) =>
      apiClient
        .post<TimetableSession>("/lecturer/timetable/sessions/makeup", dto)
        .then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["lecturer-timetable", "sessions"],
      });
    },
  });
}
