# 📍 Báo Cáo: PostGIS Geofencing Service

**Ngày thực hiện:** 2026-08-08  
**Task:** #4 — PostGIS Geofencing Service (Phase 1 — Critical)  
**Trạng thái:** ✅ HOÀN THÀNH — 20/20 tests PASS

---

## 1. Mô Tả Task

> *"Viết truy vấn SQL native (`$queryRaw`) dùng `ST_DWithin` dưới hệ tọa độ WGS84 (SRID 4326)."*

Đây là **Layer 2** trong chuỗi 3 lớp xác thực điểm danh:

```
[Layer 1] IP Check (NetworkService)
      ↓
[Layer 2] GPS Check (GeofencingService)  ← Task này
      ↓
[Layer 3] Face Check (AiServiceClient + FaceRecognitionService)
```

---

## 2. Cơ Sở Dữ Liệu Liên Quan

### Bảng `room` (schema.prisma)
```prisma
model Room {
  roomId   String                               @id @default(dbgenerated("uuidv7()")) @db.Uuid
  location Unsupported("geography(Point,4326)") // PostGIS column
  radius   Int                                  // Allowed radius (metres)
  room     String                               @db.VarChar(255)
  building String                               @db.VarChar(255)

  sectionSchedules SectionSchedule[]
  @@map("room")
}
```

> **Lý do dùng `$queryRaw`:** Cột `location` có kiểu `Unsupported("geography(Point,4326)")` — Prisma Client bỏ qua trường này trong generated types, nên mọi thao tác PostGIS **phải** dùng `$queryRaw` / `$executeRaw`.

---

## 3. Danh Sách Files Đã Tạo

| File | Vai trò |
|------|---------|
| [`geofencing.constants.ts`](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/backend/src/geofencing/geofencing.constants.ts) | Redis key prefix, TTL, SRID constant |
| [`dto/geo-check-result.dto.ts`](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/backend/src/geofencing/dto/geo-check-result.dto.ts) | Immutable result value object |
| [`geofencing.service.ts`](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/backend/src/geofencing/geofencing.service.ts) | Core service (290 lines) |
| [`geofencing.service.spec.ts`](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/backend/src/geofencing/geofencing.service.spec.ts) | 20 unit tests |
| [`geofencing.module.ts`](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/backend/src/geofencing/geofencing.module.ts) | NestJS module declaration |
| [`app.module.ts`](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/backend/src/app.module.ts) | Thêm `GeofencingModule` vào imports |

---

## 4. Thiết Kế Kỹ Thuật

### 4.1 Public API

```typescript
class GeofencingService {
  // Kiểm tra sinh viên có trong vùng phòng học không
  async isStudentInRoomRange(
    roomId: string,
    lat: number,   // WGS-84, -90..90
    lng: number,   // WGS-84, -180..180
  ): Promise<GeoCheckResultDto>

  // Xóa cache khi Admin cập nhật địa điểm phòng
  async invalidateRoomCache(roomId: string): Promise<void>
}
```

### 4.2 Result DTO

```typescript
class GeoCheckResultDto {
  readonly isWithinRange: boolean;
  readonly distanceMetres: number;       // Khoảng cách thực tế (m)
  readonly allowedRadiusMetres: number;  // Bán kính cho phép (m)
  readonly failureReason?:
    | 'OUT_OF_RANGE'    // Ngoài vùng
    | 'ROOM_NOT_FOUND'  // Không tìm thấy phòng trong DB
    | 'INVALID_COORDS'; // Tọa độ không hợp lệ
}
```

### 4.3 Luồng Xử Lý

```
isStudentInRoomRange(roomId, lat, lng)
        │
        ▼
  [Validate coordinates]
  lat ∈ [-90, 90] && lng ∈ [-180, 180]
  Không phải NaN/Infinity
        │ INVALID → trả INVALID_COORDS (không tốn DB)
        │ VALID ↓
        ▼
  [Redis GET geo:room:{roomId}]
        │
   HIT ─┤─ MISS ──────────────────────────┐
        │                                  │
        ▼                                  ▼
  [Cached query]              [Full DB query + JOIN room]
  ST_GeomFromEWKT(ewkt)       ST_DWithin(r.location, point, r.radius)
  không JOIN room table       ST_AsEWKT(r.location) → warm cache
        │                                  │
        └──────────────┬───────────────────┘
                       ▼
              [GeoCheckResultDto]
```

### 4.4 SQL Native — Full Query (Cache Miss)

```sql
SELECT
  ST_DWithin(
    r.location::geography,
    ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography,
    r.radius
  )                          AS is_within,
  ST_Distance(
    r.location::geography,
    ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography
  )                          AS distance_metres,
  r.radius                   AS radius,
  ST_AsEWKT(r.location)      AS location_ewkt
FROM room r
WHERE r.room_id = $roomId::uuid
```

**Query plan:** PK index scan (`room_id`) → 1 row → geography functions computed in-memory.

### 4.5 SQL Native — Cached Query (Cache Hit)

```sql
SELECT
  ST_DWithin(
    ST_GeomFromEWKT($ewkt)::geography,
    ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography,
    $radius
  )                          AS is_within,
  ST_Distance(
    ST_GeomFromEWKT($ewkt)::geography,
    ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography
  )                          AS distance_metres,
  $radius::int               AS radius
```

**Không có FROM / JOIN** → chỉ evaluate expression thuần, nhanh hơn full query.

### 4.6 Redis Cache Strategy

| Property | Giá trị |
|----------|---------|
| Key | `geo:room:{roomId}` |
| TTL | 600 giây (10 phút) |
| Value | `{ radiusMetres: number, locationEwkt: string }` |
| Cache miss | Fail-open — fallback DB |
| DB miss | **Fail-closed** — trả `ROOM_NOT_FOUND` |
| Warm cache | `void warmCache()` — không await, không block response |

---

## 5. Kết Quả Unit Tests

```
PASS  src/geofencing/geofencing.service.spec.ts

  GeofencingService
    isStudentInRoomRange() — coordinate validation
      ✓ returns INVALID_COORDS for latitude > 90            (17ms)
      ✓ returns INVALID_COORDS for latitude < -90            (4ms)
      ✓ returns INVALID_COORDS for longitude > 180           (3ms)
      ✓ returns INVALID_COORDS for longitude < -180          (3ms)
      ✓ returns INVALID_COORDS for NaN latitude              (4ms)
      ✓ returns INVALID_COORDS for Infinity longitude        (3ms)

    isStudentInRoomRange() — cache miss (full DB query)
      ✓ returns isWithinRange=true when student is within radius   (4ms)
      ✓ returns isWithinRange=false with OUT_OF_RANGE when too far (5ms)
      ✓ returns ROOM_NOT_FOUND when DB returns empty rows          (3ms)
      ✓ warms the Redis cache after a successful DB query          (5ms)
      ✓ does not fail when Redis SET throws during cache warm      (3ms)

    isStudentInRoomRange() — cache hit
      ✓ returns isWithinRange=true using cached room geometry      (2ms)
      ✓ returns isWithinRange=false with OUT_OF_RANGE on cache hit (1ms)
      ✓ does NOT touch the room table (no full DB query)           (2ms)
      ✓ does NOT call Redis SET on cache hit                       (1ms)

    isStudentInRoomRange() — Redis resilience
      ✓ falls back to DB when Redis GET throws                     (1ms)
      ✓ falls back to DB on corrupted JSON in cache                (1ms)
      ✓ falls back to DB when cached value has wrong shape         (2ms)

    invalidateRoomCache()
      ✓ deletes the correct Redis key                              (1ms)
      ✓ propagates Redis failure (invalidation must not be silent) (15ms)

Test Suites: 1 passed, 1 total
Tests:       20 passed, 20 total
Time:        2.438s
```

---

## 6. Các Quyết Định Thiết Kế Quan Trọng

| Quyết định | Lý do |
|---|---|
| `geography` thay vì `geometry` | Tính khoảng cách trên bề mặt cầu — chính xác hơn planar projection, quan trọng khi radius lớn |
| `ST_MakePoint(lng, lat)` — lng trước lat | PostGIS tuân theo chuẩn ISO: Point(X, Y) = Point(lng, lat) |
| `ST_AsEWKT()` stored in Redis | Format `SRID=4326;POINT(...)` có thể được đọc lại bằng `ST_GeomFromEWKT()` — đủ để chạy ST_DWithin mà không cần JOIN |
| Coordinate guard trước DB call | NaN / Infinity / out-of-range bị chặn ngay tại service layer — không tốn DB roundtrip |
| Tất cả params qua Prisma tagged template | `$queryRaw\`...\`` parameterise tất cả giá trị — **không** dùng string concat, không có SQL injection risk |

---

## 7. Tích Hợp Tiếp Theo

`GeofencingService` đã export và sẵn sàng inject vào `AttendanceProcessor` cho Task #6:

```typescript
// attendance.processor.ts (Task #6 — chưa làm)
constructor(
  private readonly network: NetworkService,
  private readonly geo: GeofencingService,      // ← Task #4
  private readonly aiClient: AiServiceClient,
  private readonly faceRecognition: FaceRecognitionService,
) {}
```
