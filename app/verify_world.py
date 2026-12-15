import verify as test,server as v,lore,json,sys,io,tempfile,zipfile,urllib.error,urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
def ui(addr):
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",headless=True)
        p=browser.new_page(viewport={'width':1480,'height':960},accept_downloads=True)
        p.set_default_timeout(25000)
        errors=[]
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.on('response',lambda r:errors.append(str((r.status,r.url[:150]))) if r.status>=400 else None)
        try:
            p.goto(addr)
            elem=p.locator
            def click(s):elem(s).first.click()
            def btn(a,b):return f'[data-lb="{a}"][data-val="{b}"]'
            def snap(k):p.screenshot(path=str(v.ROOT/'.build'/('world-'+k+'.png')))
            click('#loreLaunch')
            p.wait_for_selector('.lb-card')
            snap('intro')
            elem('.lb-mode').select_option('dev')
            elem('.lb-secret-toggle input').check()
            for page in ['main','region','org','event','personal','sub','quest','clue','manage','world']:
                click(btn('page',page))
                p.wait_for_timeout(160)
                print(page,elem('.lb-card').count(),flush=True)
                if page=='main':
                    assert elem('.lb-card').count()>=11
                    click('.lb-card')
                    p.wait_for_selector('.lb-scene')
                    snap('main')
                elif page=='personal':
                    click('.lb-card[data-val^="personal-"]')
                    assert elem('.lb-scene').count()>=8
                    snap('life')
                elif page=='event':snap('timeline')
            for key in ('map','relation'):
                click(btn('page',key))
                p.wait_for_selector('.lb-atlas canvas')
                p.wait_for_timeout(2300)
                canvas=elem('.lb-atlas canvas').first
                canvas.hover()
                p.mouse.wheel(0,-180)
                p.wait_for_timeout(320)
                snap(key)
                if key=='relation':
                    elem('[data-pick="when"]').select_option('future')
                    elem('[data-pick="direction"]').select_option('one')
                    click('[data-act="reset"]')
                    search=elem('.lb-atlas input[type="search"]').first
                    search.fill('도겸')
                    p.wait_for_timeout(250)
                    click('[data-act="center"][data-v="a412acbd0261"]')
                    click('[data-act="depth"][data-v="1"]')
                    p.wait_for_timeout(700)
                    snap('focus')
                    with p.expect_download() as png: click('[data-act="png"]')
                    with Image.open(png.value.path()) as saved:
                        assert saved.format=='PNG' and saved.width>=800
                        print('PASS filtered graph PNG',saved.size,flush=True)
                    click('[data-act="depth"][data-v="2"]')
                print(key,'canvas',canvas.bounding_box(),flush=True)
            click('[data-lb="exit"]')
            click('[data-id="afb75903fa16"]')
            p.wait_for_selector('[data-lore="profile"]')
            assert elem('[data-lore]').count()==9
            click('[data-lore="profile"]')
            p.wait_for_selector('.lb-tabs')
            snap('profile')
            for t in ('relation','personal','org','promotion','event','quest','voice','clue'):
                click(btn('tab',t))
                p.wait_for_timeout(100)
            click('[data-lb="exit"]')
            click('#tabs button[data-i="4"]')
            p.wait_for_selector('.sheet-tile img')
            p.wait_for_timeout(700)
            snap('combat')
            with p.expect_download() as d:click('[data-action="shot"]')
            with Image.open(d.value.path()) as im:
                print('single panel download',im.size,flush=True)
                assert im.width>280
            click('#exitDetail')
            click('[data-id="a7eb550f51ad"]')
            click('#tabs button[data-i="1"]')
            p.wait_for_selector('.sheet-tile.turn.tile-1 img')
            p.wait_for_function("() => [...document.querySelectorAll('.sheet-tile.turn img')].every(i=>i.naturalWidth>0)")
            snap('turn')
            imgs=[]
            for j in range(2):
                with p.expect_download() as d:elem('.asset:has(.sheet-tile.turn) [data-action="shot"]').nth(j).click()
                with Image.open(d.value.path()) as im:
                    assert im.width>450 and 0.85<im.width/im.height<1.23,im.size
                    imgs.append(im.tobytes())
            assert imgs[0]!=imgs[1]
            print('PASS front and rear T poses export as distinct images',flush=True)
            click('#exitDetail')
            p.set_viewport_size({'width':990,'height':730})
            click('#loreLaunch')
            p.wait_for_selector('.lb-card')
            snap('narrow')
            assert not errors,errors[:8]
        except Exception:
            print('errors',errors[:6],flush=True)
            print(p.locator('body').inner_text()[-540:],flush=True)
            p.screenshot(path=str(v.ROOT/'.build'/'world-failed.png'))
            raise
        finally:browser.close()
    print('PASS world interface, links, atlas, 9 tabs, board download',flush=True)
def data_test():
    send=test.send
    result=send('/api/lore')
    rows=result['records'];people=result['cast']
    print('records',len(rows),'people',len(people),flush=True)
    row=next(r for r in rows if r['type']=='world')
    patch=dict(row,title='변경 검증',secret='PRIVATE_TEST_SECRET',status='확정')
    r=send('/api/lore','POST',patch)['record']
    assert r['rev']==row['rev']+1
    try:send('/api/lore','POST',patch)
    except urllib.error.HTTPError as e:assert e.code==409
    else:raise RuntimeError('stale write accepted')
    assert send('/api/lore/history?id='+row['id'])['history'][0]==row
    fake={people[0]['id']:{'x':31,'y':24}}
    assert send('/api/lore/layout','POST',fake)['ok']
    state=send('/api/lore')
    assert state['layout']==fake
    assert next(a for a in state['records'] if a['id']==r['id'])==r
    pub=send('/api/lore/export?format=json&spoilers=0')
    assert not any(k in str(pub) for k in ('PRIVATE_TEST_SECRET','aView','bView'))
    developer=send('/api/lore/export?format=md&spoilers=1').decode('utf-8-sig')
    assert 'PRIVATE_TEST_SECRET' in developer
    target=next(a for a in people if a['name']=='에다')['id']
    one=send('/api/lore/export?format=json&spoilers=1&character='+target)
    profile=next(r for r in one['records'] if r['id']=='p-'+target)
    direct={profile['org'],profile['region']}
    assert len(one['records'])>=5 and all(target in r['characters']+r.get('researchers',[]) or r['id'] in direct for r in one['records'])
    assert direct<={r['id'] for r in one['records']}
    import re
    assert set(re.findall(r'{{([a-f0-9]{12})}}',json.dumps(one['records'])))<=set(one['people'])
    rev=send('/api/lore','POST',dict(row,rev=r['rev']))['record']
    assert rev['title']==row['title'] and rev['rev']==r['rev']+1
    send('/api/lore/layout','POST',{})
    print('PASS write, conflict, status, history, restore, layout, JSON and MD, public vs secret',flush=True)
def run():
    if len(sys.argv)>1:
        ui(sys.argv[1]);return
    with tempfile.TemporaryDirectory(dir=v.ROOT/'.build') as tmp:
        path=Path(tmp)
        rows=lore.db(v) or v.read_json(v.ROOT/'.build'/'편찬중.json',[])
        assert rows
        for r in rows:r.setdefault('rev',1)
        lore.home=lambda _:path
        v.write_json(path/'records.json',rows)
        srv=test.start()
        try:
            data_test();ui(test.base)
        finally:test.stop(srv)
if __name__=='__main__':run()
