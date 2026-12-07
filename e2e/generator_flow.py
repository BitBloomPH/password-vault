"""Browser check of the password generator and strength hint, dummy data only."""
import os
import re
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'e2e', 'output')  # screenshots; git-ignored
os.makedirs(OUT, exist_ok=True)
ENGINE = os.environ.get('ENGINE', 'chromium')
URL = 'http://localhost:5173'
PW = 'dummy generator master password'
SYMBOL = re.compile(r'[!#$%&*+\-=?@^_]')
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


with sync_playwright() as p:
    browser = getattr(p, ENGINE).launch(headless=True)
    errors = []
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))

    password = page.locator('#entry-password')
    strength = page.get_by_test_id('password-strength')
    length = page.locator('#generator-length')
    symbols = page.get_by_label('Symbols')
    state = {}

    def typed_password_hint():
        create_vault(page)
        page.get_by_role('button', name='+ Add').click()
        page.get_by_placeholder('e.g. GitHub').fill('Dummy site')
        expect(strength).to_have_count(0)
        password.fill('abc')
        expect(strength).to_have_text('Weak: short or repetitive. Try Generate.')
        password.fill('Correct7horse')
        expect(strength).to_have_text('Strong')
    check('typed password: no hint when empty, then weak / strong', typed_password_hint)

    def hidden_until_show():
        expect(password).to_have_attribute('type', 'password')
        page.get_by_role('button', name='Show', exact=True).click()
        expect(password).to_have_attribute('type', 'text')
        page.get_by_role('button', name='Hide', exact=True).click()
        expect(password).to_have_attribute('type', 'password')
    check('password stays masked until Show', hidden_until_show)

    def generate_default():
        page.get_by_role('button', name='Generate').click()
        value = password.input_value()
        assert len(value) == 20, value
        assert SYMBOL.search(value), 'no symbol in default password'
        expect(password).to_have_attribute('type', 'password')
        expect(strength).to_have_text('Strong')
        state['generated'] = value
        shot(page, '50-generator')
    check('Generate: 20 characters with a symbol, still masked, rated strong', generate_default)

    def options_regenerate():
        length.fill('40')
        value = password.input_value()
        assert len(value) == 40 and value != state['generated'], value
        symbols.uncheck()
        value = password.input_value()
        assert len(value) == 40 and not SYMBOL.search(value), value
    check('length slider and Symbols switch make a new password', options_regenerate)

    def typed_value_kept():
        password.fill('my own typed password')
        length.fill('16')
        expect(password).to_have_value('my own typed password')
    check("changing options leaves a typed password alone", typed_value_kept)

    def save_generated_and_edit():
        page.get_by_role('button', name='Generate').click()
        state['saved'] = password.input_value()
        assert len(state['saved']) == 16, state['saved']
        page.get_by_role('button', name='Add password').click()
        expect(page.get_by_role('heading', name='Dummy site')).to_be_visible()
        page.get_by_role('button', name='Show', exact=True).click()  # reveal on the card
        expect(page.locator('article code')).to_have_text(state['saved'])

        page.get_by_role('button', name='Edit').click()
        expect(page.get_by_text('Saving replaces the stored password.')).to_have_count(0)
        expect(password).to_have_attribute('type', 'password')
        page.get_by_role('button', name='Generate').click()
        expect(page.get_by_text('Saving replaces the stored password.')).to_be_visible()
    check('generated password is saved; editing warns before replacing it', save_generated_and_edit)

    ctx.close()
    browser.close()

for status, name in results:
    print(f'{status}  {name}')
print('CONSOLE ERRORS:', errors or 'none')
sys.exit(1 if any(s == 'FAIL' for s, _ in results) else 0)
