import { expect, test, type Page } from "@playwright/test";

const password = process.env.E2E_PASSWORD ?? "";

async function signIn(page: Page, identifier: string) {
  await page.goto("/login");
  await page.getByLabel("Phone number or username").fill(identifier);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("CallOut core flow", () => {
  test("rejects unauthenticated event creation", async ({ request }) => {
    const response = await request.post("/api/events", {
      data: {
        title: "Unauthorized Event",
        slug: "unauthorized-event",
        startsAt: "2030-01-01T20:00:00.000Z",
      },
    });

    expect(response.status()).toBe(401);
  });

  test("signs in on the first submit without a second click", async ({ page }) => {
    test.skip(!password, "Set E2E_PASSWORD to run authenticated tests");
    await signIn(page, "9810000010");

    // A single submit must authenticate and redirect straight to the role home.
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByText("Invalid phone number, username, or password.")).toHaveCount(0);
    await page.goto("/artist");
    await expect(page.getByRole("heading", { name: "Find your next battle." })).toBeVisible();
  });

  test("organizer can create an event and category", async ({ page }) => {
    test.skip(!password, "Set E2E_PASSWORD to run authenticated tests");
    await signIn(page, "9810000001");
    await page.goto("/organizer");

    const suffix = Date.now().toString();
    await page.getByPlaceholder("Event title").fill(`E2E Battle ${suffix}`);
    await page.getByPlaceholder("event-slug").fill(`e2e-battle-${suffix}`);
    await page.getByPlaceholder("Venue").fill("E2E Warehouse");
    await page.getByPlaceholder("City").fill("Test City");
    await page.locator('input[name="startsAt"]').fill("2030-01-01T20:00");
    await page.getByRole("button", { name: "Create event" }).click();

    await expect(page.getByRole("heading", { name: `E2E Battle ${suffix}` })).toBeVisible();
    await page.locator('input[name="name"]').fill("1v1 Popping");
    await page.getByRole("button", { name: "Add category" }).click();
    await expect(page.getByText("1v1 Popping")).toBeVisible();
  });

  test("artist can sign up without a phone, sign in by username, and edit phone", async ({ page }) => {
    test.skip(!password, "Set E2E_PASSWORD to run authenticated tests");
    const username = `e2e_${Date.now().toString().slice(-8)}`;

    await page.goto("/signup");
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Account created. Welcome to the circle.")).toBeVisible();

    await page.goto("/login");
    await signIn(page, username);
    await expect(page).toHaveURL(/\/artist/);

    await page.getByRole("button", { name: "Add phone number" }).click();
    await page.getByLabel("10-digit mobile number").fill("9810000099");
    await page.getByRole("button", { name: "Save phone number" }).click();
    await expect(page.getByText("Phone number updated.")).toBeVisible();

    await page.getByRole("button", { name: "Edit phone number" }).click();
    await page.getByLabel("10-digit mobile number").fill("");
    await page.getByRole("button", { name: "Save phone number" }).click();
    await expect(page.getByText("Phone number removed.")).toBeVisible();
  });

  test("artist can access the artist space but not organizer routes", async ({ page }) => {
    test.skip(!password, "Set E2E_PASSWORD to run authenticated tests");
    await signIn(page, "9810000010");
    await page.goto("/artist");
    await expect(page.getByRole("heading", { name: "Find your next battle." })).toBeVisible();

    await page.goto("/organizer");
    await expect(page).toHaveURL(/\/login/);
  });
});
