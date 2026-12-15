from pathlib import Path
import sys,threading,json,functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
folder=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(folder.parent/'.build'/'deps'))
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
def server():
    srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(folder/'www')))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    return srv,'http://127.0.0.1:'+str(srv.server_port)+'/'
def snap(p,n):p.screenshot(path=str(folder/'test'/(n+'.png')))
edge="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
if __name__=='__main__':
 srv,url=server()
 try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,executable_path=edge)
        p=b.new_page(viewport={'width':412,'height':892},is_mobile=True,has_touch=True)
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(7000)
        p.goto(url);p.wait_for_selector('.heroCard');p.wait_for_timeout(500);snap(p,'home')
        p.locator('#tabs [data-key="characters"]').click();p.wait_for_timeout(450);snap(p,'gallery')
        assert p.locator('.bgrid .heroCard').count()==50
        p.locator('[data-book="group"][data-key="all"]').click();assert p.locator('.bgrid .heroCard').count()==261
        p.fill('#query','도겸');assert p.locator('.bgrid .heroCard').count()==1
        p.fill('#query','레나');assert p.locator('.bgrid .heroCard').count()==2
        p.locator('#tabs [data-key="episodes"]').click();p.wait_for_timeout(280);snap(p,'episodes')
        p.locator('#tabs [data-key="home"]').click();p.set_viewport_size({'width':900,'height':1150});p.wait_for_timeout(450);snap(p,'tablet')
        assert not errors,errors
        print('PASS gallery, ID names, 50/261, tablet')
        b.close()
 finally:srv.shutdown()
