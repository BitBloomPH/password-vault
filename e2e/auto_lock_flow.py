"""Browser check of auto-lock with a fake page clock, dummy data only."""
import os
import sys
from datetime import datetime, timedelta
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'e2e', 'output')  # screenshots; git-ignored
os.makedirs(OUT, exist_ok=True)
ENGINE = os.environ.get('ENGINE', 'chromium')
URL = 'http://localhost:5173'
PW = 'dummy auto lock password'
results = []


def check(name, fn):
    try:
        fn()
        results.append(('PASS', name))
    except Exception as e:  # noqa: BLE001
        results.append(('FAIL', f'{name}: {str(e).splitlines()[0][:200]}'))


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, f'{ENGINE}-{name}.png'), full_page=True)


def create_vault(page):
    page.goto(f'{URL}/setup')
    page.wait_for_load_state('networkidle')
    page.get_by_role('button', name='Create a new vault').click()
    pw = page.locator('input[type=password]')
    pw.nth(0).fill(PW)
    pw.nth(1).fill(PW)
    page.get_by_role('button', name='Next').click()
    key = page.locator('div.font-mono').inner_text().strip()
    page.get_by_role('button', name="I've saved it, next").click()
    page.locator('#confirm-recovery-key').fill(key)
    page.get_by_role('button', name='Create vault').click()
    page.wait_for_url('**/vault', timeout=20000)


def unlock(page):
    page.get_by_placeholder('Master password').fill(PW)
    page.get_by_role('button', name='Unlock').click()
    page.wait_for_url('**/vault', timeout=20000)


def minutes(n):
    return int(n * 60_000)


with sync_playwright() as p:
    browser = getattr(p, ENGINE).launch(headless=True)
    errors = []
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    # Fake Date and timers from the first page load, so minutes can pass instantly.
    page.clock.install()

    radio = lambda m: page.get_by_role('radio', name=f'{m} min', exact=True)  # noqa: E731

    def default_is_five():
        create_vault(page)
        page.get_by_role('button', name='Settings').click()
        expect(radio(5)).to_have_attribute('aria-checked', 'true')
        expect(radio(1)).to_have_attribute('aria-checked', 'false')
        shot(page, '30-settings-auto-lock')
        page.get_by_role('button', name='Settings').click()  # close again
    check('Settings shows "Auto-lock after", 5 min by default', default_is_five)

    def activity_keeps_open():
        page.clock.fast_forward(minutes(4))
        page.get_by_placeholder('Search unlocked vault').click()  # a tap counts as activity
        page.clock.fast_forward(minutes(4))
        assert page.url.endswith('/vault'), page.url
    check('a tap resets the countdown (8 min total, 4 since the tap: still open)', activity_keeps_open)

    def idle_locks():
        page.clock.fast_forward(minutes(1.5))  # now 5.5 min since the tap
        page.wait_for_url('**/unlock?locked=auto', timeout=5000)
        expect(page.get_by_text('Locked automatically after 5 minutes without activity.')).to_be_visible()
        shot(page, '31-auto-locked')
    check('5 min without activity locks and explains why', idle_locks)

    def preference_saved():
        unlock(page)
        expect(page.get_by_text('Locked automatically')).to_have_count(0)
        page.get_by_role('button', name='Settings').click()
        radio(1).click()
        expect(radio(1)).to_have_attribute('aria-checked', 'true')
        page.reload()  # reloading drops the key from memory, so unlock again
        page.wait_for_url('**/unlock', timeout=10000)
        unlock(page)
        page.get_by_role('button', name='Settings').click()
        expect(radio(1)).to_have_attribute('aria-checked', 'true')
    check('choosing 1 min is saved across a reload', preference_saved)

    def background_locks_on_return():
        # iOS pauses timers in the background: freeze them, jump the clock 2 minutes,
        # then come back to the foreground. Only the visibility check can catch this.
        now = datetime.fromtimestamp(page.evaluate('Date.now()') / 1000)
        page.clock.pause_at(now + timedelta(seconds=1))
        page.clock.set_system_time(now + timedelta(minutes=2))
        assert page.url.endswith('/vault'), 'locked before returning to the app'
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_url('**/unlock?locked=auto', timeout=5000)
        expect(page.get_by_text('Locked automatically after 1 minute without activity.')).to_be_visible()
    check('returning after 2 min in the background (timers paused) locks at once', background_locks_on_return)

    ctx.close()
    browser.close()

for status, name in results:
    print(f'{status}  {name}')
print('CONSOLE ERRORS:', errors or 'none')
sys.exit(1 if any(s == 'FAIL' for s, _ in results) else 0)
