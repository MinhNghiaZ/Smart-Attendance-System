import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Temporary route renders the real component with deterministic result props.
// No login, camera, AI, or database is exercised by this component-level suite.
const route = path.resolve("src/app/checkin-result-review");
const output = path.resolve("../docs/testing/checkin-result-review/mixed");
test.beforeAll(() => {
  if (fs.existsSync(route)) throw new Error(`Refusing to overwrite ${route}`);
  fs.mkdirSync(route);
  const fixture = fs
    .readFileSync("e2e/checkin-result.fixture.tsx", "utf8")
    .replaceAll("../src/", "@/");
  fs.writeFileSync(path.join(route, "page.tsx"), fixture);
  fs.mkdirSync(output, { recursive: true });
});
test.afterAll(() => {
  fs.unlinkSync(path.join(route, "page.tsx"));
  fs.rmdirSync(route);
});

test("student sees close-up guidance and can retry", async ({ page, context }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "vi", domain: "localhost", path: "/" }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/checkin-result-review?case=face-too-close");
  await expect(page.getByTestId("layer-face")).toContainText("Khuôn mặt quá gần, vui lòng lùi lại");
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByTestId("action")).toHaveText("retry");
});

for (const width of [390, 360]) {
  for (const scenario of [
    "all-pass",
    "gps-warning",
    "gps-missing",
    "face-failed",
    "one-pass",
    "pending",
    "late",
    "locked",
    "timeout",
    "skipped",
    "legacy",
  ]) {
    test(`${width}px ${scenario}`, async ({ page, context }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.setViewportSize({ width, height: 844 });
      await context.addCookies([
        { name: "NEXT_LOCALE", value: "vi", domain: "localhost", path: "/" },
      ]);
      await page.goto(`/checkin-result-review?case=${scenario}`);
      await expect(page.locator("h2")).toBeVisible();
      await page.waitForTimeout(2400); // Let entrance animation/confetti finish.
      await page.screenshot({
        path: path.join(output, `${width}-${scenario}.png`),
        fullPage: true,
        style:
          "nextjs-portal, .tsqd-parent-container { visibility: hidden !important; }",
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBeTruthy();
      await expect(
        page.getByRole("link", { name: /lịch sử/i }),
      ).toHaveAttribute("href", "/student/history");
      const retry = page.getByRole("button", { name: /Thử lại/i, exact: true });
      if (["face-failed", "one-pass", "timeout"].includes(scenario)) {
        await retry.click();
        await expect(page.getByTestId("action")).toHaveText("retry");
        if (scenario !== "timeout") {
          await page
            .getByRole("button", { name: "Đăng ký lại khuôn mặt", exact: true })
            .click();
          await expect(page.getByTestId("action")).toHaveText("register");
        }
      } else {
        await expect(retry).toHaveCount(0);
      }
      if (scenario.startsWith("gps-") || scenario === "one-pass") {
        await page.getByRole("button", { name: "Cách bật GPS" }).click();
        await expect(page.getByTestId("action")).toHaveText("gps");
      }
      const counts: Record<string, string> = {
        "all-pass": "3/3",
        late: "3/3",
        "gps-warning": "2/3",
        "gps-missing": "2/3",
        "face-failed": "2/3",
        "one-pass": "1/3",
        pending: "2/3",
        skipped: "1/1",
      };
      await expect(page.getByTestId("verification-count")).toContainText(
        counts[scenario] || "Chưa có chi tiết",
      );
      if (scenario === "one-pass") {
        await expect(page.getByTestId("layer-gps")).toContainText(
          "Vị trí ngoài phạm vi phòng học",
        );
        await expect(page.getByTestId("layer-face")).toContainText(
          "Khuôn mặt không khớp",
        );
      }
      if (scenario === "gps-missing")
        await expect(page.getByTestId("layer-gps")).toContainText(
          "Thiếu tọa độ GPS",
        );
      if (scenario === "pending")
        await expect(page.getByRole("heading", { level: 2 })).toHaveText(
          "Chờ xác nhận khuôn mặt",
        );
      if (scenario === "legacy")
        await expect(page.getByTestId("layer-face")).toContainText(
          "Chưa có kết quả",
        );
      // The result component itself must not produce a transient toast.
      await expect(page.locator('[role="status"]')).toHaveCount(1);
      const measurements = await page
        .locator("p.truncate")
        .evaluateAll((nodes) =>
          nodes.map((n) => ({
            text: n.textContent,
            visibleWidth: n.clientWidth,
            textWidth: n.scrollWidth,
          })),
        );
      fs.writeFileSync(
        path.join(output, `${width}-${scenario}.json`),
        JSON.stringify(measurements, null, 2),
      );
      expect(errors).toEqual([]);
    });
  }
}

test("inline error persists until explicit action", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addCookies([
    { name: "NEXT_LOCALE", value: "vi", domain: "localhost", path: "/" },
  ]);
  await page.goto("/checkin-result-review?case=inline-error");
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Chưa gửi được yêu cầu điểm danh" }),
  ).toContainText("Chưa gửi được yêu cầu điểm danh");
  await page.waitForTimeout(6500);
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Chưa gửi được yêu cầu điểm danh" }),
  ).toBeVisible();
  await page.screenshot({
    path: path.join(output, "390-inline-error.png"),
    fullPage: true,
    style:
      "nextjs-portal, .tsqd-parent-container { visibility: hidden !important; }",
  });
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByTestId("action")).toHaveText("retry");
});
