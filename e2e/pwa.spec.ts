import { expect, test, type Page } from "@playwright/test";

/** Waits until the service worker is active and controls the page. */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
          once: true,
        });
      });
    }
  });
}

test("the web app manifest makes the app installable", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/manifest.webmanifest");

  const response = await request.get(href ?? "");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("manifest+json");

  const manifest = (await response.json()) as {
    name: string;
    start_url: string;
    display: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };
  expect(manifest).toMatchObject({
    name: "Team Budget",
    start_url: "/",
    display: "standalone",
  });

  // Chrome needs a 192px and a 512px icon to offer installation.
  const sizes = manifest.icons.map((icon) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  for (const icon of manifest.icons) {
    const iconResponse = await request.get(icon.src);
    expect(iconResponse.ok(), icon.src).toBe(true);
  }
});

test("the service worker shows an offline page when the network is down", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await page.goto("/bank");

  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await context.setOffline(false);
});

test("the service worker never caches pages or data that can hold user data", async ({
  page,
}) => {
  await page.goto("/");
  await waitForServiceWorker(page);
  // Visit pages and make a client-side data request.
  await page.goto("/bank");
  await page.reload();

  const cachedUrls = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        urls.push(new URL(request.url).pathname);
      }
    }
    return urls;
  });

  expect(cachedUrls).toContain("/offline.html");
  expect(cachedUrls.some((url) => url.startsWith("/assets/"))).toBe(true);
  for (const url of cachedUrls) {
    expect(url).not.toMatch(/\.data$|^\/api\/|^\/$|^\/bank$/);
  }
});
