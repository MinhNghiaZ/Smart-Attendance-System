# Single IP Auto-CIDR Interpretation & Network UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow administrators to input bare IP addresses (IPv4 or IPv6) without manually typing `/32` or `/128`, automatically normalizing them to standard CIDR notation in the backend while updating frontend modals and helper copy.

**Architecture:** Introduce `isValidIpOrCidr()` and `normalizeToCidr()` in `cidr.utils.ts` using `ipaddr.js`. Update backend DTO validation (`IsIpOrCidrConstraint`) and service normalization in `network.service.ts` so all stored allowed networks remain standard CIDRs, preserving DB integrity, Redis caching, and Layer 1 verification (`isIpAllowed`) without schema migrations. Update frontend modals (`AddNetworkModal`, `EditNetworkModal`) and i18n locales to inform users that both bare IPs and CIDR subnets are supported.

**Tech Stack:** NestJS 11, class-validator, `ipaddr.js`, Jest, Next.js 16 (App Router), Tailwind CSS v4, `next-intl`.

**Spec:** User requirement: "nên chỉnh UX là nếu chỉ gõ IP không thì nên tự hiểu là /32 luôn" (Auto-interpret bare IPs as `/32` for IPv4 and `/128` for IPv6, eliminating the mandatory `/` input hurdle).

## Global Constraints

- Backend tests must run via `npm --prefix backend test`.
- All commands run from service directories (`backend/` or `frontend/`).
- Do not modify Prisma schema or database migrations; stored strings remain valid CIDRs (e.g. `192.168.1.1/32` or `10.0.0.0/16`).
- Maintain backward compatibility for all existing valid CIDRs (e.g. `10.0.0.0/8`, `172.16.0.0/12`).
- Sanitize and normalize IPv4-mapped IPv6 addresses (e.g. `::ffff:192.168.1.1` -> `192.168.1.1/32`).

## Review Focus

1. Bare IPv4 address (`192.168.1.1`) without trailing slash -> correctly validated and normalized to `192.168.1.1/32`.
2. Bare IPv6 address (`2001:db8::1`) without trailing slash -> correctly validated and normalized to `2001:db8::1/128`.
3. Existing CIDR notation (`172.16.0.0/12`, `2001:db8::/64`) -> preserved untouched and valid.
4. Duplicate detection in `createNetwork` -> inputting `192.168.1.1` when `192.168.1.1/32` already exists triggers 409 Conflict.
5. Invalid IP/CIDR input (`999.999.999.999`, `invalid-ip`, `192.168.1.1/40`) -> rejected with clear 400 validation error.

---

### Task 1: CIDR Utilities Extension & Unit Tests

**Files:**
- Modify: `backend/src/network/cidr.utils.ts`
- Modify: `backend/src/network/network.service.spec.ts`

**Interfaces:**
- Produces:
  - `isValidIpOrCidr(input: string): boolean`
  - `normalizeToCidr(input: string): string`

- [ ] **Step 1: Write failing unit tests for `isValidIpOrCidr` and `normalizeToCidr` in `network.service.spec.ts`**

Add tests covering:
- Bare IPv4 (`192.168.1.5` -> valid, normalized to `192.168.1.5/32`)
- Bare IPv6 (`2001:db8::1` -> valid, normalized to `2001:db8::1/128`)
- Standard IPv4 CIDR (`10.0.0.0/16` -> valid, unchanged `10.0.0.0/16`)
- Standard IPv6 CIDR (`2001:db8::/64` -> valid, unchanged `2001:db8::/64`)
- IPv4-mapped IPv6 (`::ffff:192.168.1.1` -> valid, normalized to `192.168.1.1/32`)
- Invalid inputs (`not-an-ip`, `999.999.999.999`, `1.2.3.4/35`) -> invalid

- [ ] **Step 2: Run test to verify failure**

Run: `npm --prefix backend test -- network.service.spec.ts`
Expected: FAIL (functions not exported/defined)

- [ ] **Step 3: Implement `isValidIpOrCidr` and `normalizeToCidr` in `backend/src/network/cidr.utils.ts`**

Implement using `ipaddr.js`:
- `isValidIpOrCidr`: return `true` if `ipaddr.isValidCIDR(trimmed)` or `ipaddr.isValid(trimmed)`.
- `normalizeToCidr`: if `ipaddr.isValidCIDR(trimmed)`, return `trimmed`. If valid IP, parse and append `/32` for IPv4 (or unmap IPv4-mapped address) and `/128` for IPv6.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix backend test -- network.service.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/network/cidr.utils.ts backend/src/network/network.service.spec.ts
git commit -m "feat(network): add isValidIpOrCidr and normalizeToCidr utility functions"
```

---

### Task 2: DTO Validation & Service Normalization

**Files:**
- Modify: `backend/src/network/dto/create-network.dto.ts`
- Modify: `backend/src/network/network.service.ts`
- Modify: `backend/src/network/network.service.crud.spec.ts`

**Interfaces:**
- Consumes:
  - `isValidIpOrCidr`, `normalizeToCidr` from `backend/src/network/cidr.utils.ts`
- Produces:
  - `IsIpOrCidrConstraint` in `backend/src/network/dto/create-network.dto.ts`
  - Normalized `ipAddress` stored by `NetworkService.createNetwork` and `NetworkService.updateNetwork`

- [ ] **Step 1: Write failing unit tests in `network.service.crud.spec.ts`**

Add tests in `network.service.crud.spec.ts`:
- Creating a network with bare IP `192.168.1.50` stores `192.168.1.50/32` in the database.
- Creating a network with bare IP `192.168.1.50` when `192.168.1.50/32` already exists triggers 409 Conflict.
- Updating a network with bare IP `10.20.30.40` normalizes to `10.20.30.40/32`.

- [ ] **Step 2: Run test to verify failure**

Run: `npm --prefix backend test -- network.service.crud.spec.ts`
Expected: FAIL

- [ ] **Step 3: Update `create-network.dto.ts` and `network.service.ts`**

- In `create-network.dto.ts`:
  - Rename / update constraint to `IsIpOrCidrConstraint` validating via `isValidIpOrCidr(value)`.
  - Update Swagger description: `CIDR notation or bare IP (e.g. "172.16.0.0/12" or "192.168.1.1"). Bare IPs automatically default to /32 (IPv4) or /128 (IPv6).`
  - Update default error message: `ipAddress must be a valid IP address or CIDR notation (e.g. "192.168.1.1" or "172.16.0.0/12")`.
- In `network.service.ts`:
  - In `createNetwork`: normalize `dto.ipAddress = normalizeToCidr(dto.ipAddress)` before checking duplicates and creating record.
  - In `updateNetwork`: if `dto.ipAddress` is provided, normalize via `normalizeToCidr(dto.ipAddress)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix backend test -- network.service.crud.spec.ts`
Expected: PASS

- [ ] **Step 5: Run all backend network tests**

Run: `npm --prefix backend test -- network`
Expected: All test suites PASS

- [ ] **Step 6: Commit**

```bash
git add backend/src/network/dto/create-network.dto.ts backend/src/network/network.service.ts backend/src/network/network.service.crud.spec.ts
git commit -m "feat(network): accept bare IPs in create/update DTO and normalize to CIDR"
```

---

### Task 3: Frontend Modal UX & Localization Updates

**Files:**
- Modify: `frontend/src/app/(desktop)/admin/network/_components/AddNetworkModal.tsx`
- Modify: `frontend/src/app/(desktop)/admin/network/_components/EditNetworkModal.tsx`
- Modify: `frontend/src/locales/vi/common.json`
- Modify: `frontend/src/locales/en/common.json`

**Interfaces:**
- Consumes:
  - Updated API accepting bare IPs and CIDRs
- Produces:
  - Improved helper text and placeholders in Add/Edit Network modals

- [ ] **Step 1: Update i18n locale files**

In `frontend/src/locales/vi/common.json`:
- `AddNetworkModal.ipAddressPlaceholder`: `"VD: 192.168.1.1 hoặc 192.168.1.0/24..."`
- `AddNetworkModal.ipAddressHint`: `"Hỗ trợ IP đơn lẻ (tự động nhận /32 hoặc /128) hoặc dải mạng CIDR (/24, /16...)"`
- `EditNetworkModal.ipAddressPlaceholder`: `"VD: 192.168.1.1 hoặc 192.168.1.0/24..."`
- `EditNetworkModal.ipAddressHint`: `"Hỗ trợ IP đơn lẻ (tự động nhận /32 hoặc /128) hoặc dải mạng CIDR (/24, /16...)"`

In `frontend/src/locales/en/common.json`:
- Provide corresponding English translations for placeholders and hints.

- [ ] **Step 2: Update `AddNetworkModal.tsx` and `EditNetworkModal.tsx`**

- Under the IP input field, add helper text displaying `t('ipAddressHint')` in subtle muted text (`text-xs text-text-muted mt-1.5`).
- Ensure no client-side blocking regex prevents bare IPs from being submitted.

- [ ] **Step 3: Verify frontend build / linting**

Run: `npm --prefix frontend run lint`
Expected: PASS with 0 errors

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/(desktop)/admin/network/_components/AddNetworkModal.tsx frontend/src/app/(desktop)/admin/network/_components/EditNetworkModal.tsx frontend/src/locales/vi/common.json frontend/src/locales/en/common.json
git commit -m "feat(frontend): improve network IP input UX and helper text for bare IPs and CIDRs"
```

---

### Task 4: End-to-End Verification & Verification Summary

**Files:**
- Verify: Full backend test suites and linting

- [ ] **Step 1: Run full backend unit test suite**

Run: `npm --prefix backend test`
Expected: All unit tests PASS

- [ ] **Step 2: Run backend linting**

Run: `npm --prefix backend run lint`
Expected: 0 lint errors

- [ ] **Step 3: Run frontend build check**

Run: `npm --prefix frontend run build`
Expected: Build succeeds without errors
