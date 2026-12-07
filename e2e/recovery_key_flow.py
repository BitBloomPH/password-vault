"""Browser check of the periodic recovery key check and "Create new key", dummy data only."""
import os
import sys
from datetime import datetime, timedelta
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'e2e', 'output')  # screenshots; git-ignored
os.makedirs(OUT, exist_ok=True)
ENGINE = os.environ.get('ENGINE', 'chromium')
URL = 'http://localhost:5173'
PW = 'dummy recovery check password'
NEW_PW = 'dummy password after recovery'
BANNER = 'Time to check your recovery key'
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
    return key


def unlock(page):
    page.get_by_placeholder('Master password').fill(PW)
    page.get_by_role('button', name='Unlock').click()
    page.wait_for_url('**/vault', timeout=20000)


def jump_and_reopen(page, days):
    """Moves the page clock forward `days` and reopens the app (which locks it)."""
    now = datetime.fromtimestamp(page.evaluate('Date.now()') / 1000)
    page.clock.set_system_time(now + timedelta(days=days))
    page.reload()
    page.wait_for_url('**/unlock*', timeout=10000)
    unlock(page)


def altered(key):
    return key[:-1] + ('A' if key[-1] != 'A' else 'B')


with sync_playwright() as p:
    browser = getattr(p, ENGINE).launch(headless=True)
    errors = []
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.clock.install()
    state = {}
    banner = page.get_by_text(BANNER)

    def fresh_vault_no_reminder():
        state['key1'] = create_vault(page)
        expect(page.get_by_role('heading', name='Passwords')).to_be_visible()
        expect(banner).to_have_count(0)
        page.get_by_role('button', name='Settings').click()
        expect(page.get_by_text('Last confirmed')).to_be_visible()
        shot(page, '40-settings-recovery-key')
        page.get_by_role('button', name='Settings').click()
    check('new vault: no reminder; Settings shows when the key was last confirmed', fresh_vault_no_reminder)

    def reminder_after_90_days():
        jump_and_reopen(page, 91)
        expect(banner).to_be_visible()
        shot(page, '41-recovery-reminder')
    check('91 days later the reminder appears after unlocking', reminder_after_90_days)

    def remind_later():
        page.get_by_role('button', name='Remind me later').click()
        expect(banner).to_have_count(0)
        jump_and_reopen(page, 3)
        expect(page.get_by_role('heading', name='Passwords')).to_be_visible()
        expect(banner).to_have_count(0)
        jump_and_reopen(page, 5)
        expect(banner).to_be_visible()
    check('"Remind me later" hides it for a week, then it returns', remind_later)

    def check_key():
        page.get_by_role('button', name='Check now').click()
        field = page.get_by_label('Recovery key', exact=True)
        field.fill(altered(state['key1']))
        page.get_by_role('button', name='Check key').click()
        expect(page.get_by_text('That is not the recovery key for this vault.')).to_be_visible(timeout=10000)
        field.fill(state['key1'])
        page.get_by_role('button', name='Check key').click()
        expect(page.get_by_text('Recovery key confirmed.')).to_be_visible(timeout=10000)
        expect(page.get_by_role('button', name='Save as image')).to_be_visible()  # kit offered
        page.get_by_role('button', name='Done').click()
        expect(banner).to_have_count(0)
    check('Check now: wrong key refused, right key confirmed and the reminder goes', check_key)

    def create_new_key():
        page.get_by_role('button', name='Settings').click()
        page.get_by_role('button', name='Create new key').click()
        state['key2'] = page.get_by_test_id('new-recovery-key').inner_text().strip()
        assert len(state['key2']) >= 40 and state['key2'] != state['key1']
        shot(page, '42-new-recovery-key')
        page.get_by_role('button', name="I've saved it, next").click()
        page.get_by_label('New recovery key').fill(altered(state['key2']))
        page.get_by_label('Master password').fill(PW)
        page.get_by_role('button', name='Replace recovery key').click()
        expect(page.get_by_text("That doesn't match the new recovery key.")).to_be_visible()
        page.get_by_label('New recovery key').fill(state['key2'])
        page.get_by_label('Master password').fill('not the master password')
        page.get_by_role('button', name='Replace recovery key').click()
        expect(page.get_by_text('Incorrect master password.')).to_be_visible(timeout=20000)
        page.get_by_label('Master password').fill(PW)
        page.get_by_role('button', name='Replace recovery key').click()
        expect(page.get_by_text('New recovery key saved.')).to_be_visible(timeout=20000)
    check('Create new key: mismatch and wrong password refused, then replaced', create_new_key)

    def old_key_dead_new_key_works():
        page.get_by_role('button', name='Lock').click()
        page.wait_for_url('**/unlock')
        page.get_by_role('button', name='Recovery key').click()
        pw = page.locator('input[type=password]')
        page.get_by_placeholder('Paste recovery key').fill(state['key1'])
        pw.nth(0).fill(NEW_PW)
        pw.nth(1).fill(NEW_PW)
        page.get_by_role('button', name='Recover and reset password').click()
        expect(page.get_by_text('Invalid recovery key.')).to_be_visible(timeout=20000)
        page.get_by_placeholder('Paste recovery key').fill(state['key2'])
        pw.nth(0).fill(NEW_PW)
        pw.nth(1).fill(NEW_PW)
        page.get_by_role('button', name='Recover and reset password').click()
        page.wait_for_url('**/vault', timeout=20000)
    check('after locking: the old key is refused, the new key recovers the vault', old_key_dead_new_key_works)

    ctx.close()
    browser.close()

for status, name in results:
    print(f'{status}  {name}')
print('CONSOLE ERRORS:', errors or 'none')
sys.exit(1 if any(s == 'FAIL' for s, _ in results) else 0)
