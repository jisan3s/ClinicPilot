import { test, expect } from "@playwright/test";
import { hours, demoNotice } from "../lib/site/clinic";

test("home loads at phone, tablet and desktop widths", async ({ page }) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of ["/"]) {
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
      await expect(page.getByRole("button", { name: "Log out" })).toHaveCount(
        0,
      );
    }
  }
});

test("home shows the enquiry form, hours and footer notice; embed still works", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo")).toContainText(demoNotice);
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send enquiry" }),
  ).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toContainText(hours);
  await page.goto("/embed");
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
});

test("dashboard routes still require login", async ({ page }) => {
  for (const path of ["/leads", "/leads/example-lead", "/metrics"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator(".mintleaf-site")).toHaveCount(0);
  }
});

test("a synthetic home enquiry reaches the staff dashboard", async ({
  page,
}) => {
  const unique = Date.now();
  const name = `Mintleaf Demo ${unique}`;
  await page.goto("/");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(`mintleaf-${unique}@example.com`);
  await page
    .getByLabel("How can we help?")
    .fill(
      "Synthetic demo enquiry: I would like to book a check-up and cleaning next Saturday.",
    );
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("status")).toContainText("Thank you");
  await page.goto("/login");
  await page.getByLabel("Email").fill("owner@mintleaf.test");
  await page.getByLabel("Password").fill("Demo1234!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await expect(page.getByRole("link", { name })).toBeVisible();
});
