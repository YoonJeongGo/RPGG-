"""안드로이드나 브라우저의 실제 평가 내보내기와 PC 장면 이동을 격리 DB로 확인한다."""
from preview import *
from unittest.mock import patch
sys.path.insert(0,str(folder.parent/'app'))
import verify_feedback as test
from pathlib import Path
def verify(src):
 payload=json.loads(src.read_text('utf8'))
 sample=payload['reviews'][0]
 case=test.IntegrationTests()
 case.setUp()
 try:
  with patch.object(test.studio,'ROOT',folder.parent),sync_playwright() as pw:
   b=pw.chromium.launch(headless=True,executable_path=edge)
   page=b.new_page(viewport={'width':1480,'height':940})
   page.set_default_timeout(8500)
   page.goto(case.base)
   page.wait_for_function('S.chars.length === 2')
   page.locator('#feedbackLaunch').click()
   page.locator('#fb-file').set_input_files(str(src))
   page.locator('#fb-confirm').wait_for()
   page.locator('#fb-submit').click()
   page.locator('.fb-row').first.wait_for()
   assert sample['memo'] in page.locator('#fb-detail').inner_text()
   with page.expect_popup() as win:
    page.locator('.fb-links a').first.click()
   reader=win.value
   reader.wait_for_selector('.rr-cut .rr-img')
   reader.wait_for_timeout(570)
   info=reader.evaluate('''()=>({active:Reader.active(),id:Book.episode(new URLSearchParams(location.search).get("episode")).panels[0].id, loaded:[...document.querySelectorAll(".rr-img")].some(a=>a.naturalWidth>0)})''')
   assert info['active'] and info['loaded'] and info['id']==sample['panelId'],info
   snap(reader,'pc-mobile-link')
   print('PASS',src.name,info)
   b.close()
  case.tearDown()
 finally:case.doCleanups()
if __name__=='__main__':
 verify(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else folder/'test'/'journey-412-reviews.json')
