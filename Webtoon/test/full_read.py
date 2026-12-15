from preview import *
if __name__=="__main__":
 import hashlib
 raw=json.loads((folder/'www'/'catalog.json').read_text('utf8'))
 assert len(raw["characters"])==261 and sum(1 for c in raw["characters"] if len(c.get("original",[]))==8)==261
 assert len({c['plan']['no'] for c in raw["characters"] if "plan" in c})==50
 assert not any('}}' in str(c.get('original')) or '{{' in str(c.get('original')) for c in raw['characters'])
 srv,url=server()
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(headless=True,executable_path=edge)
   for w,h in ((412,892),(900,1150)):
    p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True)
    p.set_default_timeout(10000)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url)
    p.locator('#tabs [data-key="characters"]').click()
    p.locator('.bgrid .heroCard').nth(2).click()
    assert '곶감' in p.inner_text('#main')
    p.locator('.btext summary').click()
    assert p.locator('.btext p').count()==8
    p.wait_for_timeout(150)
    snap(p,'oswin-'+str(w))
    for ep in raw['episodes']:
     eid=ep['id']
     p.evaluate('(id)=>Book.openEpisode(id,0)',eid)
     p.wait_for_timeout(310)
     assert p.locator('.rr-cut').count()==50
     res=p.evaluate("""async () => {
      const frames=[...document.querySelectorAll('.rr-frame')], bad=[],missing=[];
      const delay=t=>new Promise(r=>setTimeout(r,t));
      let peak=0;
      for(let [i,frame] of frames.entries()){
       frame.scrollIntoView({block:'center',behavior:'instant'});
       await delay(35);
       for(let j=0;j<26&&!frame.querySelector('img')?.naturalWidth;j++)await delay(60);
       const im=frame.querySelector('img');
       if(!im?.naturalWidth)missing.push(i+1);
       const r=frame.getBoundingClientRect();
       for(const el of frame.closest('.rr-cut').querySelectorAll('.rr-words')){
        const s=el.getBoundingClientRect();
        if(s.left <r.left-2 || s.right>r.right+2)bad.push([i+1,el.innerText,Math.round(s.left-r.left),Math.round(s.right-r.right)]);
       }
       peak=Math.max(peak,document.querySelectorAll('.rr-img').length);
      }
      return {bad, missing, peak}
     }""")
     print(w,eid,res,flush=True)
     p.evaluate("document.querySelectorAll('.rr-frame')[49].scrollIntoView({block:'start'})")
     p.wait_for_timeout(500)
     snap(p,'end-'+eid+'-'+str(w))
     p.evaluate('Book.go("home")')
     assert not res['missing'] and res['peak']<20 and not res['bad'],res
    assert not errors,errors
    p.close()
   b.close()
 finally:srv.shutdown()
