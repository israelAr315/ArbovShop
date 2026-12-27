// =========================================================================
// ArbovShop - app.js (v1.0.0)
// חשוב: מלא כאן את כתובת ה-Data API ואת המפתח מ-API Keys ב-Supabase!
// =========================================================================
const SUPABASE_URL = 'https://glylfzktvfodxmhlqbqd.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_ia6SIDh8bXTDcIpFN9gCzA_FaXgzKd7';

const BRANCH_NAMES = {
  rami_levy_ramla: 'רמי לוי - רמלה',
  rami_levy_lod: 'רמי לוי - לוד',
  yohananof_ramla: 'יוחננוף - רמלה',
  universe_ramlod: 'יוניברס - רמלוד',
  carrefour_ramla: 'קרפור - רמלה (אפקה/נאות בגין)'
};

const CACHE_KEY = 'arbovshop_offline_state_v1';
const state = {
  client: null, session: null, mode: 'supermarket',
  settings: { branch_id: 'rami_levy_ramla', refresh_day: 3, refresh_hour: 8, enable_weight: false, category_order: ['פירות וירקות', 'גבינות ומוצרי חלב', 'בשר ודגים', 'מאפים ולחמים', 'מזווה וכללי'] },
  lists: [], activeRegularListId: null, items: [], favorites: [], archives: [],
  pricesData: { updated_at: null, branches: {} }, editingNoteItemId: null, activeNextListScope: 'supermarket',
  openMenuId: null, expandedArchiveId: null, draggedCategory: null, waitingWorker: null
};

let toastTimer = null;
function showToast(msg) {
  const wrap = document.getElementById('toast-container');
  if (!wrap) return;
  wrap.innerHTML = `<div class="toast">${escapeHtml(msg)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() =&gt; { wrap.innerHTML = ''; }, 2400);
}
function escapeHtml(str) { return String(str || '').replace(/&amp;/g, '&amp;').replace(//g, '&gt;').replace(/"/g, '"'); }
function getProductIcon(name, category) {
  const n = (name || '').toLowerCase();
  if (n.includes('עגבני')) return '🍅'; if (n.includes('מלפפון')) return '🥒'; if (n.includes('אבוקדו')) return '🥑';
  if (n.includes('תפוח')) return '🍎'; if (n.includes('בננ')) return '🍌'; if (n.includes('חלב') || n.includes('יוגורט')) return '🥛';
  if (n.includes('גבינ') || n.includes('קוטג')) return '🧀'; if (n.includes('עוף') || n.includes('שניצל')) return '🍗';
  if (n.includes('דג') || n.includes('סלמון')) return '🐟'; if (n.includes('לחם')) return '🍞';
  if (category === 'פירות וירקות') return '🥗'; if (category === 'גבינות ומוצרי חלב') return '🥛';
  if (category === 'בשר ודגים') return '🍗'; if (category === 'מאפים ולחמים') return '🥖';
  return '🧺';
}
function guessCategoryAndEstimate(name) {
  const n = (name || '').toLowerCase();
  if (/(עגבני|מלפפון|אבוקדו|תפוח|בננ|גזר|בצל|חסה|פלפל|לימון|תפוז|תות|ירק|פרי)/.test(n)) return { category: 'פירות וירקות', price: 9.90, weighable: true };
  if (/(חלב|גבינ|קוטג|יוגורט|שמנת|חמאה|מעדן)/.test(n)) return { category: 'גבינות ומוצרי חלב', price: 11.90, weighable: false };
  if (/(עוף|בשר|שניצל|הודו|טחון|סלמון|דג)/.test(n)) return { category: 'בשר ודגים', price: 39.90, weighable: true };
  if (/(לחם|פית|לחמני|חלה|בגט|בורקס|עוגה|מאפה)/.test(n)) return { category: 'מאפים ולחמים', price: 12.90, weighable: false };
  return { category: 'מזווה וכללי', price: 14.90, weighable: false };
}
function saveOfflineCache() { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ settings: state.settings, lists: state.lists, items: state.items, favorites: state.favorites, archives: state.archives })); } catch {} }
function loadOfflineCache() { try { const raw = localStorage.getItem(CACHE_KEY); if (!raw) return; const d = JSON.parse(raw); Object.assign(state, { settings: { ...state.settings, ...(d.settings || {}) }, lists: d.lists || [], items: d.items || [], favorites: d.favorites || [], archives: d.archives || [] }); } catch {} }

window.addEventListener('DOMContentLoaded', async () =&gt; {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) =&gt; {
      reg.addEventListener('updatefound', () =&gt; {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () =&gt; {
          if (w.state === 'installed' &amp;&amp; navigator.serviceWorker.controller) { state.waitingWorker = w; document.getElementById('update-banner').classList.remove('hidden'); }
        });
      });
    }).catch(() =&gt; {});
  }
  bindUIEvents();
  try {
    const r = await fetch('./data/prices.json', { cache: 'no-store' });
    if (r.ok) state.pricesData = await r.json();
  } catch {}
  if (!SUPABASE_URL || SUPABASE_URL.includes('YOUR_SUPABASE')) {
    const el = document.getElementById('auth-error');
    el.textContent = 'יש למלא את SUPABASE_URL ו-SUPABASE_ANON_KEY בקובץ app.js';
    el.classList.remove('hidden');
    return;
  }
  state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: { session } } = await state.client.auth.getSession();
  if (session) onAuthenticated(session);
  state.client.auth.onAuthStateChange((_e, s) =&gt; s ? onAuthenticated(s) : document.getElementById('auth-screen').classList.remove('hidden'));
});

async function onAuthenticated(session) {
  state.session = session;
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  loadOfflineCache();
  await fetchAllData();
  state.client.channel('arbovshop-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'list_items' }, async () =&gt; { await fetchAllData(); renderAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_lists' }, async () =&gt; { await fetchAllData(); renderAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'favorites' }, async () =&gt; { await fetchAllData(); renderAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'archives' }, async () =&gt; { await fetchAllData(); renderAll(); })
    .subscribe();
  renderAll();
}

async function fetchAllData() {
  if (!state.client) return;
  try {
    const [sr, lr, ir, fr, ar] = await Promise.all([
      state.client.from('app_settings').select('*').eq('id', 'main').maybeSingle(),
      state.client.from('shopping_lists').select('*').order('created_at', { ascending: true }),
      state.client.from('list_items').select('*').order('created_at', { ascending: true }),
      state.client.from('favorites').select('*').order('created_at', { ascending: true }),
      state.client.from('archives').select('*').order('archived_at', { ascending: false })
    ]);
    if (sr.data) state.settings = { ...state.settings, ...sr.data };
    if (lr.data) state.lists = lr.data;
    if (ir.data) state.items = ir.data;
    if (fr.data) state.favorites = fr.data;
    if (ar.data) state.archives = ar.data;
    saveOfflineCache();
  } catch {}
}

function bindUIEvents() {
  document.getElementById('login-form').addEventListener('submit', async (e) =&gt; {
    e.preventDefault();
    const { error } = await state.client.auth.signInWithPassword({ email: document.getElementById('auth-email').value.trim(), password: document.getElementById('auth-password').value });
    if (error) { const el = document.getElementById('auth-error'); el.textContent = 'אימייל או סיסמה שגויים'; el.classList.remove('hidden'); }
  });
  document.getElementById('btn-apply-update').addEventListener('click', () =&gt; state.waitingWorker ? state.waitingWorker.postMessage({ type: 'SKIP_WAITING' }) : window.location.reload());
  document.getElementById('tab-supermarket').addEventListener('click', () =&gt; setMode('supermarket'));
  document.getElementById('tab-regular').addEventListener('click', () =&gt; setMode('regular'));
  document.getElementById('btn-open-favorites').addEventListener('click', () =&gt; openModal('modal-favorites', renderFavorites));
  document.getElementById('btn-open-archive').addEventListener('click', () =&gt; openModal('modal-archive', renderArchive));
  document.getElementById('btn-open-settings').addEventListener('click', () =&gt; openModal('modal-settings', () =&gt; {
    document.getElementById('setting-branch').value = state.settings.branch_id;
    document.getElementById('setting-weight-toggle').checked = Boolean(state.settings.enable_weight);
  }));
  document.querySelectorAll('[data-close]').forEach(b =&gt; b.addEventListener('click', () =&gt; document.getElementById(b.dataset.close).classList.add('hidden')));
  const si = document.getElementById('super-search-input');
  si.addEventListener('focus', renderSearchDropdown); si.addEventListener('input', renderSearchDropdown);
  si.addEventListener('keydown', (e) =&gt; { if (e.key === 'Enter') { e.preventDefault(); window.addFreeSuperItem(); } });
  document.getElementById('btn-clear-search').addEventListener('click', clearSearch);
  document.getElementById('btn-new-regular-list').addEventListener('click', () =&gt; openModal('modal-new-list'));
  document.getElementById('btn-confirm-new-list').addEventListener('click', createRegularList);
  document.getElementById('btn-add-regular-item').addEventListener('click', addRegularItem);
  document.getElementById('btn-delete-regular-list').addEventListener('click', deleteActiveRegularList);
  document.getElementById('btn-save-note').addEventListener('click', saveNote);
  document.getElementById('btn-delete-note').addEventListener('click', deleteNote);
  document.getElementById('super-next-list-pill').addEventListener('click', () =&gt; { state.activeNextListScope = 'supermarket'; openModal('modal-next-list', renderNextListModal); });
  document.getElementById('regular-next-list-pill').addEventListener('click', () =&gt; { state.activeNextListScope = 'regular'; openModal('modal-next-list', renderNextListModal); });
  document.getElementById('btn-archive-super').addEventListener('click', () =&gt; archiveCurrentList('supermarket'));
  document.getElementById('btn-archive-regular').addEventListener('click', () =&gt; archiveCurrentList('regular'));
  document.getElementById('btn-save-settings').addEventListener('click', saveSettings);
  document.getElementById('btn-logout').addEventListener('click', async () =&gt; { await state.client.auth.signOut(); document.getElementById('modal-settings').classList.add('hidden'); });
}

function setMode(m) {
  state.mode = m;
  const s = m === 'supermarket';
  document.getElementById('tab-supermarket').classList.toggle('active', s);
  document.getElementById('tab-regular').classList.toggle('active', !s);
  document.getElementById('view-supermarket').classList.toggle('hidden', !s);
  document.getElementById('view-regular').classList.toggle('hidden', s);
  document.getElementById('super-bottom-bar').classList.toggle('hidden', !s);
  document.getElementById('regular-bottom-bar').classList.toggle('hidden', s);
  renderAll();
}
function openModal(id, fn) { if (fn) fn(); document.getElementById(id).classList.remove('hidden'); }
function clearSearch() { document.getElementById('super-search-input').value = ''; document.getElementById('super-search-results').classList.add('hidden'); }
function getSuperList() { return state.lists.find(l =&gt; l.list_type === 'supermarket'); }
function getRegularLists() { return state.lists.filter(l =&gt; l.list_type === 'regular'); }
function renderAll() {
  document.getElementById('header-branch-label').textContent = BRANCH_NAMES[state.settings.branch_id] || 'רמי לוי - רמלה';
  renderSupermarket(); renderRegular();
}
function renderSupermarket() {
  const sl = getSuperList(); const c = document.getElementById('super-categories-container'); const e = document.getElementById('super-empty-state');
  if (!sl) { c.innerHTML = ''; e.classList.remove('hidden'); return; }
  const all = state.items.filter(i =&gt; i.list_id === sl.id);
  const act = all.filter(i =&gt; !i.is_next_list); const mis = all.filter(i =&gt; i.is_next_list);
  document.getElementById('super-next-count').textContent = mis.length;
  document.getElementById('super-next-list-pill').classList.toggle('hidden', mis.length === 0);
  if (!act.length) { c.innerHTML = ''; e.classList.remove('hidden'); } else {
    e.classList.add('hidden');
    const cats = [...new Set(act.map(i =&gt; i.category))];
    c.innerHTML = cats.map(cat =&gt; `<div class="category-card" data-cat="${escapeHtml(cat)}"><div class="category-header"><span>${escapeHtml(cat)}</span><span>⋮⋮</span></div><div>${act.filter(i =&gt; i.category === cat).map(i =&gt; renderRow(i, true)).join('')}</div></div>`).join('');
  }
  const tot = act.reduce((s, i) =&gt; s + Number(i.price || 0) * Number(i.quantity || 1), 0);
  const crt = act.filter(i =&gt; i.is_checked).reduce((s, i) =&gt; s + Number(i.price || 0) * Number(i.quantity || 1), 0);
  document.getElementById('super-total-price').textContent = `₪${tot.toFixed(2)}`;
  document.getElementById('super-cart-price').textContent = `₪${crt.toFixed(2)}`;
  document.getElementById('super-progress-text').textContent = `${act.filter(i =&gt; i.is_checked).length}/${act.length} פריטים`;
}
function renderRow(it, sp) {
  const lp = (Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2);
  return `<div class="item-row ${it.is_checked ? 'checked' : ''}"><div class="item-main" onclick="toggleCheck('${it.id}')"><div class="item-checkbox">${it.is_checked ? '✓' : ''}</div><span>${sp ? getProductIcon(it.name, it.category) : '•'}</span><div><div class="item-name">${escapeHtml(it.name)}</div>${sp ? `<div class="item-price-line">₪${lp} ${it.is_estimated ? '<span class="est-badge">אומדן</span>' : ''}</div>` : ''}</div></div><div class="item-controls"><div class="qty-control"><button class="qty-btn" onclick="chgQty('${it.id}', 1)">+</button><span class="qty-val">${it.quantity}</span><button class="qty-btn" onclick="chgQty('${it.id}', -1)">-</button></div><button class="mini-icon-btn" onclick="openNote('${it.id}')">💬${it.note ? '<span class="note-dot"></span>' : ''}</button><button class="mini-icon-btn" onclick="markMis('${it.id}')" title="חסר">📅</button><button class="mini-icon-btn" onclick="togFav('${it.id}')" title="מועדף">★</button></div></div>`;
}
function renderRegular() {
  const rl = getRegularLists(); const bar = document.getElementById('regular-lists-bar'); const ctr = document.getElementById('regular-active-controls'); const box = document.getElementById('regular-items-container');
  if (!rl.length) { bar.innerHTML = ''; ctr.classList.add('hidden'); box.innerHTML = ''; document.getElementById('regular-empty-state').classList.remove('hidden'); return; }
  ctr.classList.remove('hidden'); document.getElementById('regular-empty-state').classList.add('hidden');
  if (!state.activeRegularListId || !rl.some(l =&gt; l.id === state.activeRegularListId)) state.activeRegularListId = rl[0].id;
  bar.innerHTML = rl.map(l =&gt; `<button class="list-chip ${l.id === state.activeRegularListId ? 'active' : ''}" onclick="state.activeRegularListId='${l.id}';renderRegular();">${escapeHtml(l.name)}</button>`).join('');
  const al = rl.find(l =&gt; l.id === state.activeRegularListId);
  const act = state.items.filter(i =&gt; i.list_id === al.id &amp;&amp; !i.is_next_list);
  box.innerHTML = act.map(i =&gt; renderRow(i, false)).join('');
  document.getElementById('regular-list-title-bottom').textContent = al.name;
  document.getElementById('regular-progress-text').textContent = `${act.filter(i =&gt; i.is_checked).length}/${act.length} נקנו`;
}
function renderSearchDropdown() {
  const raw = document.getElementById('super-search-input').value.trim(); const dd = document.getElementById('super-search-results');
  const cat = (state.pricesData.branches || {})[state.settings.branch_id] || [];
  const matches = !raw ? cat.slice(0, 6) : cat.filter(p =&gt; (p.name || '').toLowerCase().includes(raw.toLowerCase())).slice(0, 15);
  let html = raw ? `<div class="search-result-item" onclick="addFreeSuperItem()"><strong>+ הוסף "${escapeHtml(raw)}" כפריט חופשי</strong><span class="est-badge">אומדן</span></div>` : '';
  html += matches.map((p, i) =&gt; `<div class="search-result-item" onclick="addCatItem(${i}, '${escapeHtml(raw.toLowerCase())}')"><span>${escapeHtml(p.name)}</span><span class="search-result-price">₪${Number(p.price).toFixed(2)}</span></div>`).join('');
  dd.innerHTML = html; dd.classList.remove('hidden');
}
window.addCatItem = async (i, q) =&gt; {
  const cat = (state.pricesData.branches || {})[state.settings.branch_id] || [];
  const p = (!q ? cat.slice(0, 6) : cat.filter(x =&gt; (x.name || '').toLowerCase().includes(q)).slice(0, 15))[i];
  if (!p || !getSuperList()) return;
  await state.client.from('list_items').insert({ list_id: getSuperList().id, name: p.name, category: p.category, price: p.price, is_estimated: p.is_estimated, is_weighable: p.is_weighable, quantity: 1 });
  clearSearch();
};
window.addFreeSuperItem = async () =&gt; {
  const n = document.getElementById('super-search-input').value.trim(); if (!n || !getSuperList()) return;
  const g = guessCategoryAndEstimate(n);
  await state.client.from('list_items').insert({ list_id: getSuperList().id, name: n, category: g.category, price: g.price, is_estimated: true, is_weighable: g.weighable, quantity: 1 });
  clearSearch();
};
window.toggleCheck = async (id) =&gt; { const it = state.items.find(i =&gt; i.id === id); if (it) await state.client.from('list_items').update({ is_checked: !it.is_checked }).eq('id', id); };
window.chgQty = async (id, d) =&gt; {
  const it = state.items.find(i =&gt; i.id === id); if (!it) return;
  const n = Number(it.quantity) + d;
  if (n &lt;= 0) await state.client.from('list_items').delete().eq('id', id);
  else await state.client.from('list_items').update({ quantity: n }).eq('id', id);
};
window.markMis = async (id) =&gt; { await state.client.from('list_items').update({ is_next_list: true, is_checked: false }).eq('id', id); showToast('הועבר לרשימה הבאה'); };
window.togFav = async (id) =&gt; {
  const it = state.items.find(i =&gt; i.id === id); if (!it) return;
  await state.client.from('favorites').insert({ name: it.name, category: it.category, price: it.price, list_type: state.mode });
  showToast('נוסף למועדפים ★');
};
window.openNote = (id) =&gt; { const it = state.items.find(i =&gt; i.id === id); if (!it) return; state.editingNoteItemId = id; document.getElementById('note-textarea').value = it.note || ''; openModal('modal-note'); };
async function saveNote() { await state.client.from('list_items').update({ note: document.getElementById('note-textarea').value.trim() }).eq('id', state.editingNoteItemId); document.getElementById('modal-note').classList.add('hidden'); }
async function deleteNote() { await state.client.from('list_items').update({ note: '' }).eq('id', state.editingNoteItemId); document.getElementById('modal-note').classList.add('hidden'); }
async function createRegularList() { const n = document.getElementById('new-list-name').value.trim(); if (!n) return; await state.client.from('shopping_lists').insert({ name: n, list_type: 'regular' }); document.getElementById('modal-new-list').classList.add('hidden'); }
async function addRegularItem() { const n = document.getElementById('regular-add-input').value.trim(); if (!n || !state.activeRegularListId) return; document.getElementById('regular-add-input').value = ''; await state.client.from('list_items').insert({ list_id: state.activeRegularListId, name: n, category: 'כללי', quantity: 1 }); }
async function deleteActiveRegularList() { if (!state.activeRegularListId) return; await state.client.from('shopping_lists').delete().eq('id', state.activeRegularListId); state.activeRegularListId = null; }
function renderFavorites() { document.getElementById('favorites-list-container').innerHTML = state.favorites.map(f =&gt; `<div class="modal-list-row"><span>${escapeHtml(f.name)}</span></div>`).join('') || 'אין מועדפים'; }
function renderNextListModal() {
  const lid = state.activeNextListScope === 'supermarket' ? getSuperList()?.id : state.activeRegularListId;
  const mis = state.items.filter(i =&gt; i.list_id === lid &amp;&amp; i.is_next_list);
  document.getElementById('next-list-container').innerHTML = mis.map(i =&gt; `<div class="modal-list-row"><span>${escapeHtml(i.name)}</span><button class="btn-ghost-danger" onclick="state.client.from('list_items').delete().eq('id','${i.id}')">×</button></div>`).join('') || 'אין פריטים ממתינים';
}
async function archiveCurrentList(sc) {
  const l = sc === 'supermarket' ? getSuperList() : state.lists.find(x =&gt; x.id === state.activeRegularListId); if (!l) return;
  const act = state.items.filter(i =&gt; i.list_id === l.id &amp;&amp; !i.is_next_list); if (!act.length) return;
  const tot = sc === 'supermarket' ? act.reduce((s, i) =&gt; s + Number(i.price || 0) * Number(i.quantity || 1), 0) : 0;
  await state.client.from('archives').insert({ list_name: l.name, list_type: sc, total_price: tot, items_json: act });
  await state.client.from('list_items').delete().eq('list_id', l.id).eq('is_next_list', false);
  await state.client.from('list_items').update({ is_next_list: false }).eq('list_id', l.id).eq('is_next_list', true);
  showToast('הועבר לארכיון');
}
function renderArchive() { document.getElementById('archive-list-container').innerHTML = state.archives.map(a =&gt; `<div class="archive-card"><div class="archive-card-head"><strong>${escapeHtml(a.list_name)}</strong><span>₪${Number(a.total_price).toFixed(2)}</span></div></div>`).join('') || 'הארכיון ריק'; }
async function saveSettings() {
  await state.client.from('app_settings').update({ branch_id: document.getElementById('setting-branch').value, enable_weight: document.getElementById('setting-weight-toggle').checked }).eq('id', 'main');
  document.getElementById('modal-settings').classList.add('hidden');
  showToast('נשמר');
}