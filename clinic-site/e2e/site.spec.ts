import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { services, hours, faqs } from "../lib/clinic";

const seed = readFileSync(
  "../api/prisma/seed.ts",
  "utf8",
);

test("home, navigation, emergency notice and responsive layouts", async ({
  page,
}) => {
  for (const path of ["/", "/services", "/about", "/contact"]) {
    await page.goto(path);
    await expect(
      page.getByRole("main").getByRole("heading", { level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Dental emergency" }),
    ).toBeVisible();
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      /Mintleaf/,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
  }
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "View services" })
    .click();
  await expect(page).toHaveURL(/\/services$/);
});

test("all services, hours and FAQs match the seed exactly", async ({
  page,
}) => {
  await page.goto("/services");
  for (const service of services) {
    expect(seed).toContain(
      `title: '${service.title}', content: '${service.content}'`,
    );
    const row = page
      .getByRole("article")
      .filter({
        has: page.getByRole("heading", { name: service.title, exact: true }),
      });
    await expect(row).toContainText(service.content);
    await expect(row).toContainText(service.price);
  }
  expect(seed).toContain(hours);
  await expect(page.getByRole("contentinfo")).toContainText(hours);
  for (const faq of faqs) {
    expect(seed).toContain(`title: '${faq.title}', content: '${faq.content}'`);
    await page.getByText(faq.title, { exact: true }).click();
    await expect(page.getByText(faq.content, { exact: true })).toBeVisible();
  }
});

test("contact embeds ClinicPilot and ignores untrusted resize messages", async ({
  page,
}) => {
  await page.goto("/contact");
  const frame = page.getByTitle("Mintleaf Dental enquiry form", {
    exact: true,
  });
  const base = (
    process.env.NEXT_PUBLIC_CLINICPILOT_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");
  await expect(frame).toHaveAttribute("src", `${base}/embed`);
  await expect(page.getByRole("main")).toContainText(
    "Demo website with fictional clinic and synthetic data. Do not enter real personal or medical information.",
  );
  const before = await frame.evaluate(
    (el) => el.getBoundingClientRect().height,
  );
  await page.evaluate(() =>
    window.postMessage(
      { type: "clinicpilot-height", height: 2222 },
      window.location.origin,
    ),
  );
  expect(await frame.evaluate((el) => el.getBoundingClientRect().height)).toBe(
    before,
  );
});

// Opt-in integration checks require the seeded API (4000) and dashboard (3000).
// AI_MOCK=true / EMAIL_MODE=log are recommended for a local demo.
test("synthetic enquiry reaches the dashboard and embed resizes", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    process.env.CLINICPILOT_INTEGRATION !== "true" ||
      testInfo.project.name !== "desktop",
    "Run with CLINICPILOT_INTEGRATION=true and all three apps running.",
  );
  const base = (
    process.env.NEXT_PUBLIC_CLINICPILOT_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");
  const embedResponse = await request.get(`${base}/embed`);
  expect(embedResponse.headers()["content-security-policy"]).toBe(
    "frame-ancestors 'self' http://localhost:3001",
  );
  expect(embedResponse.headers()["x-frame-options"]).toBeUndefined();
  for (const path of ["/login", "/leads", "/api/auth/logout"]) {
    const res = await request.get(`${base}${path}`, { maxRedirects: 0 });
    expect(res.headers()["content-security-policy"]).toBe(
      "frame-ancestors 'none'",
    );
  }
  await page.goto("/contact");
  const frame = page.frameLocator("iframe");
  const name = `Demo Mintleaf ${Date.now()}`;
  await frame.getByLabel("Your name").fill(name);
  await frame.getByLabel("Email").fill("mintleaf-demo-patient@example.com");
  await frame
    .getByLabel("How can we help?")
    .fill(
      "Synthetic demo enquiry: I would like to book a check-up and cleaning next Saturday.",
    );
  const iframe = page.getByTitle("Mintleaf Dental enquiry form", {
    exact: true,
  });
  await expect
    .poll(async () =>
      iframe.evaluate((el) => el.getBoundingClientRect().height),
    )
    .toBeGreaterThan(380);
  const before = await iframe.evaluate(
    (el) => el.getBoundingClientRect().height,
  );
  await frame.getByRole("button", { name: "Send enquiry" }).click();
  await expect(frame.getByRole("status")).toContainText(
    "We have received your enquiry",
  );
  await expect
    .poll(async () =>
      iframe.evaluate((el) => el.getBoundingClientRect().height),
    )
    .toBeLessThan(before);
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill("owner@mintleaf.test");
  await page.getByLabel("Password").fill("Demo1234!");
  await page.getByRole("button", { name: /log in|sign in/i }).click();
  await expect(page).toHaveURL(/\/leads/);
  await expect(page.getByRole("link", { name })).toBeVisible();
});
