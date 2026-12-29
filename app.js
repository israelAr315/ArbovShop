// =========================================================================
// ArbovShop - app.js (v1.0.0)
// חשוב: מלא כאן את כתובת ה-Data API ואת המפתח מ-API Keys ב-Supabase!
// =========================================================================
const SUPABASE_URL = 'https://glylfzktvfodxmhlqbqd.supabase.co';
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
  client: null,
  session: null,
  mode: 'supermarket',
  settings: {
    branch_id: 'rami_levy_ramla',
    refresh_day: 3,
    refresh_hour: 8,
    enable_weight: false,
    category_order: ['פירות וירקות', 'גבינות ומוצרי חלב', 'בשר ודגים', 'מאפים ולחמים', 'מזווה וכללי']
  },
  lists: [],
  activeRegularListId: null,
  items: [],
  favorites: [],
  archives: [],
  catalog: [],
  catalogSource: 'fallback',
  catalogUpdatedAt: null,
  searchMatches: [],
  editingNoteItemId: null,
  activeNextListScope: 'supermarket',
  expandedArchiveId: null,
  waitingWorker: null
};

let toastTimer = null;
function showToast(msg) {
  const wrap = document.getElementById('toast-container');
  if (!wrap) return;
  wrap.innerHTML = `<div class="toast">${escapeHtml(msg)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { wrap.innerHTML = ''; }, 3500);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeHebrew(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/["'״׳\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getProductIcon(name, category) {
  const n = (name || '').toLowerCase();
  if (n.includes('פיצה')) return '🍕';
  if (n.includes('עגבני')) return '🍅';
  if (n.includes('מלפפון')) return '🥒';
  if (n.includes('אבוקדו')) return '🥑';
  if (n.includes('תפוח')) return '🍎';
  if (n.includes('בננ')) return '🍌';
  if (n.includes('ביצ')) return '🥚';
  if (n.includes('חלב') || n.includes('יוגורט') || n.includes('גמדים')) return '🥛';
  if (n.includes('גבינ') || n.includes('קוטג')) return '🧀';
  if (n.includes('עוף') || n.includes('שניצל')) return '🍗';
  if (n.includes('דג') || n.includes('סלמון')) return '🐟';
  if (n.includes('לחם') || n.includes('פית')) return '🍞';
  if (category === 'פירות וירקות') return '🥗';
  if (category === 'גבינות ומוצרי חלב') return '🥛';
  if (category === 'בשר ודגים') return '🍗';
  if (category === 'מאפים ולחמים') return '🥖';
  return '🧺';
}

function guessCategoryAndEstimate(name) {
  const n = (name || '').toLowerCase();
  if (/(עגבני|מלפפון|אבוקדו|תפוח|בננ|גזר|בצל|חסה|פלפל|לימון|תפוז|תות|ירק|פרי|תפוחי אדמה)/.test(n)) {
    return { category: 'פירות וירקות', price: 9.90, weighable: true };
  }
  if (/(חלב|גבינ|קוטג|יוגורט|שמנת|חמאה|מעדן|גמדים|מילקי|דנונה|שוקו|ביצ)/.test(n)) {
    return { category: 'גבינות ומוצרי חלב', price: 11.90, weighable: false };
  }
  if (/(עוף|בשר|שניצל|הודו|טחון|סלמון|דג|קבב|המבורגר|נקניק)/.test(n)) {
    return { category: 'בשר ודגים', price: 39.90, weighable: true };
  }
  if (/(לחם|פית|לחמני|חלה|בגט|בורקס|עוגה|מאפה|פיצה)/.test(n)) {
    return { category: 'מאפים ולחמים', price: 16.90, weighable: false };
  }
  return { category: 'מזווה וכללי', price: 14.90, weighable: false };
}

function saveOfflineCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      settings: state.settings,
      lists: state.lists,
      items: state.items,
      favorites: state.favorites,
      archives: state.archives
    }));
  } catch {}
}

function loadOfflineCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    Object.assign(state, {
      settings: { ...state.settings, ...(d.settings || {}) },
      lists: d.lists || [],
      items: d.items || [],
      favorites: d.favorites || [],
      archives: d.archives || []
    });
  } catch {}
}

async function loadBranchCatalog(branchId) {
  const bId = branchId || state.settings.branch_id || 'rami_levy_ramla';
  // 1. טען קובץ מחירים אמיתי של הסניף שנמשך מהרשת
  try {
    const res = await fetch(`./data/prices_${bId}.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.items) && json.items.length > 0) {
        state.catalog = json.items;
        state.catalogSource = json.store_label || bId;
        state.catalogUpdatedAt = json.updated_at || null;
        updatePricesLabel();
        return;
      }
    }
  } catch {}

  // 2. גיבוי: נסה קובץ prices.json המאוחד
  try {
    const res = await fetch(`./data/prices.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      const branches = json.branches || {};
      state.catalog = (branches[bId] && branches[bId].length > 0)
        ? branches[bId]
        : (json.default_catalog || []);
      state.catalogSource = 'קטלוג בסיסי (יש להריץ עדכון מחירים ב-Actions)';
      state.catalogUpdatedAt = json.updated_at || null;
      updatePricesLabel();
    }
  } catch {}
}

function updatePricesLabel() {
  const el = document.getElementById('prices-last-updated');
  if (!el) return;
  const count = state.catalog.length;
  const dt = state.catalogUpdatedAt
    ? new Date(state.catalogUpdatedAt).toLocaleDateString('he-IL')
    : 'לא ידוע';
  el.textContent = `מקור: ${state.catalogSource} • ${count.toLocaleString('he-IL')} מוצרים (${dt})`;
}

window.addEventListener('DOMContentLoaded', async () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            state.waitingWorker = w;
            document.getElementById('update-banner').classList.remove('hidden');
          }
        });
      });
    }).catch(() => {});
  }

  window.addEventListener('online', () => document.getElementById('offline-banner').classList.add('hidden'));
  window.addEventListener('offline', () => document.getElementById('offline-banner').classList.remove('hidden'));

  bindUIEvents();
  await loadBranchCatalog(state.settings.branch_id);

  if (!SUPABASE_URL || SUPABASE_URL.includes('YOUR_SUPABASE')) {
    const el = document.getElementById('auth-error');
    el.textContent = 'יש למלא את SUPABASE_URL ו-SUPABASE_ANON_KEY בקובץ app.js';
    el.classList.remove('hidden');
    return;
  }

  state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: { session } } = await state.client.auth.getSession();
  if (session) onAuthenticated(session);
  state.client.auth.onAuthStateChange((_e, s) => {
    if (s) onAuthenticated(s);
    else {
      document.getElementById('auth-screen').classList.remove('hidden');
      document.getElementById('app-shell').classList.add('hidden');
    }
  });
});

async function ensureSuperList() {
  let sl = getSuperList();
  if (sl) return sl;
  await fetchAllData();
  sl = getSuperList();
  if (sl) return sl;

  const { data, error } = await state.client
    .from('shopping_lists')
    .insert({ name: 'קניות בסופר', list_type: 'supermarket' })
    .select()
    .single();

  if (error) {
    showToast('שגיאת Supabase: ' + error.message);
    return null;
  }
  if (data) {
    state.lists.push(data);
    return data;
  }
  return null;
}

async function onAuthenticated(session) {
  state.session = session;
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  loadOfflineCache();
  await fetchAllData();
  await ensureSuperList();
  await loadBranchCatalog(state.settings.branch_id);

  state.client.channel('arbovshop-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'list_items' }, async () => { await fetchAllData(); renderAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_lists' }, async () => { await fetchAllData(); renderAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'favorites' }, async () => { await fetchAllData(); renderAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'archives' }, async () => { await fetchAllData(); renderAll(); })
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
    if (lr.error) showToast('שגיאת קריאה מ-Supabase: ' + lr.error.message);
    if (sr.data) state.settings = { ...state.settings, ...sr.data };
    if (lr.data) state.lists = lr.data;
    if (ir.data) state.items = ir.data;
    if (fr.data) state.favorites = fr.data;
    if (ar.data) state.archives = ar.data;
    saveOfflineCache();
  } catch (err) {
    showToast('שגיאת תקשורת: ' + (err.message || err));
  }
}

function bindUIEvents() {
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('auth-error');
    errEl.classList.add('hidden');
    const { error } = await state.client.auth.signInWithPassword({
      email: document.getElementById('auth-email').value.trim(),
      password: document.getElementById('auth-password').value
    });
    if (error) {
      errEl.textContent = error.message;
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('btn-apply-update').addEventListener('click', () => {
    if (state.waitingWorker) state.waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    window.location.reload();
  });

  document.getElementById('tab-supermarket').addEventListener('click', () => setMode('supermarket'));
  document.getElementById('tab-regular').addEventListener('click', () => setMode('regular'));
  document.getElementById('btn-open-favorites').addEventListener('click', () => openModal('modal-favorites', renderFavorites));
  document.getElementById('btn-open-archive').addEventListener('click', () => openModal('modal-archive', renderArchive));
  document.getElementById('btn-open-settings').addEventListener('click', () => openModal('modal-settings', () => {
    document.getElementById('setting-branch').value = state.settings.branch_id;
    document.getElementById('setting-refresh-day').value = String(state.settings.refresh_day ?? 3);
    document.getElementById('setting-refresh-hour').value = String(state.settings.refresh_hour ?? 8);
    document.getElementById('setting-weight-toggle').checked = Boolean(state.settings.enable_weight);
    updatePricesLabel();
  }));

  document.querySelectorAll('[data-close]').forEach(b =>
    b.addEventListener('click', () => document.getElementById(b.dataset.close).classList.add('hidden'))
  );

  const si = document.getElementById('super-search-input');
  si.addEventListener('focus', renderSearchDropdown);
  si.addEventListener('input', renderSearchDropdown);
  si.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      window.addFreeSuperItem();
    }
  });
  document.getElementById('btn-clear-search').addEventListener('click', clearSearch);

  document.addEventListener('click', (e) => {
    const wrap = document.querySelector('.search-wrapper');
    const dd = document.getElementById('super-search-results');
    if (wrap && dd && !wrap.contains(e.target)) dd.classList.add('hidden');
  });

  document.getElementById('btn-new-regular-list').addEventListener('click', () => {
    document.getElementById('new-list-name').value = '';
    openModal('modal-new-list');
  });
  document.getElementById('btn-confirm-new-list').addEventListener('click', createRegularList);
  document.getElementById('btn-add-regular-item').addEventListener('click', addRegularItem);
  document.getElementById('regular-add-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addRegularItem(); }
  });
  document.getElementById('btn-delete-regular-list').addEventListener('click', deleteActiveRegularList);
  document.getElementById('btn-save-note').addEventListener('click', saveNote);
  document.getElementById('btn-delete-note').addEventListener('click', deleteNote);
  document.getElementById('super-next-list-pill').addEventListener('click', () => {
    state.activeNextListScope = 'supermarket';
    openModal('modal-next-list', renderNextListModal);
  });
  document.getElementById('regular-next-list-pill').addEventListener('click', () => {
    state.activeNextListScope = 'regular';
    openModal('modal-next-list', renderNextListModal);
  });
  document.getElementById('btn-archive-super').addEventListener('click', () => archiveCurrentList('supermarket'));
  document.getElementById('btn-archive-regular').addEventListener('click', () => archiveCurrentList('regular'));
  document.getElementById('btn-save-settings').addEventListener('click', saveSettings);
  document.getElementById('btn-logout').addEventListener('click', async () => {
    await state.client.auth.signOut();
    document.getElementById('modal-settings').classList.add('hidden');
  });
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

function openModal(id, fn) {
  if (fn) fn();
  document.getElementById(id).classList.remove('hidden');
}

function clearSearch() {
  document.getElementById('super-search-input').value = '';
  document.getElementById('btn-clear-search').classList.add('hidden');
  document.getElementById('super-search-results').classList.add('hidden');
}

function getSuperList() {
  return state.lists.find(l => l.list_type === 'supermarket');
}

function getRegularLists() {
  return state.lists.filter(l => l.list_type === 'regular');
}

function renderAll() {
  document.getElementById('header-branch-label').textContent = BRANCH_NAMES[state.settings.branch_id] || 'רמי לוי - רמלה';
  renderSupermarket();
  renderRegular();
}

function renderSupermarket() {
  const sl = getSuperList();
  const c = document.getElementById('super-categories-container');
  const e = document.getElementById('super-empty-state');
  if (!sl) {
    c.innerHTML = '';
    e.classList.remove('hidden');
    return;
  }
  const all = state.items.filter(i => i.list_id === sl.id);
  const act = all.filter(i => !i.is_next_list);
  const mis = all.filter(i => i.is_next_list);
  document.getElementById('super-next-count').textContent = mis.length;
  document.getElementById('super-next-list-pill').classList.toggle('hidden', mis.length === 0);

  if (!act.length) {
    c.innerHTML = '';
    e.classList.remove('hidden');
  } else {
    e.classList.add('hidden');
    const cats = [...new Set(act.map(i => i.category))];
    c.innerHTML = cats.map(cat => `
      <div class="category-card" data-cat="${escapeHtml(cat)}">
        <div class="category-header"><span>${escapeHtml(cat)}</span><span>⋮⋮</span></div>
        <div>${act.filter(i => i.category === cat).map(i => renderRow(i, true)).join('')}</div>
      </div>
    `).join('');
  }

  const tot = act.reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 1), 0);
  const crt = act.filter(i => i.is_checked).reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 1), 0);
  document.getElementById('super-total-price').textContent = `₪${tot.toFixed(2)}`;
  document.getElementById('super-cart-price').textContent = `₪${crt.toFixed(2)}`;
  document.getElementById('super-progress-text').textContent = `${act.filter(i => i.is_checked).length}/${act.length} פריטים`;
}

function renderRow(it, sp) {
  const lp = (Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2);
  const qtyText = (sp && state.settings.enable_weight && it.is_weighable) ? `${it.quantity} ק"ג` : it.quantity;
  return `
    <div class="item-row ${it.is_checked ? 'checked' : ''}">
      <div class="item-main" onclick="toggleCheck('${it.id}')">
        <div class="item-checkbox">${it.is_checked ? '✓' : ''}</div>
        <span>${sp ? getProductIcon(it.name, it.category) : '•'}</span>
        <div>
          <div class="item-name">${escapeHtml(it.name)}</div>
          ${sp ? `<div class="item-price-line">₪${lp} ${it.is_estimated ? '<span class="est-badge">אומדן</span>' : ''}</div>` : ''}
        </div>
      </div>
      <div class="item-controls">
        <div class="qty-control">
          <button class="qty-btn" onclick="chgQty('${it.id}', 1)">+</button>
          <span class="qty-val">${qtyText}</span>
          <button class="qty-btn" onclick="chgQty('${it.id}', -1)">-</button>
        </div>
        <div style="display:flex;gap:4px;">
          <button class="mini-icon-btn" onclick="openNote('${it.id}')" title="הערה">💬${it.note ? '<span class="note-dot"></span>' : ''}</button>
          <button class="mini-icon-btn" onclick="markMis('${it.id}')" title="חסר - לרשימה הבאה">📅</button>
          <button class="mini-icon-btn" onclick="togFav('${it.id}')" title="הוסף למועדפים">★</button>
        </div>
      </div>
    </div>
  `;
}

function renderRegular() {
  const rl = getRegularLists();
  const bar = document.getElementById('regular-lists-bar');
  const ctr = document.getElementById('regular-active-controls');
  const box = document.getElementById('regular-items-container');
  if (!rl.length) {
    bar.innerHTML = '';
    ctr.classList.add('hidden');
    box.innerHTML = '';
    document.getElementById('regular-empty-state').classList.remove('hidden');
    return;
  }
  ctr.classList.remove('hidden');
  document.getElementById('regular-empty-state').classList.add('hidden');
  if (!state.activeRegularListId || !rl.some(l => l.id === state.activeRegularListId)) {
    state.activeRegularListId = rl[0].id;
  }
  bar.innerHTML = rl.map(l =>
    `<button class="list-chip ${l.id === state.activeRegularListId ? 'active' : ''}" onclick="state.activeRegularListId='${l.id}';renderRegular();">${escapeHtml(l.name)}</button>`
  ).join('');
  const al = rl.find(l => l.id === state.activeRegularListId);
  const all = state.items.filter(i => i.list_id === al.id);
  const act = all.filter(i => !i.is_next_list);
  const mis = all.filter(i => i.is_next_list);
  document.getElementById('regular-next-count').textContent = mis.length;
  document.getElementById('regular-next-list-pill').classList.toggle('hidden', mis.length === 0);
  box.innerHTML = act.map(i => renderRow(i, false)).join('');
  document.getElementById('regular-list-title-bottom').textContent = al.name;
  document.getElementById('regular-progress-text').textContent = `${act.filter(i => i.is_checked).length}/${act.length} נקנו`;
}

function renderSearchDropdown() {
  const raw = document.getElementById('super-search-input').value.trim();
  const dd = document.getElementById('super-search-results');
  const clearBtn = document.getElementById('btn-clear-search');
  clearBtn.classList.toggle('hidden', raw.length === 0);

  const qNorm = normalizeHebrew(raw);
  const tokens = qNorm.split(' ').filter(Boolean);

  let matches = [];
  if (!tokens.length) {
    matches = state.catalog.slice(0, 8);
  } else {
    matches = state.catalog.filter(p => {
      const hay = normalizeHebrew(`${p.name} ${p.category}`);
      return tokens.every(t => hay.includes(t) || (t.endsWith('ה') && hay.includes(t.slice(0, -1))));
    }).slice(0, 20);
  }
  state.searchMatches = matches;

  let html = '';
  if (raw) {
    const g = guessCategoryAndEstimate(raw);
    html += `
      <div class="search-result-item search-result-free" onclick="addFreeSuperItem()">
        <div class="search-result-left">
          <span>➕</span>
          <div>
            <div class="search-result-title">הוסף "${escapeHtml(raw)}" כפריט חופשי</div>
            <div class="search-result-meta">${escapeHtml(g.category)}</div>
          </div>
        </div>
        <div class="search-result-right">
          <span class="search-result-price">₪${g.price.toFixed(2)}</span>
          <span class="est-badge">אומדן</span>
        </div>
      </div>
    `;
  }

  html += matches.map((p, idx) => `
    <div class="search-result-item" onclick="addCatItem(${idx})">
      <div class="search-result-left">
        <span>${getProductIcon(p.name, p.category)}</span>
        <div>
          <div class="search-result-title">${escapeHtml(p.name)}</div>
          <div class="search-result-meta">${escapeHtml(p.category)}</div>
        </div>
      </div>
      <div class="search-result-right">
        <span class="search-result-price">₪${Number(p.price).toFixed(2)}</span>
        ${p.is_estimated ? '<span class="est-badge">אומדן</span>' : ''}
      </div>
    </div>
  `).join('');

  dd.innerHTML = html;
  dd.classList.remove('hidden');
}

window.addCatItem = async (idx) => {
  const p = state.searchMatches[idx];
  if (!p) return showToast('המוצר לא נמצא');
  const sl = await ensureSuperList();
  if (!sl) return;
  const { error } = await state.client.from('list_items').insert({
    list_id: sl.id,
    name: p.name,
    category: p.category || 'מזווה וכללי',
    barcode: p.barcode || null,
    price: Number(p.price || 0),
    is_estimated: Boolean(p.is_estimated),
    is_weighable: Boolean(p.is_weighable),
    quantity: 1
  });
  if (error) return showToast('שגיאה בהוספה: ' + error.message);
  clearSearch();
  await fetchAllData();
  renderAll();
  showToast(`"${p.name}" נוסף לרשימה`);
};

window.addFreeSuperItem = async () => {
  const n = document.getElementById('super-search-input').value.trim();
  if (!n) return;
  const sl = await ensureSuperList();
  if (!sl) return;
  const g = guessCategoryAndEstimate(n);
  const { error } = await state.client.from('list_items').insert({
    list_id: sl.id,
    name: n,
    category: g.category,
    price: g.price,
    is_estimated: true,
    is_weighable: g.weighable,
    quantity: 1
  });
  if (error) return showToast('שגיאה בהוספה: ' + error.message);
  clearSearch();
  await fetchAllData();
  renderAll();
  showToast(`"${n}" נוסף לרשימה`);
};

window.toggleCheck = async (id) => {
  const it = state.items.find(i => i.id === id);
  if (!it) return;
  const { error } = await state.client.from('list_items').update({ is_checked: !it.is_checked }).eq('id', id);
  if (error) return showToast('שגיאה: ' + error.message);
  await fetchAllData();
  renderAll();
};

window.chgQty = async (id, d) => {
  const it = state.items.find(i => i.id === id);
  if (!it) return;
  const step = (state.settings.enable_weight && it.is_weighable) ? 0.5 : 1;
  const next = Math.round((Number(it.quantity) + d * step) * 100) / 100;
  let error;
  if (next <= 0) {
    ({ error } = await state.client.from('list_items').delete().eq('id', id));
  } else {
    ({ error } = await state.client.from('list_items').update({ quantity: next }).eq('id', id));
  }
  if (error) return showToast('שגיאה: ' + error.message);
  await fetchAllData();
  renderAll();
};

window.markMis = async (id) => {
  const { error } = await state.client.from('list_items').update({ is_next_list: true, is_checked: false }).eq('id', id);
  if (error) return showToast('שגיאה: ' + error.message);
  await fetchAllData();
  renderAll();
  showToast('הועבר לרשימה הבאה');
};

window.togFav = async (id) => {
  const it = state.items.find(i => i.id === id);
  if (!it) return;
  const { error } = await state.client.from('favorites').insert({
    name: it.name,
    category: it.category,
    price: it.price,
    is_estimated: Boolean(it.is_estimated),
    is_weighable: Boolean(it.is_weighable),
    list_type: state.mode
  });
  if (error) return showToast('שגיאה: ' + error.message);
  await fetchAllData();
  showToast('נוסף למועדפים ★');
};

window.addFavToList = async (favId) => {
  const f = state.favorites.find(x => x.id === favId);
  if (!f) return;
  const targetListId = state.mode === 'supermarket' ? (await ensureSuperList())?.id : state.activeRegularListId;
  if (!targetListId) return showToast('יש ליצור רשימה קודם');
  const { error } = await state.client.from('list_items').insert({
    list_id: targetListId,
    name: f.name,
    category: f.category || 'מזווה וכללי',
    price: Number(f.price || 0),
    is_estimated: Boolean(f.is_estimated),
    is_weighable: Boolean(f.is_weighable),
    quantity: 1
  });
  if (error) return showToast('שגיאה: ' + error.message);
  await fetchAllData();
  renderAll();
  showToast(`"${f.name}" נוסף לרשימה`);
};

window.delFav = async (favId) => {
  await state.client.from('favorites').delete().eq('id', favId);
  await fetchAllData();
  renderFavorites();
};

window.openNote = (id) => {
  const it = state.items.find(i => i.id === id);
  if (!it) return;
  state.editingNoteItemId = id;
  document.getElementById('note-modal-title').textContent = `הערה: ${it.name}`;
  document.getElementById('note-textarea').value = it.note || '';
  openModal('modal-note');
};

async function saveNote() {
  await state.client.from('list_items').update({ note: document.getElementById('note-textarea').value.trim() }).eq('id', state.editingNoteItemId);
  document.getElementById('modal-note').classList.add('hidden');
  await fetchAllData();
  renderAll();
}

async function deleteNote() {
  await state.client.from('list_items').update({ note: '' }).eq('id', state.editingNoteItemId);
  document.getElementById('modal-note').classList.add('hidden');
  await fetchAllData();
  renderAll();
}

async function createRegularList() {
  const n = document.getElementById('new-list-name').value.trim();
  if (!n) return;
  const { data, error } = await state.client.from('shopping_lists').insert({ name: n, list_type: 'regular' }).select().single();
  if (error) return showToast('שגיאה: ' + error.message);
  if (data) state.activeRegularListId = data.id;
  document.getElementById('modal-new-list').classList.add('hidden');
  await fetchAllData();
  renderAll();
}

async function addRegularItem() {
  const input = document.getElementById('regular-add-input');
  const n = input.value.trim();
  if (!n || !state.activeRegularListId) return;
  input.value = '';
  const { error } = await state.client.from('list_items').insert({
    list_id: state.activeRegularListId,
    name: n,
    category: 'כללי',
    quantity: 1
  });
  if (error) return showToast('שגיאה: ' + error.message);
  await fetchAllData();
  renderAll();
}

async function deleteActiveRegularList() {
  if (!state.activeRegularListId) return;
  await state.client.from('shopping_lists').delete().eq('id', state.activeRegularListId);
  state.activeRegularListId = null;
  await fetchAllData();
  renderAll();
}

function renderFavorites() {
  const box = document.getElementById('favorites-list-container');
  if (!state.favorites.length) {
    box.innerHTML = '<div class="helper-text">אין עדיין פריטים מועדפים. לחץ ★ ליד פריט ברשימה כדי לשמור.</div>';
    return;
  }
  box.innerHTML = state.favorites.map(f => `
    <div class="modal-list-row">
      <span>${escapeHtml(f.name)}</span>
      <div style="display:flex;gap:6px;">
        <button class="btn-small-primary" onclick="addFavToList('${f.id}')">+ הוסף</button>
        <button class="btn-ghost-danger" onclick="delFav('${f.id}')">×</button>
      </div>
    </div>
  `).join('');
}

function renderNextListModal() {
  const lid = state.activeNextListScope === 'supermarket' ? getSuperList()?.id : state.activeRegularListId;
  const mis = state.items.filter(i => i.list_id === lid && i.is_next_list);
  const box = document.getElementById('next-list-container');
  if (!mis.length) {
    box.innerHTML = '<div class="helper-text">אין פריטים ממתינים.</div>';
    return;
  }
  box.innerHTML = mis.map(i => `
    <div class="modal-list-row">
      <span>${escapeHtml(i.name)}</span>
      <button class="btn-ghost-danger" onclick="delNextItem('${i.id}')">×</button>
    </div>
  `).join('');
}

window.delNextItem = async (id) => {
  await state.client.from('list_items').delete().eq('id', id);
  await fetchAllData();
  renderNextListModal();
  renderAll();
};

async function archiveCurrentList(sc) {
  const l = sc === 'supermarket' ? getSuperList() : state.lists.find(x => x.id === state.activeRegularListId);
  if (!l) return;
  const act = state.items.filter(i => i.list_id === l.id && !i.is_next_list);
  if (!act.length) return showToast('אין פריטים להעברה לארכיון');
  const tot = sc === 'supermarket' ? act.reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 1), 0) : 0;
  await state.client.from('archives').insert({
    list_name: l.name,
    list_type: sc,
    branch_name: sc === 'supermarket' ? (BRANCH_NAMES[state.settings.branch_id] || '') : '',
    total_price: tot,
    items_json: act
  });
  await state.client.from('list_items').delete().eq('list_id', l.id).eq('is_next_list', false);
  await state.client.from('list_items').update({ is_next_list: false }).eq('list_id', l.id).eq('is_next_list', true);
  await fetchAllData();
  renderAll();
  showToast('הועבר לארכיון');
}

function renderArchive() {
  const box = document.getElementById('archive-list-container');
  if (!state.archives.length) {
    box.innerHTML = '<div class="helper-text">הארכיון ריק כרגע.</div>';
    return;
  }
  box.innerHTML = state.archives.map(a => {
    const isOpen = state.expandedArchiveId === a.id;
    const dt = a.archived_at ? new Date(a.archived_at).toLocaleDateString('he-IL') : '';
    const items = Array.isArray(a.items_json) ? a.items_json : [];
    return `
      <div class="archive-card">
        <div class="archive-card-head" onclick="state.expandedArchiveId = state.expandedArchiveId === '${a.id}' ? null : '${a.id}'; renderArchive();">
          <div>
            <strong>${escapeHtml(a.list_name)}</strong>
            <div class="helper-text" style="margin:2px 0 0;">${dt}${a.branch_name ? ' • ' + escapeHtml(a.branch_name) : ''} • ${items.length} פריטים</div>
          </div>
          <strong>${a.list_type === 'supermarket' ? '₪' + Number(a.total_price || 0).toFixed(2) : ''}</strong>
        </div>
        ${isOpen ? `
          <div class="archive-items-wrap">
            ${items.map(it => `<div class="archive-item-line"><span>${escapeHtml(it.name)} × ${it.quantity || 1}</span><span>${a.list_type === 'supermarket' ? '₪' + (Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2) : ''}</span></div>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

async function saveSettings() {
  const newBranch = document.getElementById('setting-branch').value;
  const newDay = Number(document.getElementById('setting-refresh-day').value);
  const newHour = Number(document.getElementById('setting-refresh-hour').value);
  const newWeight = document.getElementById('setting-weight-toggle').checked;
  const { error } = await state.client.from('app_settings').update({
    branch_id: newBranch,
    refresh_day: newDay,
    refresh_hour: newHour,
    enable_weight: newWeight
  }).eq('id', 'main');
  if (error) return showToast('שגיאה בשמירה: ' + error.message);
  state.settings.branch_id = newBranch;
  state.settings.refresh_day = newDay;
  state.settings.refresh_hour = newHour;
  state.settings.enable_weight = newWeight;
  await loadBranchCatalog(newBranch);
  document.getElementById('modal-settings').classList.add('hidden');
  renderAll();
  showToast('ההגדרות נשמרו');
}
