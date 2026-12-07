"""Browser check of clearing copied passwords from the clipboard, dummy data only."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENGINE = os.environ.get('ENGINE', 'chromium')
URL = 'http://localhost:5173'
PW = 'dummy clipboard master password'
SECRET = 'dummy-entry-secret-123'
results = []

# Stand-in clipboard with Safari's rule: writes only succeed while a real user event is
# being handled. (navigator.userActivation would not do: it lasts ~5 s of real time,
# and the fake clock skips 30 s instantly.)
IOS_LIKE_CLIPBOARD = """
window.__writes = [];
Object.defineProperty(navigator, 'clipboard', { value: {
  writeText(text) {
    if (!window.event || !window.event.isTrusted) {
      return Promise.reject(new DOMException('No user gesture', 'NotAllowedError'));
    }
    window.__writes.push(text);
    return Promise.resolve();
  },
}});
"""


def check(name, fn):
    try:
        fn()
        results.append(('PASS', name))
    except Exception as e:  # noqa: BLE001
        results.append(('FAIL', f'{name}: {str(e).splitlines()[0][:200]}'))


def open_vault_with_entry(page):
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
    page.get_by_role('button', name='+ Add').click()
    page.get_by_placeholder('e.g. GitHub').fill('Dummy entry')
    page.locator('form input[required]:not([placeholder])').fill(SECRET)
    page.get_by_role('button', name='Add password').click()
    expect(page.get_by_role('heading', name='Dummy entry')).to_be_visible()


def unlock(page):
    page.get_by_placeholder('Master password').fill(PW)
    page.get_by_role('button', name='Unlock').click()
    page.wait_for_url('**/vault', timeout=20000)


with sync_playwright() as p:
    browser = getattr(p, ENGINE).launch(headless=True)
    errors = []

    def watch(page):
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))

    # Part 1: the real clipboard, readable in Chromium only.
    if ENGINE == 'chromium':
        ctx = browser.new_context(viewport={'width': 390, 'height': 844})
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=URL)
        page = ctx.new_page()
        watch(page)
        page.clock.install()
        read = lambda: page.evaluate('navigator.clipboard.readText()')  # noqa: E731
        copy_button = page.get_by_role('button', name='Copy', exact=True)

        def cleared_after_30s():
            open_vault_with_entry(page)
            copy_button.click()
            assert read() == SECRET, 'copy did not reach the clipboard'
            page.clock.fast_forward(25_000)
            assert read() == SECRET, 'cleared too early'
            page.clock.fast_forward(6_000)
            page.wait_for_function('navigator.clipboard.readText().then((t) => t === "")', timeout=5000)
        check('real clipboard: copied password is gone 30 s later', cleared_after_30s)

        def lock_clears():
            copy_button.click()
            assert read() == SECRET
            page.get_by_role('button', name='Lock').click()
            page.wait_for_url('**/unlock')
            assert read() == '', 'Lock left the password on the clipboard'
        check('real clipboard: Lock clears it at once', lock_clears)
        ctx.close()

    # Part 2: iPhone-style clipboard that refuses writes without a tap.
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    ctx.add_init_script(IOS_LIKE_CLIPBOARD)
    page = ctx.new_page()
    watch(page)
    page.clock.install()
    writes = lambda: page.evaluate('window.__writes')  # noqa: E731

    def timer_refused_tap_clears():
        open_vault_with_entry(page)
        page.get_by_role('button', name='Copy', exact=True).tap()
        assert writes() == [SECRET], writes()
        page.clock.fast_forward(31_000)  # the timer's clear has no tap: refused
        assert writes() == [SECRET], f'timer write should be refused here: {writes()}'
        page.get_by_role('heading', name='Passwords').tap()  # any tap in the app
        page.wait_for_function('window.__writes.length === 2', timeout=5000)
        assert writes() == [SECRET, ''], writes()
    check('iPhone-style: refused 30 s clear happens on the next tap', timer_refused_tap_clears)

    def lock_tap_clears():
        page.get_by_role('button', name='Copy', exact=True).tap()
        page.get_by_role('button', name='Lock').tap()
        page.wait_for_url('**/unlock')
        assert writes()[-2:] == [SECRET, ''], writes()
    check('iPhone-style: tapping Lock clears it', lock_tap_clears)

    def nothing_copied_nothing_cleared():
        unlock(page)
        before = len(writes())
        page.clock.fast_forward(120_000)
        page.get_by_role('heading', name='Passwords').tap()
        assert len(writes()) == before, 'cleared the clipboard although nothing was copied'
    check('iPhone-style: nothing copied means the clipboard is left alone', nothing_copied_nothing_cleared)

    ctx.close()
    browser.close()

for status, name in results:
    print(f'{status}  {name}')
print('CONSOLE ERRORS:', errors or 'none')
sys.exit(1 if any(s == 'FAIL' for s, _ in results) else 0)
