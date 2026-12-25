// Downloads that do not give up at the first hiccup. A phone loses its signal in a tunnel, a file stops half way: wait a little and ask again.
const nap = ms => new Promise(r => setTimeout(r, ms)), WAIT = [600, 1500, 4000, 8000], STALL = 20000;
/** Run job until it works, up to five times, with a longer pause each time. Offline, it waits for the connection first. */
export async function patient(job) {
  for (let n = 0; ; n++) {
    try { return await job(n); } catch (e) {
      if (n >= WAIT.length) throw e; console.warn('trying again:', e.message || e);
      if (navigator.onLine === false) await Promise.race([new Promise(r => addEventListener('online', r, { once: true })), nap(30000)]); await nap(WAIT[n]);
    }
  }
}
/** The text of a file. on(bytes) reports progress. A download that stands still is dropped, so that patient() can start it anew. */
export async function pull(file, on, n = 0) {
  const stop = new AbortController(); let dog; const alive = () => { clearTimeout(dog); dog = setTimeout(() => stop.abort(), STALL); }; alive();
  try {
    const r = await fetch(file, { signal: stop.signal, cache: n ? 'reload' : 'default' }); if (!r.ok) throw Error(`${file}: ${r.status}`); const rd = r.body.getReader(), parts = []; let got = 0;      // a second try skips the browser's copy, which may be the broken one
    for (;;) { alive(); const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; on?.(got); } return await new Blob(parts).text();
  } catch (e) { throw stop.signal.aborted ? Error(`${file}: no answer`) : e; } finally { clearTimeout(dog); }
}
/** A picture, ready to use. */
export const picture = src => patient(() => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(Error(src)); im.src = src; }));
