"""Test the published /RL/ app on an isolated local static server."""
import os, sys, threading, shutil
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
os.chdir(sys.argv[1])
server = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = 'http://127.0.0.1:%d' % server.server_port
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),args=['--no-sandbox'])
    for w in [390, 1280]:
        page = browser.new_page(viewport={'width':w,'height':800})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: print(m.text) if m.type=='error' else None)
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        page.goto(origin+'/RL/')
        def press(name):
            page.get_by_role('button',name=name,exact=True).click(timeout=15000)
        press('Load neutralization example into empty vessel')
        press('Apply model')
        expect(page.locator('.row').filter(has_text='NaCl')).to_contain_text('1 mmol')
        press('Pour 10 mL')
        expect(page.locator('.row').filter(has_text='NaCl')).to_contain_text('0.8 mmol')
        press('Undo')
        press('Save on device')
        page.reload()
        press('Restore')
        expect(page.locator('.row').filter(has_text='NaCl')).to_contain_text('1 mmol')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        press('Equations')
        expect(page.locator('.entry')).to_have_count(305)
        page.get_by_label('Equation type').select_option('F')
        expect(page.locator('.entry')).to_have_count(203)
        page.goto(origin+'/RL/?scene=stockroom')
        expect(page.get_by_role('button',name='Add',exact=True)).to_have_count(155)
        page.get_by_label('Search reagents').fill('NaCl(aq)')
        page.get_by_role('button',name='Add',exact=True).first.click()
        expect(page.locator('.row').filter(has_text='NaCl')).to_contain_text('1 mmol')
        assert not errors, errors
        page.close()
    browser.close()
