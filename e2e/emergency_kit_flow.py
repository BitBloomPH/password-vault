"""Browser check of the emergency kit (print sheet and image), dummy data only."""
import os
import struct
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'e2e', 'output')  # screenshots and saved files; git-ignored
os.makedirs(OUT, exist_ok=True)
ENGINE = os.environ.get('ENGINE', 'chromium')
URL = 'http://localhost:5173'
PW = 'dummy emergency kit password'
NEW_PW = 'dummy password after the kit'
results = []

# window.print() would open a dialog headless browsers cannot handle: count calls instead.
COUNT_PRINTS = 'window.__prints = 0; window.print = () => { window.__prints += 1 };'


def check(name, fn):
    try:
        fn()
        results.append(('PASS', name))
    except Exception as e:  # noqa: BLE001
        results.append(('FAIL', f'{name}: {str(e).splitlines()[0][:200]}'))


def grouped(key):
    return ' '.join(key[i:i + 4] for i in range(0, len(key), 4))


with sync_playwright() as p:
    browser = getattr(p, ENGINE).launch(headless=True)
    errors = []
    # Desktop-size context so "Save as image" downloads (the share sheet path is covered by share_flow).
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True)
    ctx.add_init_script(COUNT_PRINTS)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    sheet = page.locator('.emergency-kit-print')
    state = {}

    def kit_offered_at_setup():
        page.goto(f'{URL}/setup')
        page.wait_for_load_state('networkidle')
        page.get_by_role('button', name='Create a new vault').click()
        pw = page.locator('input[type=password]')
        pw.nth(0).fill(PW)
        pw.nth(1).fill(PW)
        page.get_by_role('button', name='Next').click()
        state['key'] = page.locator('div.font-mono').inner_text().strip()
        expect(page.get_by_text('Emergency kit', exact=True)).to_be_visible()
        expect(sheet).to_be_hidden()  # print-only on screen
        expect(sheet.locator('.key')).to_have_text(grouped(state['key']))
        assert sheet.locator('svg.qr path').get_attribute('d').count('h1v1h-1z') > 200, 'QR code looks empty'
    check('setup step 2 offers the kit; print sheet holds the grouped key and a QR code', kit_offered_at_setup)

    def print_shows_only_kit():
        page.get_by_role('button', name='Print / Save as PDF').click()
        assert page.evaluate('window.__prints') == 1, 'print was not requested'
        page.emulate_media(media='print')
        expect(sheet).to_be_visible()
        expect(page.locator('#app')).to_be_hidden()
        page.screenshot(path=os.path.join(OUT, f'{ENGINE}-60-kit-print.png'), full_page=True)
        page.emulate_media(media='screen')
        expect(page.locator('#app')).to_be_visible()
    check('Print opens the print sheet; printing shows only the kit', print_shows_only_kit)

    def image_saved():
        with page.expect_download() as info:
            page.get_by_role('button', name='Save as image').click()
        download = info.value
        assert download.suggested_filename.startswith('local-vault-emergency-kit-'), download.suggested_filename
        assert download.suggested_filename.endswith('.png')
        path = os.path.join(OUT, f'{ENGINE}-61-kit.png')
        download.save_as(path)
        with open(path, 'rb') as f:
            head = f.read(24)
        assert head[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
        width, height = struct.unpack('>II', head[16:24])
        assert width == 1080 and height > 1200, (width, height)
        expect(page.get_by_text('Saved local-vault-emergency-kit-')).to_be_visible()
    check('Save as image gives a dated PNG of the kit', image_saved)

    def sheet_gone_after_setup():
        page.get_by_role('button', name="I've saved it, next").click()
        expect(sheet).to_have_count(0)  # key no longer in the page
        page.locator('#confirm-recovery-key').fill(state['key'])
        page.get_by_role('button', name='Create vault').click()
        page.wait_for_url('**/vault', timeout=20000)
        expect(sheet).to_have_count(0)
    check('the kit (and the key) leave the page once setup moves on', sheet_gone_after_setup)

    def kit_after_check():
        page.get_by_role('button', name='Settings').click()
        page.get_by_role('button', name='Check key').click()
        page.get_by_label('Recovery key', exact=True).fill(grouped(state['key']))  # as printed
        page.get_by_role('button', name='Check key').click()
        expect(page.get_by_text('Recovery key confirmed.')).to_be_visible(timeout=10000)
        expect(sheet.locator('.key')).to_have_text(grouped(state['key']))
        page.get_by_role('button', name='Done').click()
        expect(sheet).to_have_count(0)
    check('Check key accepts the grouped key and offers a kit; Done removes it', kit_after_check)

    def grouped_key_recovers():
        page.get_by_role('button', name='Lock').click()
        page.wait_for_url('**/unlock')
        page.get_by_role('button', name='Recovery key').click()
        page.get_by_placeholder('Paste recovery key').fill(grouped(state['key']))
        pw = page.locator('input[type=password]')
        pw.nth(0).fill(NEW_PW)
        pw.nth(1).fill(NEW_PW)
        page.get_by_role('button', name='Recover and reset password').click()
        page.wait_for_url('**/vault', timeout=20000)
    check('a key typed in groups, as printed, recovers the vault', grouped_key_recovers)

    ctx.close()
    browser.close()

for status, name in results:
    print(f'{status}  {name}')
print('CONSOLE ERRORS:', errors or 'none')
sys.exit(1 if any(s == 'FAIL' for s, _ in results) else 0)
