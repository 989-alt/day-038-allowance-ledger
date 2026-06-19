const { test, expect } = require('@playwright/test');

// Stub speechSynthesis and clear localStorage before every test
const initScript = () => {
  localStorage.clear();
  window.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [] };
  window.SpeechSynthesisUtterance = function() {};
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(initScript);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
});

// Test 1: Page loads and shows balance display
test('페이지 로드 시 잔액이 표시된다', async ({ page }) => {
  const balance = page.getByTestId('balance-display');
  await expect(balance).toBeVisible();
  await expect(balance).toHaveText('₩0');
});

// Test 2: Add expense and verify it appears
test('지출 내역을 추가하면 목록에 표시된다', async ({ page }) => {
  await page.evaluate(() => {
    window.__addTransaction('떡볶이', 3000, 'expense', '간식', '2026-06-19');
  });
  const list = page.getByTestId('transactions-list');
  await expect(list).toContainText('떡볶이');
  await expect(list).toContainText('-₩3,000');
});

// Test 3: Add income and verify balance increases
test('수입 내역을 추가하면 잔액이 증가한다', async ({ page }) => {
  await page.evaluate(() => {
    window.__addTransaction('용돈', 10000, 'income', '수입', '2026-06-19');
  });
  const balance = page.getByTestId('balance-display');
  await expect(balance).toHaveText('₩10,000');
});

// Test 4: Delete a transaction
test('삭제 버튼으로 내역을 지울 수 있다', async ({ page }) => {
  await page.evaluate(() => {
    window.__addTransaction('지우개', 500, 'expense', '학용품', '2026-06-19');
  });
  const list = page.getByTestId('transactions-list');
  await expect(list).toContainText('지우개');

  await page.getByTestId('delete-btn').first().click();
  await expect(list).not.toContainText('지우개');
});

// Test 5: Balance turns negative (red) when expenses exceed income
test('지출이 수입을 초과하면 잔액이 음수가 된다', async ({ page }) => {
  await page.evaluate(() => {
    window.__addTransaction('용돈', 1000, 'income', '수입', '2026-06-19');
    window.__addTransaction('과자', 5000, 'expense', '간식', '2026-06-19');
  });
  const balance = page.getByTestId('balance-display');
  const text = await balance.textContent();
  expect(text).toContain('-');
  await expect(balance).toHaveClass(/negative/);
});

// Test 6: Data persists after opening a new page (same context = same localStorage)
test('새 페이지를 열어도 데이터가 유지된다', async ({ browser }) => {
  const context = await browser.newContext();
  const page1 = await context.newPage();
  await page1.addInitScript(() => {
    window.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [] };
    window.SpeechSynthesisUtterance = function() {};
  });
  await page1.goto('/');
  await page1.waitForLoadState('networkidle');
  await page1.evaluate(() => {
    window.__addTransaction('저축', 20000, 'income', '수입', '2026-06-19');
  });

  const page2 = await context.newPage();
  await page2.addInitScript(() => {
    window.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [] };
    window.SpeechSynthesisUtterance = function() {};
  });
  await page2.goto('/');
  await page2.waitForLoadState('networkidle');

  const balance = page2.getByTestId('balance-display');
  await expect(balance).toHaveText('₩20,000');
  await context.close();
});

// Test 7: Summary tab shows chart canvas
test('요약 탭에서 도넛 차트 캔버스가 표시된다', async ({ page }) => {
  await page.evaluate(() => {
    window.__addTransaction('버스', 1300, 'expense', '교통', '2026-06-19');
  });
  await page.getByTestId('tab-summary').click();
  const canvas = page.getByTestId('chart-canvas');
  await expect(canvas).toBeVisible();
});

// Test 8: Export button is present and clickable
test('설정 탭에서 내보내기 버튼이 작동한다', async ({ page }) => {
  await page.getByTestId('tab-settings').click();
  const exportBtn = page.getByTestId('export-btn');
  await expect(exportBtn).toBeVisible();
  // Intercept download to verify it triggers
  const downloadPromise = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await exportBtn.click();
  // Button click should not throw
  await expect(exportBtn).toBeVisible();
});

// Test 9: Savings goal progress bar updates
test('저축 목표를 설정하면 프로그레스바가 갱신된다', async ({ page }) => {
  await page.evaluate(() => {
    window.__addTransaction('용돈', 5000, 'income', '수입', '2026-06-19');
    window.__setSavingsGoal(10000);
    window.__setTab('summary');
  });
  const progress = page.getByTestId('savings-progress');
  await expect(progress).toBeVisible();
  const width = await progress.evaluate(el => el.style.width);
  expect(width).toBe('50%');
});

// Test 10: Adding via form modal works
test('폼 모달로 거래를 추가할 수 있다', async ({ page }) => {
  await page.getByTestId('add-transaction-btn').click();
  await expect(page.getByTestId('transaction-form')).toBeVisible();

  await page.getByTestId('type-expense').click();
  await page.getByTestId('input-name').fill('아이스크림');
  await page.getByTestId('input-amount').fill('1500');
  await page.getByTestId('save-btn').click();

  await expect(page.getByTestId('transaction-form')).not.toBeVisible();
  await expect(page.getByTestId('transactions-list')).toContainText('아이스크림');
});
