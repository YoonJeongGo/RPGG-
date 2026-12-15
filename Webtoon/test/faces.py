from preview import *
srv,url=server()
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path=edge)
  p=b.new_page(viewport={'width':980,'height':990})
  p.set_default_timeout(12000)
  p.goto(url);p.wait_for_selector('.heroCard')
  p.locator('#tabs [data-key="characters"]').click()
  p.locator('[data-book="group"][data-key="all"]').click()
  p.add_style_tag(content=""".bgrid{grid-template-columns:repeat(10,1fr)!important;gap:6px!important} .heroCard strong{font-size:12px!important} .bsection{padding:0!important} #tabs,.bar,.bguide,.bfilters,.ginput,.doneMark{display:none!important} #main, #library{padding:0!important;max-width:none!important}""")
  p.evaluate("""async()=>{await Promise.all(Array.from(document.images,i=>{i.loading='eager';return i.decode()}))}""")
  p.wait_for_timeout(500)
  p.locator('.bgrid').screenshot(path=str(folder/'test'/'allcards.png'))
  b.close()
finally:srv.shutdown()
