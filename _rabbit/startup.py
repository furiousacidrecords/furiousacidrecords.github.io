from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
import threading, time, shutil, os

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def translate_path(self,path):
        return super().translate_path(path.replace('/original/', '/RL/').replace('/RL/lab.js?v=stockroom33','/RL/old.js').replace('/RL/index.html?original','/RL/old.html'))
    def guess_type(self,path):
        return 'application/octet-stream' if path.endswith('.gz') else super().guess_type(path)

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('google-chrome'))
    for url in ['index.html','index.html?phone']:
        page=browser.new_page(viewport={'width':390 if '?' in url else 1366,'height':800})
        page.on('pageerror',lambda e:print('pageerror',str(e)[:240]))
        page.on('console',lambda m:print(m.text[:160]) if m.type=='error' or 'Package bytes' in m.text or 'Using original' in m.text else None)
        cdp=page.context.new_cdp_session(page)
        cdp.send('Network.enable')
        cdp.send('Network.emulateNetworkConditions',dict(offline=False,latency=45,downloadThroughput=25000000,uploadThroughput=1000000))
        start=time.monotonic()
        try:
            page.goto('http://127.0.0.1:%d/RL/%s'%(server.server_port,url),timeout=90000)
            page.wait_for_function("typeof titleInset !== 'undefined' && titleInset===19 && !document.querySelector('#lab-loader')",timeout=120000)
            page.wait_for_timeout(9000)
            print('Ready',url,round(time.monotonic()-start,2),flush=True)
            for row in page.evaluate("performance.getEntriesByType('resource').filter(x=>x.transferSize>500000).map(x=>[x.name,x.transferSize,Math.round(x.startTime),Math.round(x.responseEnd)])"):
                print(row,flush=True)
        finally:
            page.screenshot(timeout=10000,path=url.replace('?','-')+'.png')
            page.close()
    browser.close()
