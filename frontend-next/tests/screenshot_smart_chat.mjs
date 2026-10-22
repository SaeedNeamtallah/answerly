import { chromium } from '@playwright/test';

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 1. Go to login page
  console.log('Navigating to login...');
  await page.goto('http://127.0.0.1:3001/login');
  await page.waitForLoadState('networkidle');

  // 2. Fill login form
  console.log('Logging in as ownersaeed...');
  await page.fill('input[type="text"], input[name="username"]', 'ownersaeed');
  await page.fill('input[type="password"], input[name="password"]', 'SaeedOwnerSecure2026!');
  await page.click('button[type="submit"]');

  // 3. Wait for redirect
  await page.waitForTimeout(3000);

  // 4. Navigate directly to smart-chat
  console.log('Navigating to /smart-chat...');
  await page.goto('http://127.0.0.1:3001/smart-chat');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(3000);

  // 5. Take screenshot with closed model selector
  await page.screenshot({ path: '../scratch/smart_chat_closed.png', fullPage: false });
  console.log('Saved scratch/smart_chat_closed.png');

  // 6. Click the Model Selector button in header to open dropdown
  const modelButton = page.locator('button:has-text("LLaMA 3.3 70B"), button:has-text("Groq")').first();
  if (await modelButton.count() > 0) {
    await modelButton.click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: '../scratch/smart_chat_opened.png', fullPage: false });
    console.log('Saved scratch/smart_chat_opened.png with dropdown open!');
  } else {
    console.log('Could not find model button locator');
  }

  await browser.close();
}

main().catch(console.error);
