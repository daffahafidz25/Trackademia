/* Trackademia · API client
   Semua komunikasi dengan backend lewat objek global `API`.
   Kalau kontrak backend-mu berbeda, cukup ubah path di `real`, serta fromApi/toApi/fromR/toR/fromN/toN. UI tidak perlu disentuh.
   Bentuk data internal UI: task {id,t,s,lv(0-2),dl(ms),rm,subs:[{t,d}],files:[{id,n,z}]} */
(function () {
  'use strict';
  const C = Object.assign({ API_BASE: '/api', MODE: 'auto' }, window.TRACKADEMIA_CONFIG);
  const LVN = ['easy', 'medium', 'hard'];
  const PAL = ['#4F46E5', '#F59E0B', '#0D9488', '#E11D48', '#7C3AED', '#0EA5E9', '#65A30D'];
  const un = j => (j && typeof j === 'object' && !Array.isArray(j) && 'data' in j ? j.data : j);
  const ts = v => (typeof v === 'number' ? v : new Date(v).getTime());
  const size = n => typeof n === 'string' ? n : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round((n || 0) / 1e3)) + ' KB';
  const ago = t => { const m = Math.round((Date.now() - ts(t)) / 6e4); return m < 1 ? 'Baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : m < 2880 ? 'Kemarin' : Math.round(m / 1440) + ' hari lalu'; };

  /* ---------- mapping backend <-> UI ---------- */
  const lvIn = v => (typeof v === 'number' ? v : Math.max(0, LVN.indexOf(String(v).toLowerCase())));
  const fromApi = t => ({
    id: t.id, t: t.title, s: (t.subject && t.subject.name) || t.subject, lv: lvIn(t.level), dl: ts(t.deadline), rm: t.reminder !== false,
    subs: (t.subtasks || []).map(x => ({ t: x.title, d: !!x.done })),
    files: (t.attachments || []).map(f => ({ id: f.id, n: f.name, z: size(f.size) }))
  });
  const toApi = d => ({
    title: d.t, subject: d.s, level: LVN[d.lv], deadline: new Date(d.dl).toISOString(), reminder: !!d.rm,
    subtasks: d.subs.map(x => ({ title: x.t, done: !!x.d }))
  });
  const defaultR = () => ({ auto: { 72: true, 24: true, 6: true }, cus: [], time: '07:00', app: true, browser: false });
  const fromR = s => ({
    auto: { 72: !!(s.auto && s.auto[72]), 24: !!(s.auto && s.auto[24]), 6: !!(s.auto && s.auto[6]) },
    cus: (s.custom_hours || []).map(h => ({ h })), time: s.daily_time || '07:00', app: s.in_app !== false, browser: !!s.browser
  });
  const toR = r => ({ auto: { 72: !!r.auto[72], 24: !!r.auto[24], 6: !!r.auto[6] }, custom_hours: r.cus.map(c => c.h), daily_time: r.time, in_app: !!r.app, browser: !!r.browser });
  const fromN = n => ({ id: n.id, i: n.icon || '🔔', c: n.color || '#2563EB', m: n.message, w: n.created_at ? ago(n.created_at) : 'Baru saja', u: n.read ? 0 : 1 });
  const toN = n => ({ icon: n.i, color: n.c, message: n.m, read: !n.u });

  /* ---------- adapter: backend REST ---------- */
  async function req(method, path, body) {
    const o = { method, headers: {}, credentials: 'include' };
    const tk = localStorage.getItem('trackademia.token');
    if (tk) o.headers.Authorization = 'Bearer ' + tk;
    if (body instanceof FormData) o.body = body;
    else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    const r = await fetch(C.API_BASE + path, o);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.message || j.error || r.statusText || 'HTTP ' + r.status);
    }
    return r.status === 204 ? null : r.json().catch(() => null);
  }
  const real = {
    async load() {
      const g = p => req('GET', p).then(un).catch(() => null);
      const [me, sj, tk, st, nt] = await Promise.all([g('/me'), g('/subjects'), g('/tasks'), g('/settings/reminders'), g('/notifications')]);
      if (!tk) throw new Error('daftar tugas tidak bisa diambil dari server');
      const tasks = tk.map(fromApi), SUBJ = {};
      (sj || []).forEach((s, i) => { SUBJ[s.name || s] = s.color || PAL[i % PAL.length]; });
      tasks.forEach(t => { if (t.s && !SUBJ[t.s]) SUBJ[t.s] = PAL[Object.keys(SUBJ).length % PAL.length]; });
      return {
        me: me && { name: me.name, major: me.major || [me.program, me.year].filter(Boolean).join(' · ') },
        SUBJ, tasks, R: st ? fromR(st) : defaultR(), N: (nt || []).map(fromN)
      };
    },
    async saveTask(d, orig) {
      const saved = un(orig ? await req('PUT', '/tasks/' + d.id, toApi(d)) : await req('POST', '/tasks', toApi(d)));
      const id = saved.id;
      for (const f of (orig ? orig.files : []).filter(f => !d.files.some(x => x.id === f.id))) await req('DELETE', `/tasks/${id}/files/${f.id}`);
      for (const f of d.files.filter(f => f.f)) { const fd = new FormData(); fd.append('file', f.f); await req('POST', `/tasks/${id}/files`, fd); }
      return fromApi(un(await req('GET', '/tasks/' + id)));
    },
    deleteTask: id => req('DELETE', '/tasks/' + id),
    saveReminders: r => req('PUT', '/settings/reminders', toR(r)),
    addNotif: n => req('POST', '/notifications', toN(n)).then(un),
    readAll: () => req('POST', '/notifications/read-all'),
    deleteNotif: id => req('DELETE', '/notifications/' + id)
  };

  /* ---------- adapter: mode demo (localStorage, tanpa backend) ---------- */
  const KEY = 'trackademia.mock.v1';
  const clone = x => JSON.parse(JSON.stringify(x));
  const mock = (() => {
    let S;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} };
    return {
      async load() {
        try { S = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
        if (!S) {
          S = window.MOCK_SEED();
          S.N.forEach((n, i) => { n.id = 'n' + i; });
          S.tasks.forEach(t => t.files.forEach((f, i) => { f.id = t.id + 'f' + i; }));
        }
        return clone(S);
      },
      async saveTask(d, orig) {
        const t = clone(d); delete t.newF;
        t.files = d.files.map((f, i) => ({ id: f.id || 'f' + Date.now() + i, n: f.n, z: f.z }));
        if (orig) S.tasks[S.tasks.findIndex(x => x.id === d.id)] = t; else { t.id = Date.now(); S.tasks.push(t); }
        save(); return clone(t);
      },
      async deleteTask(id) { S.tasks = S.tasks.filter(t => t.id !== id); save(); },
      async saveReminders(r) { S.R = clone(r); save(); },
      async addNotif(n) { const x = Object.assign({}, n, { id: 'n' + Date.now() }); S.N.unshift(x); save(); return { id: x.id }; },
      async readAll() { S.N.forEach(n => { n.u = 0; }); save(); },
      async deleteNotif(id) { S.N = S.N.filter(n => n.id !== id); save(); }
    };
  })();

  /* ---------- pilih adapter ---------- */
  async function pick() {
    if (C.MODE === 'mock') return mock;
    if (C.MODE === 'api') return real;
    try {
      const c = new AbortController(); const k = setTimeout(() => c.abort(), 2500);
      const r = await fetch(C.API_BASE + '/tasks', { signal: c.signal, credentials: 'include' });
      clearTimeout(k);
      return r.status === 404 ? mock : real;
    } catch (_) { return mock; }
  }
  const API = { mode: '' };
  const ready = pick().then(a => { API.mode = a === mock ? 'mock' : 'api'; return a; });
  ['load', 'saveTask', 'deleteTask', 'saveReminders', 'addNotif', 'readAll', 'deleteNotif'].forEach(m => { API[m] = async (...a) => (await ready)[m](...a); });
  window.API = API;
})();
