import { expect, test } from "@playwright/test";

const question = "The machine you planned to use is taken. What would you do?";
const choices = [
  ["Wait for it to become available.", /how much time you have/],
  ["Choose another exercise.", /what did we want that exercise to help you do/i],
  ["Continue with my workout and come back later.", /will you still feel fresh enough/],
] as const;

test("the journey offers one private, keyboard-accessible coaching conversation", async ({ page, isMobile }) => {
  const errors: string[] = [];
  // The Vercel analytics script is unavailable on the offline review server.
  await page.route("**/_vercel/insights/script.js", (route) => route.fulfill({ contentType: "application/javascript", body: "" }));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  const journey = page.getByRole("region", { name: "Your Journey with NutriSculpt" });
  const example = journey.getByRole("region", { name: "Experience How I Coach" });
  await expect(journey.locator("ol + section")).toHaveAccessibleName("Experience How I Coach");
  await expect(page.locator("#fitness-journey + section")).toHaveAccessibleName("How We Work With You");
  const group = example.getByRole("group", { name: question });
  const feedback = example.getByRole("status");
  await expect(group.getByRole("radio")).toHaveCount(3);
  await expect(group.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(feedback).toBeEmpty();
  await expect(feedback).toHaveAttribute("aria-live", "polite");
  await expect(feedback).toHaveAttribute("aria-atomic", "true");

  const radios = choices.map(([name]) => group.getByRole("radio", { name, exact: true }));
  await page.locator("#services article").last().getByRole("link").focus();
  await page.keyboard.press("Tab");
  await expect(radios[0]).toBeFocused();
  await expect(radios[0].locator("..")).toHaveCSS("outline-style", "solid");
  const originalURL = page.url();
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" || new URL(request.url()).origin !== new URL(originalURL).origin) {
      requests.push(request.resourceType());
    }
  });

  const keystrokes = [["Space", 0], ["ArrowDown", 1], ["ArrowDown", 2], ["ArrowUp", 1]] as const;
  for (const [key, choice] of keystrokes) {
    await page.keyboard.press(key);
    await expect(radios[choice]).toBeFocused();
    await expect(radios[choice]).toBeChecked();
    await expect(group.getByRole("radio", { checked: true })).toHaveCount(1);
    await expect(feedback).toHaveText(choices[choice][1]);
    await expect(example.getByText(/There isn’t always one right answer/)).toHaveCount(1);
  }
  const thirdLabel = example.getByText(choices[2][0], { exact: true });
  if (isMobile) await thirdLabel.tap();
  else await thirdLabel.click();
  await expect(radios[2]).toBeChecked();
  await expect(feedback).toHaveText(choices[2][1]);
  await expect(feedback).toHaveCount(1);
  await expect(page).toHaveURL(originalURL);
  expect(requests).toEqual([]);
  await page.reload();
  await expect(group.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(feedback).toBeEmpty();
  expect(errors).toEqual([]);
});

test("a choice made before hydration still receives a reply", async ({ page }) => {
  let releaseScripts!: () => void;
  const ready = new Promise<void>((resolve) => { releaseScripts = resolve; });
  await page.route("**/_next/static/chunks/**", async (route) => {
    if (route.request().resourceType() === "script") await ready;
    await route.continue();
  });
  const example = page.getByRole("region", { name: "Experience How I Coach" });
  const radio = example.getByRole("radio", { name: choices[1][0] });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await radio.check();
    await expect(example.getByRole("status")).toBeEmpty();
  } finally {
    releaseScripts();
  }
  await expect(example.getByRole("status")).toHaveText(choices[1][1]);
  await expect(radio).toBeChecked();
});

test("independent training teaches three skills and preserves the homepage enquiry journey", async ({ page }) => {
  const slug = "fitness-education-independence";
  await page.goto("/#services");
  await page.getByRole("link", { name: "Explore Service, Fitness Education & Independent Training" }).click();
  const areas = page.getByRole("region", { name: "I want you to know what to do when I’m not there." });
  await expect(areas.getByRole("heading", { level: 3 })).toHaveText(["Learn", "Understand", "Become independent"]);
  await expect(areas).toContainText(/set up the equipment and check your technique/);
  await expect(areas).toContainText(/how much resistance to use/);
  await expect(areas).toContainText(/track your progress and review your notes/);
  await expect(areas).toContainText(/three to six months.*ongoing one-to-one coaching/);
  await expect(page.getByRole("region", { name: "General nutrition education" })).toContainText(/everyday healthy eating/);
  const action = page.getByRole("region", { name: "Ready to Work Toward Your Goals?" });
  await action.getByRole("link", { name: "Connect to an Expert" }).click();
  await expect(page.getByLabel("Interested Service Category")).toHaveValue(slug);
  const params = new URL(page.url()).searchParams;
  expect(params.get("source")).toBe(`entry:home-service:${slug}`);
  expect(params.get("back")).toBe(`/services/category/${slug}`);
  expect(params.get("serviceReturnTo")).toBe("/#services");
});
