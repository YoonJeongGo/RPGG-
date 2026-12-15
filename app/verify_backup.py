"""Exercise the ZIP download route in a loopback-only test. Never upload archives."""
import tempfile,shutil,zipfile,sys,urllib.request,json
from pathlib import Path
import server as v,verify as test
def verify(url):
    expected={f.relative_to(v.ROOT).as_posix():f.stat().st_size for d in [v.STORE,v.TRASH] if d.is_dir() for f in d.rglob('*') if f.is_file()}
    with tempfile.TemporaryFile(dir=v.ROOT/'.build') as fp:
        with urllib.request.urlopen(url.rstrip('/')+'/api/lore/backup',timeout=480) as resp:
            assert resp.status==200 and resp.headers['Content-Type']=='application/zip'
            shutil.copyfileobj(resp,fp,1024*1024)
            assert fp.tell()==int(resp.headers['Content-Length'])
        with zipfile.ZipFile(fp) as z:
            idx={i.filename:i.file_size for i in z.infolist()}
            assert expected==idx,(len(expected),len(idx),list(expected.keys()-idx.keys())[:3])
            rows=json.loads(z.read("보관함/_세계관/records.json"))
            assert sum(r['type']=='profile' for r in rows)>=261
            assert z.testzip() is None
            print('PASS ZIP members and CRC',len(idx),'bytes',sum(idx.values()),'lore',len(rows),flush=True)
if __name__=='__main__':
    if len(sys.argv)>1:verify(sys.argv[1])
    else:
        srv=test.start()
        try:verify(test.base)
        finally:test.stop(srv)
