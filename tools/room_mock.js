// A stand-in for the artifact's `room` capability for local testing (two tabs of the local page = two players).
// Load it BEFORE the game boots: open the page as test.html?mockroom, or eval this file and then call MP.init().
// Implements join(name) -> { presence, peers, onPeers, onConnection, connected, leave } over a BroadcastChannel.
(function () {
  const me = Math.random().toString(36).slice(2, 10);
  const mkRoom = (name) => {
    const bc = new BroadcastChannel('qg-mockroom-' + name), peers = new Map(), subs = [];
    let mine = {}, left = false;
    const self = () => ({ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, mine)), updatedAt: Date.now() });
    const all = () => [self(), ...peers.values()];
    const fire = (joined, gone, updated) => { const ch = { peers: all(), joined, left: gone, updated }; subs.forEach(f => f(ch)); };
    bc.onmessage = (e) => {
      const m = e.data; if (left || m.peer === me) return;
      if (m.t === 'bye') { const p = peers.get(m.peer); if (p) { peers.delete(m.peer); fire([], [p], []); } return; }
      const was = peers.has(m.peer), p = { peer: m.peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: Object.freeze(m.presence || {}), updatedAt: Date.now() };
      peers.set(m.peer, p); fire(was ? [] : [p], [], was ? [p] : []);
      if (m.t === 'hello') bc.postMessage({ t: 'state', peer: me, presence: mine });
    };
    bc.postMessage({ t: 'hello', peer: me, presence: mine });
    let pend = null;
    return {
      name,
      presence(patch) { for (const k in patch) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; } if (!pend) pend = setTimeout(() => { pend = null; if (!left) bc.postMessage({ t: 'state', peer: me, presence: mine }); }, 33); return Promise.resolve(); },
      peers: all,
      onPeers(f) { subs.push(f); setTimeout(() => f({ peers: all(), joined: all(), left: [], updated: [] }), 0); return () => { const i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; },
      onConnection(f) { setTimeout(() => f(true), 0); return () => { }; },
      connected: () => true,
      leave() { left = true; bc.postMessage({ t: 'bye', peer: me }); bc.close(); return Promise.resolve(); },
    };
  };
  const room = { join: (name) => Promise.resolve(mkRoom(name)) };
  window.claude = window.claude || { use: (n) => Promise.resolve(n === 'room' ? room : null) };
})();
