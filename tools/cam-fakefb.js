// Nur für Tests: Firestore-Ersatz über localStorage, damit zwei Browser-Tabs die Kamera-Kopplung testen können
window.fbLoad = async () => { };
window.FB = window.FB || {}; FB.user = { uid: 'test' }; FB.db = {};
FB.mods = FB.mods || {};
const K = p => 'fakefb:' + p;
FB.mods.D = {
  doc: (db, ...p) => p.join('/'),
  setDoc: async (p, data, o) => {
    const old = o && o.merge ? JSON.parse(localStorage.getItem(K(p)) || '{}') : {};
    localStorage.setItem(K(p), JSON.stringify({ ...old, ...data }));
    setTimeout(() => (window.__fakeLis || []).forEach(f => f.p === p && f.fn()), 5);
  },
  onSnapshot: (p, cb) => {
    const fn = () => { const v = localStorage.getItem(K(p)); cb({ data: () => v ? JSON.parse(v) : undefined }); };
    const ent = { p, fn }; (window.__fakeLis = window.__fakeLis || []).push(ent);
    const st = e => { if (e.key === K(p)) fn(); }; addEventListener('storage', st);
    setTimeout(fn, 5);
    return () => { removeEventListener('storage', st); window.__fakeLis = window.__fakeLis.filter(x => x !== ent); };
  }
};
