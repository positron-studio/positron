// positron-kiwi: a WebSocket pass-through to a listed KiwiSDR, so an https page can hear one.
// A Kiwi speaks plain ws on its own port, which an https page may not open. This joins the
// page's wss to the receiver's ws frame for frame and holds no state: one page is one slot on
// the receiver, and either side closing closes both.
// Only the receivers in demo/radio/world/sources.json, never a host from the URL.
import sources from '../../demo/radio/world/sources.json';

const RX = new Map(sources.kiwis.map((k) => [new URL(k.url).host, k]));
// /mic: the same for a Locus Sonus mount on plain http, which an https page may not play.
// The body is handed through unread; one page is one listener at the mount.
const MICS = new Set(sources.mics.map((m) => m.url).filter((u) => u.startsWith('http:')));
const ORIGINS = new Set(['https://positron.studio', 'https://www.positron.studio',
  'https://positron.kristjan-jansen.workers.dev', 'http://127.0.0.1:8890', 'http://localhost:8890']);

export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/') {
      return new Response(`KiwiSDR pass-through for https://positron.studio/radio/world/, ${RX.size} receivers\n`);
    }
    if (url.pathname === '/mic') {
      const u = url.searchParams.get('u') || '';
      if (!MICS.has(u)) return new Response('not a listed microphone\n', { status: 403 });
      let up;
      try {
        up = await fetch(u, { headers: { 'User-Agent': 'positron.studio mic pass-through' } });
      } catch (e) {
        return new Response(`microphone did not answer: ${e.message}\n`, { status: 502 });
      }
      if (up.status >= 300 || !up.body) return new Response(`microphone answered ${up.status}\n`, { status: 502 });
      const h = new Headers({ 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
      const type = up.headers.get('content-type');
      if (type) h.set('content-type', type);
      return new Response(up.body, { headers: h });
    }
    if (url.pathname !== '/snd') return new Response('not found\n', { status: 404 });
    const host = url.searchParams.get('rx') || '';
    if (!RX.has(host)) return new Response('not a listed receiver\n', { status: 403 });
    if (!ORIGINS.has(req.headers.get('origin'))) return new Response('not from the page\n', { status: 403 });
    if (req.headers.get('upgrade') !== 'websocket') return new Response('websocket only\n', { status: 426 });

    let up;
    try {
      up = await fetch(`http://${host}/${Date.now()}/SND`, {
        headers: { Upgrade: 'websocket', 'User-Agent': 'positron.studio kiwi pass-through' },
      });
    } catch (e) {
      return new Response(`receiver did not answer: ${e.message}\n`, { status: 502 });
    }
    const remote = up.webSocket;
    if (!remote) return new Response(`receiver answered ${up.status}\n`, { status: 502 });
    remote.accept();
    const [client, page] = Object.values(new WebSocketPair());
    page.accept();

    // A binary frame may arrive as a Blob; one chain keeps the frames in order.
    let chain = Promise.resolve();
    const pipe = (to) => (e) => {
      chain = chain.then(async () => {
        const d = e.data instanceof Blob ? await e.data.arrayBuffer() : e.data;
        try { to.send(d); } catch { /* the other side is gone */ }
      });
    };
    remote.addEventListener('message', pipe(page));
    page.addEventListener('message', pipe(remote));
    const shut = () => {
      for (const s of [remote, page]) { try { s.close(1000, 'closed'); } catch { /* already */ } }
    };
    for (const s of [remote, page]) { s.addEventListener('close', shut); s.addEventListener('error', shut); }
    return new Response(null, { status: 101, webSocket: client });
  },
};
