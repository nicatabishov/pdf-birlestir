'use strict';
const $ = (id) => document.getElementById(id);
const dogal = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
let liste = [];      // {key, file, password, durum}
let sonuc = null;    // birleşik Blob
let isci = null, sayac = 0, zaman = 0;

const boyut = (b) => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toLocaleString('tr', { maximumFractionDigits: 1 }) + ' MB';
const pdfMi = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
const mesaj = (t) => { $('mesaj').textContent = t || ''; $('mesaj').hidden = !t; };
const varsayilanAd = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `Birleşik ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
$('ad').value = varsayilanAd();

function ekle(dosyalar) {
  const hepsi = [...dosyalar], pdf = hepsi.filter(pdfMi);
  const imza = (f) => [f.webkitRelativePath || f.yol || '', f.name, f.size, f.lastModified].join('|');
  const var_ = new Set(liste.map((x) => imza(x.file)));
  const yeni = pdf.filter((f) => !var_.has(imza(f)));
  yeni.sort((a, b) => dogal.compare(a.webkitRelativePath || a.yol || a.name, b.webkitRelativePath || b.yol || b.name));
  const notlar = [];
  if (hepsi.length > pdf.length) notlar.push(`${hepsi.length - pdf.length} dosya PDF değil, eklenmedi.`);
  if (pdf.length > yeni.length) notlar.push(`${pdf.length - yeni.length} dosya zaten listede.`);
  mesaj(notlar.join(' '));
  if (!yeni.length) return;
  liste.push(...yeni.map((file) => ({ key: ++sayac, file })));
  degisti();
}

function degisti() { ciz(); baslat(); }

function ciz() {
  document.body.classList.toggle('dolu', liste.length > 0);
  $('listeKutu').hidden = $('alt').hidden = !liste.length;
  $('ozet').textContent = `${liste.length} PDF, ${boyut(liste.reduce((t, x) => t + x.file.size, 0))}`;
  $('liste').replaceChildren(...liste.map(satir));
}

const SVG = { tut: 'M4 7h16M4 12h16M4 17h16', sil: 'M6 6l12 12M18 6L6 18' };
function ikon(ad, etiket) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = ad; b.setAttribute('aria-label', etiket); b.title = etiket;
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SVG[ad]}"/></svg>`;
  return b;
}

function satir(x) {
  const li = document.createElement('li');
  li.dataset.key = x.key;
  const tut = ikon('tut', 'Sırasını değiştir: sürükle ya da yukarı/aşağı ok tuşu');
  const bilgi = document.createElement('div'); bilgi.className = 'bilgi';
  const isim = document.createElement('div'); isim.className = 'isim'; isim.textContent = x.file.name;
  const alt = document.createElement('div'); alt.className = 'alt';
  bilgi.append(isim, alt);
  const d = x.durum;
  alt.textContent = boyut(x.file.size) + (d && d.ok ? `, ${d.pages} sayfa` : '');
  if (d && !d.ok) {
    li.className = 'hata';
    alt.textContent = { parola: 'Parolalı dosya. Parolayı yaz:', 'yanlis-parola': 'Parola yanlış. Tekrar dene:' }[d.code] || 'Dosya açılamadı, birleşik PDF\'e eklenmedi.';
    if (d.code !== 'bozuk') {
      const f = document.createElement('form'); f.className = 'parola';
      const i = document.createElement('input'); i.type = 'password'; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Parola: ' + x.file.name);
      const b = document.createElement('button'); b.textContent = 'Aç';
      f.append(i, b);
      f.onsubmit = (e) => { e.preventDefault(); if (i.value) { x.password = i.value; x.durum = null; degisti(); } };
      bilgi.append(f);
    }
  }
  const sil = ikon('sil', 'Listeden çıkar');
  sil.onclick = () => { liste = liste.filter((y) => y !== x); degisti(); };
  tut.onpointerdown = (e) => surukle(e, li, tut);
  tut.onkeydown = (e) => {
    const yon = { ArrowUp: -1, ArrowDown: 1 }[e.key], i = liste.indexOf(x), j = i + yon;
    if (!yon) return;
    e.preventDefault();
    if (j < 0 || j >= liste.length) return;
    [liste[i], liste[j]] = [liste[j], liste[i]];
    degisti();
    $('liste').children[j].querySelector('.tut').focus();
  };
  li.append(tut, bilgi, sil);
  return li;
}

function surukle(e, li, tut) {
  if (e.button) return;
  e.preventDefault();
  const ol = $('liste'), once = [...ol.children].map((c) => c.dataset.key).join();
  let y = e.clientY, ofset = y - li.getBoundingClientRect().top, kare = 0;
  li.classList.add('tasi');
  tut.setPointerCapture(e.pointerId);
  const yerlestir = () => {
    li.style.transform = '';
    const orta = y - ofset + li.offsetHeight / 2;
    // DOM'da taşınan düğme yakalamayı kaybeder; bu yüzden komşular taşınır
    let k;
    while ((k = li.previousElementSibling) && orta < k.getBoundingClientRect().top + k.offsetHeight / 2) li.after(k);
    while ((k = li.nextElementSibling) && orta > k.getBoundingClientRect().top + k.offsetHeight / 2) li.before(k);
    li.style.transform = `translateY(${y - ofset - li.getBoundingClientRect().top}px)`;
  };
  const kaydir = () => {
    const altSinir = innerHeight - $('alt').offsetHeight;
    const v = y < 70 ? -10 : y > altSinir - 40 ? 10 : 0;
    if (v) { scrollBy(0, v); yerlestir(); }
    kare = requestAnimationFrame(kaydir);
  };
  kare = requestAnimationFrame(kaydir);
  tut.onpointermove = (ev) => { y = ev.clientY; yerlestir(); };
  tut.onpointerup = tut.onpointercancel = () => {
    cancelAnimationFrame(kare);
    tut.onpointermove = tut.onpointerup = tut.onpointercancel = null;
    li.classList.remove('tasi'); li.style.transform = '';
    const sira = [...ol.children].map((c) => c.dataset.key);
    if (sira.join() === once) return;
    liste.sort((a, b) => sira.indexOf(String(a.key)) - sira.indexOf(String(b.key)));
    baslat();
  };
}

function hazir(blob) {
  sonuc = blob;
  $('indir').disabled = $('paylas').disabled = !blob;
}
const cubuk = (o) => { $('ilerleme').firstElementChild.style.width = o * 100 + '%'; };

function baslat() {
  clearTimeout(zaman);
  if (isci) { isci.terminate(); isci = null; }
  hazir(null); cubuk(0);
  if (!liste.length) { $('ad').value = varsayilanAd(); return; }
  $('durum').textContent = 'Birleştiriliyor…';
  zaman = setTimeout(calistir, 250);
}

function calistir() {
  const w = isci = new Worker('worker.js?v=1');
  const bitti = () => { w.terminate(); if (isci === w) isci = null; };
  const hata = (m) => {
    bitti(); cubuk(0);
    $('durum').textContent = /alloc|memory|length/i.test(m) ? 'Bellek yetmedi. Daha az dosyayla ya da bilgisayarda dene.' : 'Birleştirilemedi: ' + m;
  };
  w.onerror = (e) => hata(e.message || 'işlem durdu');
  w.onmessage = ({ data: d }) => {
    if (w !== isci) return;
    if (d.t === 'p') {
      cubuk((d.i + 0.5) / (d.n + 1));
      $('durum').textContent = d.i < d.n ? `Birleştiriliyor: ${d.i + 1} / ${d.n}` : 'Tek PDF yazılıyor…';
      return;
    }
    if (d.t === 'err') return hata(d.message);
    bitti();
    for (const r of d.results) { const x = liste.find((y) => y.key === r.key); if (x) x.durum = r; }
    ciz();
    const kotu = d.results.filter((r) => !r.ok).length;
    if (d.blob) {
      cubuk(1); hazir(d.blob);
      $('durum').textContent = `Hazır: ${d.pages} sayfa, ${boyut(d.blob.size)}` + (kotu ? `. ${kotu} dosya eksik!` : '');
    } else { cubuk(0); $('durum').textContent = 'Açılabilen PDF yok.'; }
  };
  w.postMessage(liste.map((x) => ({ key: x.key, file: x.file, password: x.password })));
}

const dosyaAdi = () => ($('ad').value.trim().replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-') || varsayilanAd()) + '.pdf';
$('indir').onclick = () => {
  if (!sonuc) return;
  const a = document.createElement('a'), u = URL.createObjectURL(sonuc);
  a.href = u; a.download = dosyaAdi(); a.click();
  setTimeout(() => URL.revokeObjectURL(u), 120000);
};
try {
  const t = new File(['x'], 'a.pdf', { type: 'application/pdf' });
  $('paylas').hidden = !(navigator.canShare && navigator.canShare({ files: [t] }));
} catch (_) { /* paylaşım desteklenmiyor */ }
$('paylas').onclick = async () => {
  if (!sonuc) return;
  try { await navigator.share({ files: [new File([sonuc], dosyaAdi(), { type: 'application/pdf' })] }); }
  catch (e) { if (e.name !== 'AbortError') mesaj('Paylaşılamadı. Kaydet düğmesini kullan.'); }
};

$('sec').onclick = () => $('dosya').click();
$('klasor').onclick = () => $('dizin').click();
$('dosya').onchange = $('dizin').onchange = (e) => {
  // Klasördeki PDF dışı dosyalar için uyarı gösterilmez
  const f = [...e.target.files];
  ekle(e.target.id === 'dizin' ? f.filter(pdfMi) : f);
  if (e.target.id === 'dizin' && !f.some(pdfMi)) mesaj('Klasörde PDF yok.');
  e.target.value = '';
};
$('sirala').onclick = () => { liste.sort((a, b) => dogal.compare(a.file.name, b.file.name)); degisti(); };
$('temizle').onclick = () => { liste = []; mesaj(''); degisti(); };

// Sürükle bırak (klasörler alt klasörleriyle okunur)
async function gez(giris, cikti) {
  if (giris.isFile) {
    const f = await new Promise((r, j) => giris.file(r, j));
    f.yol = giris.fullPath; cikti.push(f);
  } else {
    const o = giris.createReader();
    for (;;) {
      const p = await new Promise((r, j) => o.readEntries(r, j));
      if (!p.length) break;
      for (const g of p) await gez(g, cikti);
    }
  }
}
let derinlik = 0;
const dosyaVar = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
addEventListener('dragenter', (e) => { if (dosyaVar(e)) { derinlik++; document.body.classList.add('uzerinde'); } });
addEventListener('dragleave', (e) => { if (dosyaVar(e) && --derinlik <= 0) { derinlik = 0; document.body.classList.remove('uzerinde'); } });
addEventListener('dragover', (e) => { if (dosyaVar(e)) e.preventDefault(); });
addEventListener('drop', async (e) => {
  if (!dosyaVar(e)) return;
  e.preventDefault(); derinlik = 0; document.body.classList.remove('uzerinde');
  const girisler = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  const duz = [...e.dataTransfer.files];
  if (!girisler.length) return ekle(duz);
  const c = [];
  try { for (const g of girisler) await gez(g, c); } catch (_) { mesaj('Bazı dosyalar okunamadı.'); }
  const klasorVar = girisler.some((g) => g.isDirectory);
  if (klasorVar && !c.some(pdfMi)) return mesaj('Klasörde PDF yok.');
  ekle(klasorVar ? c.filter(pdfMi) : c);
});

// Kurulum ve telefonda "Paylaş" menüsünden gelen dosyalar
let kurulum = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); kurulum = e; $('kur').hidden = false; });
addEventListener('appinstalled', () => { $('kur').hidden = true; });
$('kur').onclick = async () => { if (kurulum) { kurulum.prompt(); await kurulum.userChoice; kurulum = null; $('kur').hidden = true; } };
async function paylasilan() {
  const c = await caches.open('paylasilan'), f = [];
  for (const k of await c.keys()) {
    const r = await c.match(k);
    f.push(new File([await r.blob()], decodeURIComponent(r.headers.get('X-Ad')), { type: 'application/pdf', lastModified: 0 }));
    await c.delete(k);
  }
  if (f.length) ekle(f);
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js');
  paylasilan().catch(() => mesaj('Paylaşılan dosyalar alınamadı. PDF seç düğmesini kullan.'));
}
