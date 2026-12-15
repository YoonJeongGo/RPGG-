"""Exercise browser autosave on an isolated copy. No edits to characters or the actual library."""
import json,tempfile
from pathlib import Path
import verify as test,server as v,lore
from playwright.sync_api import sync_playwright
def check(base):
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",headless=True)
        page=browser.new_page(viewport={"width":1410,"height":920})
        page.set_default_timeout(12000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("dialog",lambda dlg:dlg.accept())
        l=page.locator
        def click(query):l(query).first.click()
        def fetch():return next(r for r in lore.db(v) if r['id']=='w01')
        try:
            old=fetch()
            new='한밤의 기록 자동 저장 확인'
            page.goto(base)
            click('#loreLaunch')
            click('.lb-card[data-val="w01"]')
            click('[data-lb="edit"]')
            l('input[data-key="title"]').fill(new)
            page.wait_for_function("() => document.querySelector('#lb-save-state')?.textContent.includes('저장됨')")
            after=fetch()
            assert after['title']==new
            keys={k for k in (set(old)|set(after)) if old.get(k)!=after.get(k)}
            print('Autosave changed fields',keys,flush=True)
            assert keys<={'updated','rev','title','spoiler'}
            page.reload()
            click('#loreLaunch')
            assert new in l('.lb-card[data-val="w01"]').inner_text()
            click('.lb-card[data-val="w01"]')
            click('[data-lb="history"]')
            l('details:has([data-lb="restore"])').first.evaluate('d=>d.open=true')
            click('[data-lb="restore"]')
            page.wait_for_function("() => !document.querySelector('#lb-save-state') || document.querySelector('#lb-save-state').textContent.includes('저장됨')")
            page.wait_for_timeout(1400)
            newstate=fetch()
            assert newstate['title']==old['title'],newstate['title']
            assert not errors,errors
            print('PASS browser edit, automatic save to file, reload, history and restoration')
        except Exception:
            print('errors',errors[:3],flush=True)
            print(page.locator('body').inner_text()[-330:],flush=True)
            raise
        finally:browser.close()
if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=v.ROOT/'.build') as d:
        rows=lore.db(v)
        lore.home=lambda _:Path(d)
        v.write_json(Path(d)/'records.json',rows)
        server=test.start()
        try:check(test.base)
        finally:test.stop(server)
