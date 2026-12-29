import { existsSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { toInputs } from "../shared/time.ts";

const DAY = 86_400_000;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

async function add(page: Page, title: string, dueAt: number) {
  const form = page.getByRole("form", { name: "New reminder" });
  const { date, time } = toInputs(dueAt);
  await form.getByLabel("Title").fill(title);
  await form.getByLabel("Date").fill(date);
  await form.getByLabel("Time").fill(time);
  await form.getByRole("button", { name: "Add" }).click();
  await expect(form.getByLabel("Title")).toHaveValue("");
}

const section = (page: Page, name: string) => page.getByRole("region", { name });
const item = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title });

function notifications(title: string): string[] {
  if (!existsSync(".e2e/notifications.log")) return [];
  return readFileSync(".e2e/notifications.log", "utf8")
    .split("\n")
    .filter((line) => line.includes(title));
}

test("a new reminder is listed and survives a reload", async ({ page }) => {
  await add(page, "Renew passport", Date.now() + DAY);
  await expect(section(page, "Upcoming").getByText("Renew passport")).toBeVisible();
  await page.reload();
  await expect(item(page, "Renew passport")).toContainText("Tomorrow");
});

test("a reminder can be edited", async ({ page }) => {
  await add(page, "Call dentist", Date.now() + DAY);
  await page.getByRole("button", { name: "Edit Call dentist" }).click();
  const form = page.getByRole("form", { name: "Edit reminder" });
  await form.getByLabel("Title").fill("Call the vet");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(item(page, "Call the vet")).toBeVisible();
  await expect(item(page, "Call dentist")).toHaveCount(0);
});

test("a reminder can be completed and reopened", async ({ page }) => {
  await add(page, "Buy stamps", Date.now() + DAY);
  await page.getByLabel("Complete Buy stamps").click();
  await expect(section(page, "Completed").getByText("Buy stamps")).toBeVisible();
  await page.getByLabel("Complete Buy stamps").click();
  await expect(section(page, "Upcoming").getByText("Buy stamps")).toBeVisible();
});

test("deleting takes a second click", async ({ page }) => {
  await add(page, "Old errand", Date.now() + DAY);
  await page.getByRole("button", { name: "Delete Old errand" }).click();
  await expect(item(page, "Old errand")).toBeVisible();
  await page.getByRole("button", { name: "Confirm delete Old errand" }).click();
  await expect(item(page, "Old errand")).toHaveCount(0);
});

test("a due reminder sends one notification and shows as overdue", async ({ page }) => {
  await add(page, "--Stretch", Date.now() - 5 * 60_000);
  await expect(item(page, "--Stretch")).toContainText("Overdue");
  await expect.poll(() => notifications("--Stretch").length).toBe(1);
  expect(notifications("--Stretch")[0]).toContain("Missed: was due");
  await page.waitForTimeout(1_000); // several more scheduler ticks
  expect(notifications("--Stretch")).toHaveLength(1);
});
