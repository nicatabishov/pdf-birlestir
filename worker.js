importScripts('pdf-lib.min.js', 'merge.js');
onmessage = async (e) => {
  try {
    const items = e.data.map((x) => ({ key: x.key, password: x.password, read: () => x.file.arrayBuffer() }));
    const r = await pdfMerge(items, (i, n) => postMessage({ t: 'p', i, n }));
    const blob = r.bytes && new Blob([r.bytes], { type: 'application/pdf' });
    postMessage({ t: 'ok', blob, results: r.results, pages: r.pages });
  } catch (err) {
    postMessage({ t: 'err', message: String((err && err.message) || err) });
  }
};
