import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const route = path.resolve('src/app/checkin-camera-review');
const output = path.resolve('../docs/testing/checkin-result-review/camera');
const componentRoot = '@/app/(mobile)/student/checkin/[session_id]/_components';

test.beforeAll(() => {
  if (fs.existsSync(route)) throw new Error(`Refusing to overwrite ${route}`);
  fs.mkdirSync(route);
  fs.mkdirSync(output, { recursive: true });
  // Copy the production component without changing its markup or error handling.
  // Only hardware/ML dependencies are substituted inside this temporary route.
  const source = fs.readFileSync('src/app/(mobile)/student/checkin/[session_id]/_components/FaceVerifyStep.tsx', 'utf8')
    .replaceAll("'../../../_utils/", "'@/app/(mobile)/student/_utils/")
    .replace("'@/app/(mobile)/student/_utils/CameraPolyfill'", "'./camera-mocks'")
    .replace("'@/app/(mobile)/student/_utils/VirtualCameraGuard'", "'./camera-mocks'")
    .replace("'@/lib/api/hooks/useMediaPipeFace'", "'./camera-mocks'")
    .replace("'@/lib/utils/imageCrop'", "'./camera-mocks'")
    .replace("'./CameraErrorState'", `'${componentRoot}/CameraErrorState'`)
    .replace("'./CheckinInlineError'", `'${componentRoot}/CheckinInlineError'`);
  fs.writeFileSync(path.join(route, 'FaceVerifyStep.tsx'), source);
  fs.writeFileSync(path.join(route, 'camera-mocks.ts'), `
import { useCallback } from 'react';
export type FaceStatus = 'good' | 'none' | 'too_close' | 'too_far' | 'not_centered' | 'not_facing_camera';
export type VirtualCameraCheckResult = { isVirtual: boolean; suspiciousDeviceName?: string };
export const checkForVirtualCamera = async () => ({ isVirtual: false });
export const CameraPolyfill = { getUserMedia: async (_constraints: MediaStreamConstraints) => {
  const canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1'; ctx.fillRect(0, 0, 480, 640);
  ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.ellipse(240, 270, 85, 110, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(240, 550, 170, 155, 0, 0, Math.PI * 2); ctx.fill();
  return canvas.captureStream(5);
} };
export function useMediaPipeFace() {
  const detectFace = useCallback((_video: HTMLVideoElement) => ({ faceDetected: true, confidence: 0.99, status: 'good' as FaceStatus, boundingBox: { originX: 140, originY: 160, width: 200, height: 220 } }), []);
  return { detectFace, isModelLoaded: true, modelError: null, modelProgress: 100 };
}
export function cropFaceToSquare(_video: HTMLVideoElement, _box: unknown, _padding?: number) {
  if (new URLSearchParams(location.search).get('case') === 'capture') throw new Error('Simulated image capture failure');
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 100;
  return canvas.toDataURL('image/jpeg');
}
`);
  fs.writeFileSync(path.join(route, 'page.tsx'), `
'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import MobileHeader from '@/components/layout/student/MobileHeader';
import FaceVerifyStep from './FaceVerifyStep';
import SubmittingStep from '${componentRoot}/SubmittingStep';
export default function CameraReview() {
  const t = useTranslations('Student');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    setBusy(true);
    try { const response = await fetch('/__review-submit', { method: 'POST' }); if (!response.ok) throw new Error('Submission failed'); }
    catch { setError(t('checkinInline.submitError')); }
    finally { setBusy(false); }
  }
  return <div className="min-h-dvh bg-[#f0f6ff] flex flex-col pb-6">
    <MobileHeader title="Điểm danh" showBack />
    <div className="flex-1 flex flex-col justify-start"><div className="w-full max-w-md mx-auto">
      {busy ? <SubmittingStep /> : <FaceVerifyStep onVerify={submit} onReset={() => setError(null)} isProcessing={false} submissionError={error} />}
    </div></div>
  </div>;
}
`);
});

test.afterAll(() => {
  for (const file of ['FaceVerifyStep.tsx', 'camera-mocks.ts', 'page.tsx']) fs.unlinkSync(path.join(route, file));
  fs.rmdirSync(route);
});

for (const scenario of ['capture', 'submission']) {
  test(`full camera screen — ${scenario}`, async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'vi', domain: 'localhost', path: '/' }]);
    await page.route('**/__review-submit', route => route.fulfill({ status: 503, body: 'Simulated failure' }));
    await page.goto(`/checkin-camera-review?case=${scenario}`);
    const alert = page.getByRole('alert').filter({ hasText: 'Chưa thể tiếp tục điểm danh' });
    await expect(alert).toBeVisible({ timeout: 25000 });
    await expect(alert).toContainText(scenario === 'submission' ? 'Chưa gửi được yêu cầu' : '');
    await expect(page.locator('video')).toBeVisible();
    await page.waitForTimeout(1500);
    const style = 'nextjs-portal, .tsqd-parent-container { visibility: hidden !important; }';
    await page.screenshot({ path: path.join(output, `${scenario}-full.png`), fullPage: true, style });
    await page.screenshot({ path: path.join(output, `${scenario}-viewport.png`), style });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  });
}
