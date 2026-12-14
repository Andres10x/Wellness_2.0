import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const base = "http://localhost:5191/Wellness_2.0/";
  await page.route("https://mock.supabase.co/**", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.goto(base + "#error=access_denied&error_code=otp_expired");
  await page.getByText(/link expired/).waitFor();
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  const request = page.waitForRequest(
    "https://mock.supabase.co/auth/v1/resend**",
  );
  await page.getByText("Resend confirmation email").click();
  const req = await request;
  assert.equal(new URL(req.url()).searchParams.get("redirect_to"), base);
  assert.equal(req.postDataJSON().type, "signup");
  await page.getByText(/newest email/).waitFor();
} finally {
  await browser.close();
}
