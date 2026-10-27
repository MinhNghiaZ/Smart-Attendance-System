import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const ARTIFACT_DIR = 'C:/Users/Maytinh/.gemini/antigravity/brain/d0ee97c1-0e78-4802-820e-70636abda464';
const GIT_IMG_DIR = 'c:/Users/Maytinh/Desktop/1. HocTap_EIU/Smart-Attendance-System/docs/testing/images';
const SIM_REPORT_PATH = `${ARTIFACT_DIR}/scratch/simulation-results.json`;

fs.mkdirSync(GIT_IMG_DIR, { recursive: true });

async function saveDualScreenshot(page: any, filename: string) {
  const artPath = `${ARTIFACT_DIR}/${filename}`;
  const gitPath = path.join(GIT_IMG_DIR, filename);
  await page.screenshot({ path: artPath, fullPage: true });
  fs.copyFileSync(artPath, gitPath);
}

test.describe('Capture Admin & Lecturer Simulation Screenshots', () => {
  test.setTimeout(120_000);

  test('Capture Admin UI & Lecturer UI for CS_SIM_2026 (600 Students)', async ({ browser }) => {
    const simReport = JSON.parse(fs.readFileSync(SIM_REPORT_PATH, 'utf8'));
    const firstSectionId = simReport.sectionIds[0];

    // ── 1. ADMIN UI SCREENSHOTS ──────────────────────────────────────────────
    const adminContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const adminPage = await adminContext.newPage();

    await adminPage.goto('/login');
    await adminPage.locator('input').first().fill('admin');
    await adminPage.locator('input[type="password"]').fill('SeedPass@2025');
    await adminPage.locator('button[type="submit"]').click();
    await adminPage.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await adminPage.waitForTimeout(3000);

    await saveDualScreenshot(adminPage, 'sim_admin_dashboard.png');

    await adminPage.goto('/admin/classes');
    await adminPage.waitForTimeout(3000);
    await saveDualScreenshot(adminPage, 'sim_admin_classes.png');

    await adminPage.goto(`/admin/classes/${firstSectionId}`);
    await adminPage.waitForTimeout(3500);
    await saveDualScreenshot(adminPage, 'sim_admin_class_detail.png');

    await adminPage.goto('/admin/logs');
    await adminPage.waitForTimeout(3500);
    await saveDualScreenshot(adminPage, 'sim_admin_logs.png');

    await adminContext.close();

    // ── 2. LECTURER UI SCREENSHOTS ───────────────────────────────────────────
    const lecContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const lecPage = await lecContext.newPage();

    await lecPage.goto('/login');
    await lecPage.locator('input').first().fill('lec_nguyen');
    await lecPage.locator('input[type="password"]').fill('SeedPass@2025');
    await lecPage.locator('button[type="submit"]').click();
    await lecPage.waitForURL('**/lecturer/dashboard', { timeout: 15000 });
    await lecPage.waitForTimeout(3000);

    await saveDualScreenshot(lecPage, 'sim_lecturer_dashboard.png');

    await lecPage.goto(`/lecturer/classes/${firstSectionId}`);
    await lecPage.waitForTimeout(4000);
    await saveDualScreenshot(lecPage, 'sim_lecturer_class_all.png');

    // Click through status filter tabs in Lecturer AttendanceTable to capture Late, Absent, and Pending/Failed
    const filterButtons = lecPage.locator('div.bg-surface-bg.rounded-xl button');
    const btnCount = await filterButtons.count();
    if (btnCount >= 3) {
      // Tab 2: Late (Đi trễ)
      await filterButtons.nth(2).click();
      await lecPage.waitForTimeout(1000);
      await saveDualScreenshot(lecPage, 'sim_lecturer_class_late.png');
    }
    if (btnCount >= 4) {
      // Tab 3: Absent (Vắng mặt)
      await filterButtons.nth(3).click();
      await lecPage.waitForTimeout(1000);
      await saveDualScreenshot(lecPage, 'sim_lecturer_class_absent.png');
    }
    if (btnCount >= 6) {
      // Tab 5: Pending / Failed (Chờ xử lý - Lỗi khuôn mặt/khẩu trang/mắt kính/GPS/IP)
      await filterButtons.nth(5).click();
      await lecPage.waitForTimeout(1000);
      await saveDualScreenshot(lecPage, 'sim_lecturer_class_failed.png');
    }

    await lecContext.close();
    expect(fs.existsSync(`${ARTIFACT_DIR}/sim_admin_dashboard.png`)).toBe(true);
    expect(fs.existsSync(`${GIT_IMG_DIR}/sim_lecturer_class_failed.png`)).toBe(true);
  });
});
