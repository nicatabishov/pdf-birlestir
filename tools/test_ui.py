"""Arayüz testi: python test_ui.py <test_merge çıktı klasörü> [adres]"""
import sys, subprocess, pathlib, time
from playwright.sync_api import sync_playwright
import pymupdf
o=pathlib.Path(sys.argv[1]); url=sys.argv[2] if len(sys.argv)>2 else "http://localhost:8899/"
srv=None
if len(sys.argv)<3: srv=subprocess.Popen([sys.executable,"-m","http.server","8899","-d",str(pathlib.Path(__file__).parent.parent)],stderr=subprocess.DEVNULL); time.sleep(1.5)
F=lambda *n:[str(o/(x+".pdf")) for x in n]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(channel="msedge")
    for ad,opt in(("pc",dict(viewport={"width":1200,"height":800})),("tel",dict(viewport={"width":390,"height":844},has_touch=True,is_mobile=True,device_scale_factor=2,color_scheme="dark"))):
      c=b.new_context(accept_downloads=True,**opt); g=c.new_page(); err=[]
      g.on("console",lambda m:err.append(m.text) if m.type=="error" else None); g.on("pageerror",lambda e:err.append(str(e)))
      g.goto(url); g.wait_for_function("navigator.serviceWorker.controller"); g.screenshot(path=str(o/f"{ad}1.png"))
      g.set_input_files("#dosya",F("link","form","katman","parolali","bozuk"))
      dur=lambda t:g.wait_for_function("t=>document.getElementById('durum').textContent.includes(t)",arg=t)
      dur("Hazır: 5 sayfa"); g.screenshot(path=str(o/f"{ad}2.png"))
      g.fill(".parola input","1234"); g.click(".parola button"); dur("Hazır: 8 sayfa")
      isim=lambda:g.eval_on_selector_all(".isim","e=>e.map(x=>x.textContent)")
      print(ad,isim())
      h=g.locator(".tut").nth(2).bounding_box(); u=g.locator("#liste li").nth(0).bounding_box()
      g.mouse.move(h["x"]+20,h["y"]+20); g.mouse.down(); g.mouse.move(h["x"]+20,h["y"]-20,steps=4); g.mouse.move(h["x"]+20,u["y"]+5,steps=6); g.mouse.up()
      print("surukle",isim()); g.wait_for_timeout(400); dur("Hazır: 8 sayfa")
      c.set_offline(True); g.reload(); g.set_input_files("#dosya",F("form","link")); dur("Hazır: 4 sayfa")
      g.fill("#ad","Teklif/ğ 1")
      with g.expect_download() as d: g.click("#indir")
      y=o/"inen.pdf"; d.value.save_as(y); print("cevrimdisi inen:",d.value.suggested_filename,len(pymupdf.open(y)),"sayfa")
      c.set_offline(False)
      g.evaluate("""()=>{const f=document.createElement('form');f.method='POST';f.action='paylas';f.enctype='multipart/form-data';const i=document.createElement('input');i.type='file';i.name='pdf';i.id='pt';i.multiple=true;f.append(i);document.body.append(f)}""")
      g.set_input_files("#pt",F("link","kisitli")); g.evaluate("document.getElementById('pt').form.submit()")
      dur("Hazır: 6 sayfa"); print("paylas menusu tamam",isim(),"tasma",g.evaluate("document.documentElement.scrollWidth>innerWidth"),"hata",err)
finally:
  if srv: srv.kill()
