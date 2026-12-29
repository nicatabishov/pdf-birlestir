"""merge.js doğrulaması: kaynak sayfalar ile birleşik sayfalar piksel piksel karşılaştırılır.
Kullanım: python test_merge.py <çıktı klasörü> [ek pdf ...]"""
import sys, subprocess, json, pathlib, io
import pymupdf as m
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
here = pathlib.Path(__file__).parent

d = m.open(); p = d.new_page()
for i, (t, v) in enumerate([(m.PDF_WIDGET_TYPE_TEXT, "Dolu alan 123"), (m.PDF_WIDGET_TYPE_CHECKBOX, True)]):
    w = m.Widget(); w.field_name = f"a{i}"; w.field_type = t; w.field_value = v
    w.rect = m.Rect(50, 50 + 60*i, 250 if i == 0 else 70, 70 + 60*i); p.add_widget(w)
d.save(out/"form.pdf")
d = m.open(); p = d.new_page()
on = d.add_ocg("acik", on=True); off = d.add_ocg("kapali", on=False)
p.insert_text((50, 100), "ACIK", fontsize=40, oc=on); p.insert_text((50, 200), "KAPALI", fontsize=40, oc=off)
d.save(out/"katman.pdf")
d = m.open()
for i in range(3): d.new_page(width=842, height=595).insert_text((50, 100), f"Sayfa {i} çğış")
d[0].insert_link({"kind": m.LINK_GOTO, "page": 2, "from": m.Rect(40, 80, 200, 120), "to": m.Point(0, 0)})
d[1].set_rotation(90)
d.save(out/"link.pdf")
d.save(out/"kisitli.pdf", encryption=m.PDF_ENCRYPT_AES_256, owner_pw="x", user_pw="")
d.save(out/"parolali.pdf", encryption=m.PDF_ENCRYPT_AES_128, owner_pw="x", user_pw="1234")
(out/"bozuk.pdf").write_bytes(b"bu pdf degil")

files = [(str(out/n), pw) for n, pw in [("form.pdf", None), ("katman.pdf", None), ("link.pdf", None),
         ("kisitli.pdf", None), ("parolali.pdf", "1234"), ("parolali.pdf", None), ("parolali.pdf", "yanlis"), ("bozuk.pdf", None)]]
files += [(f, None) for f in sys.argv[2:]]
js = """const fs=require('fs');const {merge}=require(process.argv[1]);const f=JSON.parse(process.argv[2]);
merge(f.map((x,i)=>({key:i,password:x[1]||undefined,read:async()=>fs.readFileSync(x[0])}))).then(r=>{fs.writeFileSync(process.argv[3],r.bytes);console.log(JSON.stringify(r.results))})"""
r = subprocess.run(["node", "-e", js, str((here.parent/"merge.js").resolve()), json.dumps(files), str(out/"sonuc.pdf")],
                   capture_output=True, text=True, encoding="utf-8")
if r.returncode: sys.exit(r.stderr)
res = json.loads(r.stdout.strip().splitlines()[-1])
M = m.open(out/"sonuc.pdf"); k = 0; bad = 0
for (f, pw), x in zip(files, res):
    print(pathlib.Path(f).name, x)
    if not x["ok"]: continue
    s = m.open(f)
    if s.needs_pass: s.authenticate(pw)
    assert len(s) == x["pages"], "sayfa sayisi"
    for i in range(len(s)):
        a, b = s[i].get_pixmap(dpi=60), M[k].get_pixmap(dpi=60)
        if (a.width, a.height) != (b.width, b.height): bad += 1; print("  BOYUT FARKI", i)
        elif a.samples != b.samples:
            diff = max(abs(q-w) for q, w in zip(a.samples, b.samples))
            if diff > 8: bad += 1; print("  FARK sayfa", i, "max", diff)
        if s[i].get_images() and sorted(z[2:4] for z in s[i].get_images()) != sorted(z[2:4] for z in M[k].get_images()): print("  gorsel listesi farkli", i)
        k += 1
assert k == len(M)
print("baglanti hedefi (4 olmali):", [l.get("page") for l in M[2].get_links()])
print("giris MB", sum(pathlib.Path(f).stat().st_size for (f, _), x in zip(files, res) if x["ok"])/1e6, "cikis MB", (out/"sonuc.pdf").stat().st_size/1e6)
print("SAYFA", k, "FARKLI", bad)
