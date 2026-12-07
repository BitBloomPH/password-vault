"""Browser check of changing the master password from Settings, dummy data only."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'e2e', 'output')  # screenshots; git-ignored
os.makedirs(OUT, exist_ok=True)
ENGINE = os.environ.get('ENGINE', 'chromium')
URL = 'http://localhost:5173'
OLD_PW = 'dummy old master password'
NEW_PW = 'dummy new master password'
ENTRY_TITLE = 'Dummy entry'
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
    pw.nth(0).fill(OLD_PW)
    pw.nth(1).fill(OLD_PW)
    page.get_by_role('button', name='Next').click()
    key = page.locator('div.font-mono').inner_text().strip()
    page.get_by_role('button', name="I've saved it, next").click()
    page.locator('#confirm-recovery-key').fill(key)
    page.get_by_role('button', name='Create vault').click()
    page.wait_for_url('**/vault', timeout=20000)
    # One entry, to prove data survives the change.
    page.get_by_role('button', name='+ Add').click()
    page.get_by_placeholder('e.g. GitHub').fill(ENTRY_TITLE)
    # Name and Password are required; the entry's password is the only empty required field left.
    page.locator('form input[required]:not([placeholder])').fill('dummy-entry-secret')
    page.get_by_role('button', name='Add password').click()
    expect(page.get_by_role('heading', name=ENTRY_TITLE)).to_be_visible()


def unlock(page, password):
    page.get_by_placeholder('Master password').fill(password)
    page.get_by_role('button', name='Unlock').click()


with sync_playwright() as p:
    browser = getattr(p, ENGINE).launch(headless=True)
    errors = []
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))

    current = page.get_by_label('Current master password')
    new = page.get_by_label('New master password', exact=True)
    confirm = page.get_by_label('Confirm new master password')
    submit = page.get_by_role('button', name='Change password')

    def settings_opens():
        create_vault(page)
        page.get_by_role('button', name='Settings').click()
        expect(current).to_be_visible()
        expect(current).to_have_attribute('type', 'password')
        shot(page, '20-change-password')
    check('Settings opens the change-password form (fields masked)', settings_opens)

    def short_and_mismatch_rejected():
        current.fill(OLD_PW)
        new.fill('too short')
        confirm.fill('something else')
        submit.click()
        expect(page.get_by_text('Use a master password of at least 12 characters.')).to_be_visible()
        expect(page.get_by_text('The passwords do not match.')).to_be_visible()
    check('short new password and mismatch are flagged before submitting', short_and_mismatch_rejected)

    def wrong_current_rejected():
        current.fill('not the current password')
        new.fill(NEW_PW)
        confirm.fill(NEW_PW)
        submit.click()
        expect(page.get_by_text('Incorrect master password.')).to_be_visible()
        expect(current).to_be_visible()  # form stays open
    check('wrong current password is refused, form stays open', wrong_current_rejected)

    def cancel_clears():
        page.get_by_role('button', name='Cancel').click()
        expect(current).to_have_count(0)
        page.get_by_role('button', name='Settings').click()
        expect(current).to_have_value('')
        expect(new).to_have_value('')
    check('Cancel closes the form and clears the fields', cancel_clears)

    def change_succeeds():
        current.fill(OLD_PW)
        new.fill(NEW_PW)
        confirm.fill(NEW_PW)
        submit.click()
        expect(page.get_by_text('Master password changed.')).to_be_visible(timeout=20000)
        expect(current).to_have_count(0)
        expect(page.get_by_role('heading', name=ENTRY_TITLE)).to_be_visible()
        shot(page, '21-password-changed')
    check('correct current password changes it; vault stays open', change_succeeds)

    def old_fails_new_works():
        page.get_by_role('button', name='Lock').click()
        page.wait_for_url('**/unlock')
        unlock(page, OLD_PW)
        expect(page.get_by_text('Incorrect master password.')).to_be_visible(timeout=20000)
        unlock(page, NEW_PW)
        page.wait_for_url('**/vault', timeout=20000)
        expect(page.get_by_role('heading', name=ENTRY_TITLE)).to_be_visible()
    check('after locking: old password refused, new one unlocks with entries intact', old_fails_new_works)

    ctx.close()
    browser.close()

for status, name in results:
    print(f'{status}  {name}')
print('CONSOLE ERRORS:', errors or 'none')
sys.exit(1 if any(s == 'FAIL' for s, _ in results) else 0)
