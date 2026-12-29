/* Kayıpsız PDF birleştirme: sayfa içerikleri yeniden sıkıştırılmaz, olduğu gibi kopyalanır. */
(function (g) {
  const L = g.PDFLib || require('./pdf-lib.min.js');
  const { PDFDocument, PDFPage, PDFName, PDFDict, PDFArray, PDFStream, PDFRef, PDFNumber, PDFObjectCopier } = L;
  const N = (s) => PDFName.of(s);

  async function open(bytes, password) {
    const opt = { updateMetadata: false, preserveXFA: true };
    try {
      return await PDFDocument.load(bytes, password ? { ...opt, password } : opt);
    } catch (e) {
      const m = String((e && e.message) || e);
      if (!/encrypt|password/i.test(m)) throw e;
      if (!password) {
        // Yalnızca yazdırma/düzenleme kısıtı olan dosyalar boş parolayla açılır
        try { return await PDFDocument.load(bytes, { ...opt, password: '' }); } catch (_) { /* parola gerekli */ }
      }
      const err = new Error('PAROLA');
      err.code = password ? 'yanlis-parola' : 'parola';
      throw err;
    }
  }

  const nums = (arr, def) => {
    if (!(arr instanceof PDFArray)) return def;
    const r = [];
    for (let i = 0; i < arr.size(); i++) { const n = arr.lookup(i); r.push(n instanceof PDFNumber ? n.asNumber() : 0); }
    return r.length === def.length ? r : def;
  };

  function appearance(annot) {
    const ap = annot.lookup(N('AP'));
    if (!(ap instanceof PDFDict)) return null;
    let key = N('N'), holder = ap, v = ap.lookup(key);
    if (v instanceof PDFDict && !(v instanceof PDFStream)) {
      const as = annot.lookup(N('AS'));
      if (!(as instanceof PDFName)) return null;
      holder = v; key = as; v = v.lookup(key);
    }
    const ref = holder.get(key);
    return v instanceof PDFStream && ref instanceof PDFRef ? { ref, dict: v.dict } : null;
  }

  // Form alanları birleşince boş görünmesin diye görünümleri sayfaya işlenir
  let seq = 0;
  function flatten(ctx, node) {
    const annots = node.lookup(N('Annots'));
    if (!(annots instanceof PDFArray)) return;
    const keep = [], ops = [], xo = [];
    for (let i = 0; i < annots.size(); i++) {
      const raw = annots.get(i), a = annots.lookup(i);
      if (!(a instanceof PDFDict) || a.lookup(N('Subtype')) !== N('Widget')) { keep.push(raw); continue; }
      const f = a.lookup(N('F'));
      if (f instanceof PDFNumber && f.asNumber() & (2 | 32)) continue;
      const ap = appearance(a);
      if (!ap) { keep.push(raw); continue; }
      const r = nums(a.lookup(N('Rect')), [0, 0, 0, 0]);
      const b = nums(ap.dict.lookup(N('BBox')), [0, 0, 1, 1]);
      const m = nums(ap.dict.lookup(N('Matrix')), [1, 0, 0, 1, 0, 0]);
      const pts = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]
        .map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
      const rx = Math.min(r[0], r[2]), ry = Math.min(r[1], r[3]);
      const rw = Math.abs(r[2] - r[0]), rh = Math.abs(r[3] - r[1]);
      if (!w || !h || !rw || !rh) continue;
      const sx = rw / w, sy = rh / h, name = 'BirlesikForm' + ++seq;
      xo.push([name, ap.ref]);
      ops.push(`q ${[sx, 0, 0, sy, rx - x0 * sx, ry - y0 * sy].map((n) => n.toFixed(5)).join(' ')} cm /${name} Do Q`);
    }
    node.set(N('Annots'), ctx.obj(keep));
    if (!ops.length) return;
    let res = node.lookup(N('Resources'));
    if (!(res instanceof PDFDict)) { res = ctx.obj({}); node.set(N('Resources'), res); }
    let xd = res.lookup(N('XObject'));
    if (!(xd instanceof PDFDict)) { xd = ctx.obj({}); res.set(N('XObject'), xd); }
    xo.forEach(([n, ref]) => xd.set(N(n), ref));
    const raw = node.get(N('Contents')), c = node.lookup(N('Contents'));
    const parts = c instanceof PDFArray ? c.asArray() : raw ? [raw] : [];
    const st = (t) => ctx.register(ctx.stream(t));
    node.set(N('Contents'), ctx.obj([st('q\n'), ...parts, st('\nQ\n' + ops.join('\n') + '\n')]));
  }

  // Katmanlar (AutoCAD vb.): kaynakta kapalı olan katman birleşikte de kapalı kalır
  function layers(src, copier, acc) {
    const oc = src.catalog.lookup(N('OCProperties'));
    if (!(oc instanceof PDFDict)) return;
    const list = (d, k) => { const a = d && d.lookup(N(k)); return a instanceof PDFArray ? a.asArray() : []; };
    const d = oc.lookup(N('D')), all = list(oc, 'OCGs').filter((x) => x instanceof PDFRef);
    const on = new Set(list(d, 'ON'));
    const base = d instanceof PDFDict && d.lookup(N('BaseState')) === N('OFF');
    const off = base ? all.filter((x) => !on.has(x)) : list(d, 'OFF');
    const cp = (a) => a.map((x) => copier.copy(x));
    acc.all.push(...cp(all)); acc.off.push(...cp(off));
    acc.order.push(...cp(list(d, 'Order'))); acc.as.push(...cp(list(d, 'AS')));
    acc.locked.push(...cp(list(d, 'Locked'))); acc.rb.push(...cp(list(d, 'RBGroups')));
  }

  /* items: [{key, read():Promise<ArrayBuffer>, password}] */
  async function merge(items, onProgress) {
    const dst = await PDFDocument.create({ updateMetadata: false });
    const ctx = dst.context, results = [];
    const oc = { all: [], off: [], order: [], as: [], locked: [], rb: [] };
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      onProgress && onProgress(i, items.length, it.key);
      try {
        const src = await open(new Uint8Array(await it.read()), it.password);
        const pages = src.getPages();
        if (!pages.length) throw new Error('Sayfa yok');
        const copier = PDFObjectCopier.for(src.context, ctx);
        // Sayfa referansları önceden eşlenir: iç bağlantılar çalışır, sayfa kopyası oluşmaz
        const refs = pages.map((p) => {
          const r = ctx.nextRef();
          if (!copier.traversedObjects.has(p.ref)) copier.traversedObjects.set(p.ref, r);
          return r;
        });
        const nodes = pages.map((p, k) => {
          const n = copier.copyPDFPage(p.node);
          ctx.assign(refs[k], n);
          return n;
        });
        nodes.forEach((n, k) => {
          try { flatten(ctx, n); } catch (_) { /* form görünümü okunamadı; sayfa olduğu gibi kalır */ }
          dst.addPage(PDFPage.of(n, refs[k], dst));
        });
        layers(src, copier, oc);
        results.push({ key: it.key, ok: true, pages: pages.length });
      } catch (e) {
        results.push({ key: it.key, ok: false, code: e.code || 'bozuk', message: String((e && e.message) || e) });
      }
    }
    const total = dst.getPageCount ? results.reduce((s, r) => s + (r.pages || 0), 0) : 0;
    if (!total) return { bytes: null, results, pages: 0 };
    if (oc.all.length) {
      const D = { Order: oc.order, OFF: oc.off };
      if (oc.as.length) D.AS = oc.as;
      if (oc.locked.length) D.Locked = oc.locked;
      if (oc.rb.length) D.RBGroups = oc.rb;
      dst.catalog.set(N('OCProperties'), ctx.obj({ OCGs: oc.all, D }));
    }
    onProgress && onProgress(items.length, items.length, null);
    const bytes = await dst.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
    return { bytes, results, pages: total };
  }

  if (typeof module !== 'undefined') module.exports = { merge };
  else g.pdfMerge = merge;
})(typeof self !== 'undefined' ? self : globalThis);
