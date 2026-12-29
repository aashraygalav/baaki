// Uses only temporary browser profiles and fictional ledgers.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(5000);
    const btn = name => page.getByRole('button', { name, exact: true });
    const click = name => btn(name).click();
    const field = name => page.getByLabel(name, { exact: true });
    const see = text => page.getByText(text, { exact: true }).first().waitFor();
    const tab = async name => {
      await field(name).first().click();
      await page.waitForURL('http://127.0.0.1:8081/' + (name === 'Home' ? '' : name.toLowerCase()));
    };
    const home = async () => {
      await page.goto('http://127.0.0.1:8081/');
      await btn('Try the April sample').waitFor();
    };

    await home();
    await click('Try the April sample');
    const assertPace = async (text, color) => {
      await see(text);
      assert.equal(await page.locator('polyline:visible').first().getAttribute('stroke'), color);
    };
    await assertPace('₹40 below pace', '#64E4CC');
    // Exercise two consecutive swipes on the balance, not just the tab buttons.
    const touch = await page.context().newCDPSession(page);
    const swipe = async () => {
      const box = await page.getByText('11', { exact: true }).first().boundingBox();
      for (let step = 0; step <= 8; step++) {
        await touch.send('Input.dispatchTouchEvent', {
          type: step ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: box.x - step * 24, y: box.y + box.height / 2 }],
        });
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe();
    await see('Left for today');
    await swipe();
    await see('Projected shortfall');
    await click('Today overview');
    await see('Left for today');
    await click('Left for today breakdown');
    await see('Unpaid bills through 30 Apr');
    await see('₹299');
    await click('Forecast overview');
    await see('Projected shortfall');
    await see('₹639');
    await click('Budget overview');
    await click('Cash breakdown, ₹1,640 available');
    await see('Reserved for goals');
    await see('₹500');
    await click('Cash breakdown, ₹1,640 available');
    await click('Chai ₹40');
    await assertPace('On pace', '#FFCA69');
    await page.waitForTimeout(370);
    await click('Chai ₹40');
    await assertPace('₹40 above pace', '#FD1B1B');
    await click('Undo');
    await assertPace('On pace', '#FFCA69');
    await click('Undo');
    await see('₹40 below pace');
    console.log('Cash, all three pace colours and undo passed');

    await click('Hide amounts');
    await see('Amounts hidden');
    for (const name of ['Home', 'Budget', 'Insights', 'Planner']) {
      await tab(name);
      assert.doesNotMatch(await page.locator('body').innerText(), /₹[\d,]+/);
    }
    await click('Show amounts');
    const calendarY = async () => (await btn('24 Apr · future date').boundingBox()).y;
    const before = await calendarY();
    await click('Show Recharge on 25 Apr');
    assert.equal(await calendarY(), before, 'Selecting the next bill should keep the dates in place');
    await see('Mark paid');
    await click('Back to today');
    await click('24 Apr · future date');
    await click('Add bill');
    await click('Rent');
    await field('Amount in rupees').fill('250');
    assert.equal(await field('Due date').inputValue(), '2026-04-24');
    await click('Save bill');
    await see('Mark paid');
    await tab('Home');
    await see('₹2,040');
    await tab('Planner');
    await click('Mark paid');
    await click('Confirm payment');
    await tab('Home');
    await see('₹1,790');
    console.log('Privacy, calendar selection, bill creation and payment passed');

    await tab('Budget');
    await click('Study, ₹160 over, move money');
    assert.equal(await field('Amount to move').inputValue(), '160');
    await click('Food · ₹540');
    await click('Confirm move');
    await see('₹380 left');
    await tab('Home');
    await click('View full report');
    await click('Previous day');
    await see('Spent through 19 Apr');
    await click('Categories');
    await see('Category limit');
    await click('Share');
    await btn('Select a spending slice').waitFor();
    await click('View in history');
    await field('Search transactions').fill('Canteen');
    await click('Back');
    await tab('Home');
    console.log('Transfers, report, three charts and history passed');

    await click('Privacy settings');
    await click('Back up now');
    const key = await page.getByText(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){12}$/).textContent();
    const download = page.waitForEvent('download');
    await click('Key saved · Export backup');
    const path = await (await download).path();
    await click('Close');
    await click('Chai ₹40');
    await see('₹1,750');
    await click('Privacy settings');
    const picker = page.waitForEvent('filechooser');
    await click('Restore backup');
    await (await picker).setFiles(path);
    await field('Recovery key').fill(key);
    await click('Preview backup');
    await click('Replace sample');
    await see('Backup restored. Check reminders in Settings.');
    await click('Close');
    await see('₹1,790');
    console.log('Encrypted export, restore and balance check passed');

    await home();
    await page.setViewportSize({width:320,height:640});
    await field('Budget limit').fill('6000');
    await field('Opening balance').fill('6000');
    await click('Continue');
    await field('Food allocation').fill('2000');
    await field('Travel allocation').fill('1000');
    await click('Back');
    await click('Continue');
    assert.equal(await field('Food allocation').inputValue(), '2000');
    await click('Open dashboard');
    await click('Add shortcut');
    await field('Shortcut name').fill('Lassi');
    await field('Amount in rupees').fill('30');
    await click('Save shortcut');
    await click('Lassi ₹30');
    await see('₹5,970');
    await click('Edit');
    assert.equal(await field('Amount in rupees').inputValue(), '30');
    await click('Close');
    await click('Add transaction');
    await click('Add note, date, payment or split');
    await field('Note').fill('Canteen');
    await click('UPI');
    await click('Close');
    await click('Add transaction');
    await field('Amount in rupees').fill('55');
    await click('Save expense');
    await see('₹5,915');
    await page.reload();
    await see('₹5,915');
    for (const name of ['Home','Budget','Insights','Planner']) {
      await tab(name);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth));
      await click('Add transaction');
      await click('Close');
    }
    console.log('Compact onboarding, custom shortcut, persistence and navigation passed');

    const large = await browser.newPage({viewport:{width:320,height:640}, isMobile:true, hasTouch:true});
    large.setDefaultTimeout(4000);
    await large.goto('http://127.0.0.1:8081/');
    await large.getByLabel('Budget limit', {exact:true}).fill('999999.99');
    await large.getByLabel('Opening balance', {exact:true}).fill('999999.99');
    await large.getByRole('button',{name:'Continue'}).click();
    await large.getByRole('button',{name:'Open dashboard'}).click();
    for (const name of ['Home','Budget']) {
      await large.getByLabel(name, {exact:true}).first().click();
      const value = large.getByText('₹9,99,999.99', {exact:true}).filter({visible:true}).first();
      await value.waitFor();
      const size = await value.evaluate(e=>[e.scrollWidth, e.clientWidth]);
      assert.ok(size[0] <= size[1] + 1, name + ' balance truncated at 320px: ' + size);
    }
    await large.close();
    console.log('Full six-digit rupee values and paise visible at 320px');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
