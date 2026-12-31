
const SUPABASE_URL = 'https://glylfzktvfodxmhlqbqd.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ia6SIDh8bXTDcIpFN9gCzA_FaXgzKd7';
const CACHE_KEY = 'arbovshop_offline_state_v22';
const QUEUE_KEY = 'arbovshop_pending_ops_v22';
const DEFAULT_CATEGORIES = [
  'פירות וירקות',
  'גבינות ומוצרי חלב',
  'בשר ודגים',
  'מאפים ולחמים',
  'קפואים',
  'שימורים',
  'מוצרי תינוקות',
  'ניקיון וטואלטיקה',
  'שתייה וחטיפים',
  'מזווה וכללי'
];

const categoryStyles = {
  'פירות וירקות': { headerBg: 'bg-pastelGreenBg', headerText: 'text-pastelGreen', icon: '🥗' },
  'גבינות ומוצרי חלב': { headerBg: 'bg-pastelBlueBg', headerText: 'text-pastelBlue', icon: '🥛' },
  'בשר ודגים': { headerBg: 'bg-pastelPinkBg', headerText: 'text-pastelPink', icon: '🍗' },
  'מאפים ולחמים': { headerBg: 'bg-pastelBeigeBg', headerText: 'text-pastelBeige', icon: '🥖' },
  'קפואים': { headerBg: 'bg-sky-100', headerText: 'text-sky-700', icon: '❄️' },
  'שימורים': { headerBg: 'bg-orange-100', headerText: 'text-orange-700', icon: '🥫' },
  'מוצרי תינוקות': { headerBg: 'bg-rose-100', headerText: 'text-rose-700', icon: '👶' },
  'ניקיון וטואלטיקה': { headerBg: 'bg-teal-100', headerText: 'text-teal-700', icon: '🧼' },
  'שתייה וחטיפים': { headerBg: 'bg-indigo-100', headerText: 'text-indigo-700', icon: '🥤' },
  'מזווה וכללי': { headerBg: 'bg-pastelLavenderBg', headerText: 'text-pastelLavender', icon: '🧺' }
};

const state = {
  client: null,
  mode: 'supermarket',
  settings: {
    enable_weight: false,
    category_order: [...DEFAULT_CATEGORIES]
  },
  lists: [],
  activeRegularListId: null,
  items: [],
  favorites: [],
  archives: [],
  collapsedCategories: {},
  draggingCategory: null,
  editingItem: null,
  movingItemId: null,
  renamingCategory: null,
  editingNoteItemId: null,
  activeNextListScope: 'supermarket',
  openMenuId: null,
  expandedArchiveId: null,
  waitingWorker: null,
  isFlushing: false,
  syncTimer: null
};

function genUUID() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, '&#39;');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('app-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function getCategoryStyle(cat) {
  return categoryStyles[cat] || { headerBg: 'bg-pastelLavenderBg', headerText: 'text-pastelLavender', icon: '📦' };
}

function getProductIcon(name, category) {
  const n = (name || '').toLowerCase();
  if (/(חיתול|מטרנה|סימילאק|נוטרילון|מוצץ|בקבוק תינוק|מחית|גרבר|משחת החתלה|מגבונים לתינוק)/.test(n)) return '👶';
  if (/(גליד|ארטיק|קפוא|שניצל תירס|צ'יפס קפוא|אפונה קפואה)/.test(n)) return '❄️';
  if (/(שימור|רסק עגבניות|טונה|חמוצים|מלפפון חמוץ|תירס מתוק|אפונה וגזר|חומוס גרגירים)/.test(n)) return '🥫';
  if (/(נקניק|נקניקיות|סלמי|פסטרמה)/.test(n)) return '🌭';
  if (/(המבורגר|בורגר|קבב)/.test(n)) return '🍔';
  if (/(עגבני)/.test(n)) return '🍅';
  if (/(מלפפון)/.test(n)) return '🥒';
  if (/(בצל)/.test(n)) return '🧅';
  if (/(שום)/.test(n)) return '🧄';
  if (/(תפוח אדמה|תפו"א|תפוא|צ'יפס)/.test(n)) return '🥔';
  if (/(גזר)/.test(n)) return '🥕';
  if (/(אבוקדו)/.test(n)) return '🥑';
  if (/(פלפל|גמבה)/.test(n)) return '🫑';
  if (/(חציל)/.test(n)) return '🍆';
  if (/(תירס)/.test(n)) return '🌽';
  if (/(ברוקולי)/.test(n)) return '🥦';
  if (/(חסה|כרוב|תרד|סלט)/.test(n)) return '🥬';
  if (/(תפוח)/.test(n)) return '🍎';
  if (/(בננ)/.test(n)) return '🍌';
  if (/(תות)/.test(n)) return '🍓';
  if (/(תפוז|קלמנטינ|מנדרינ)/.test(n)) return '🍊';
  if (/(לימון)/.test(n)) return '🍋';
  if (/(אבטיח)/.test(n)) return '🍉';
  if (/(ענב)/.test(n)) return '🍇';
  if (/(אגס)/.test(n)) return '🍐';
  if (/(אפרסק|נקטרינ)/.test(n)) return '🍑';
  if (/(דובדב)/.test(n)) return '🍒';
  if (/(אננס)/.test(n)) return '🍍';
  if (/(מנגו)/.test(n)) return '🥭';
  if (/(קוקוס)/.test(n)) return '🥥';
  if (/(זית)/.test(n)) return '🫒';
  if (/(ביצ)/.test(n)) return '🥚';
  if (/(חלב|יוגורט|גמדים|מילקי|שמנת|מעדן|דנונה|דניאלה)/.test(n)) return '🥛';
  if (/(גבינ|קוטג|עמק|צהובה|מוצרלה|פטה|בולגרית)/.test(n)) return '🧀';
  if (/(חמאה)/.test(n)) return '🧈';
  if (/(עוף|שניצל|פרגית|כנפיים|הודו)/.test(n)) return '🍗';
  if (/(בשר|סטייק|אנטריקוט|טחון|אסאדו)/.test(n)) return '🥩';
  if (/(דג|סלמון|אמנון|דניס)/.test(n)) return '🐟';
  if (/(פיצה)/.test(n)) return '🍕';
  if (/(לחם|חלה|בגט|לחמני)/.test(n)) return '🍞';
  if (/(פית)/.test(n)) return '🫓';
  if (/(קרואסון|בורקס|רוגלך|מאפה)/.test(n)) return '🥐';
  if (/(עוגה|עוגיות|ביסקוויט)/.test(n)) return '🍪';
  if (/(שוקולד|חטיף|במבה|ביסלי)/.test(n)) return '🍫';
  if (/(פסטה|ספגטי|מקרוני|פתיתים)/.test(n)) return '🍝';
  if (/(אורז)/.test(n)) return '🍚';
  if (/(מים|סודה|שתיה|קולה|מיץ|כוסות)/.test(n)) return '🥤';
  if (/(קפה|נס קפה)/.test(n)) return '☕';
  if (/(תה)/.test(n)) return '🍵';
  if (/(יין)/.test(n)) return '🍷';
  if (/(בירה)/.test(n)) return '🍺';
  if (/(נייר טואלט|מגבון|מגבונים|סבון|שמפו|אבקת כביסה|מרכך|סמרטוט|אקונומיקה|ספוג)/.test(n)) return '🧼';
  return getCategoryStyle(category).icon;
}

function guessCategory(name) {
  const n = (name || '').toLowerCase();
  if (/(חיתול|מטרנה|סימילאק|נוטרילון|מוצץ|בקבוק תינוק|מחית|גרבר|משחת החתלה|תינוק)/.test(n)) {
    return { category: 'מוצרי תינוקות', weighable: false, matched: true };
  }
  if (/(קפוא|קפואה|קפואים|גליד|ארטיק|פיצה קפואה|שניצל תירס|בצק עלים|מלאווח|ג'חנון)/.test(n)) {
    return { category: 'קפואים', weighable: false, matched: true };
  }
  if (/(שימור|רסק עגבניות|טונה|חמוצים|מלפפון חמוץ|תירס שימורים|זיתים|שעועית ברוטב|עגבניות מרוסקות)/.test(n)) {
    return { category: 'שימורים', weighable: false, matched: true };
  }
  if (/(נייר טואלט|סבון|שמפו|מרכך|אבקת כביסה|ג'ל כביסה|אקונומיקה|סמרטוט|ספוג|מגבונים|משחת שיניים|דאודורנט|נוזל כלים)/.test(n)) {
    return { category: 'ניקיון וטואלטיקה', weighable: false, matched: true };
  }
  if (/(מים|קולה|סודה|מיץ|בירה|יין|במבה|ביסלי|שוקולד|חטיף|צ'יפס שקית|דוריטוס|פופקורן)/.test(n)) {
    return { category: 'שתייה וחטיפים', weighable: false, matched: true };
  }
  if (/(עגבני|מלפפון|אבוקדו|תפוח|בננ|גזר|בצל|שום|חסה|פלפל|גמבה|חציל|לימון|תפוז|תות|ירק|פרי|תפו"א|תפוא|כרוב|ברוקולי|ענב|אבטיח|אגס|מנגו|אפרסק)/.test(n)) {
    return { category: 'פירות וירקות', weighable: true, matched: true };
  }
  if (/(חלב|גבינ|קוטג|יוגורט|שמנת|חמאה|מעדן|גמדים|מילקי|דנונה|דניאלה|שוקו|ביצ|אשל|לבן)/.test(n)) {
    return { category: 'גבינות ומוצרי חלב', weighable: false, matched: true };
  }
  if (/(עוף|בשר|שניצל|הודו|טחון|סלמון|דג|קבב|המבורגר|נקניק|פרגית|סטייק|פסטרמה|סלמי)/.test(n)) {
    return { category: 'בשר ודגים', weighable: true, matched: true };
  }
  if (/(לחם|פית|לחמני|חלה|בגט|בורקס|עוגה|עוגיות|מאפה|פיצה|קרואסון|רוגלך)/.test(n)) {
    return { category: 'מאפים ולחמים', weighable: false, matched: true };
  }
  if (/(פסטה|ספגטי|אורז|פתיתים|קמח|סוכר|מלח|שמן|קפה|תה|קטשופ|מיונז|טחינה|דבש|ריבה|קורנפלקס|שיבולת שועל)/.test(n)) {
    return { category: 'מזווה וכללי', weighable: false, matched: true };
  }
  return { category: 'מזווה וכללי', weighable: false, matched: false };
}

// ==================== OFFLINE CACHE & SYNC QUEUE ====================
function saveOfflineCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      settings: state.settings,
      lists: state.lists,
      items: state.items,
      favorites: state.favorites,
      archives: state.archives,
      collapsedCategories: state.collapsedCategories
    }));
  } catch {}
}

function loadOfflineCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.settings) state.settings = { ...state.settings, ...d.settings };
    if (Array.isArray(d.lists)) state.lists = d.lists;
    if (Array.isArray(d.items)) state.items = d.items;
    if (Array.isArray(d.favorites)) state.favorites = d.favorites;
    if (Array.isArray(d.archives)) state.archives = d.archives;
    if (d.collapsedCategories) state.collapsedCategories = d.collapsedCategories;
  } catch {}
}

function getPendingOps() {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); }
  catch { return []; }
}

function setPendingOps(ops) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(ops)); } catch {}
}

function enqueueOp(op) {
  const ops = getPendingOps();
  ops.push(op);
  setPendingOps(ops);
  updateSyncStatusLabel();
  flushPendingOps();
}

function updateSyncStatusLabel() {
  const el = document.getElementById('header-sync-status');
  const banner = document.getElementById('offline-banner');
  const pending = getPendingOps().length;
  if (banner) banner.classList.toggle('hidden', navigator.onLine);
  if (!el) return;
  if (!navigator.onLine) {
    el.className = 'text-[11px] text-amber-600 font-medium flex items-center gap-1';
    el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block"></span><span>${pending > 0 ? `אופליין • ${pending} ממתינים` : 'מצב אופליין'}</span>`;
  } else if (pending > 0) {
    el.className = 'text-[11px] text-sky-600 font-medium flex items-center gap-1';
    el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-sky-500 inline-block"></span><span>מסנכרן...</span>`;
  } else {
    el.className = 'hidden';
    el.innerHTML = '';
  }
}

async function runSingleOp(op) {
  const c = state.client;
  if (!c) throw new Error('no client');
  let res;
  if (op.action === 'insert') {
    res = await c.from(op.table).upsert(op.payload);
  } else if (op.action === 'update') {
    let q = c.from(op.table).update(op.payload);
    for (const [k, v] of Object.entries(op.match || {})) q = q.eq(k, v);
    res = await q;
  } else if (op.action === 'delete') {
    let q = c.from(op.table).delete();
    for (const [k, v] of Object.entries(op.match || {})) q = q.eq(k, v);
    res = await q;
  }
  if (res && res.error) throw res.error;
}

async function flushPendingOps() {
  if (state.isFlushing || !state.client || !navigator.onLine) return;
  const ops = getPendingOps();
  if (!ops.length) {
    updateSyncStatusLabel();
    return;
  }
  state.isFlushing = true;
  updateSyncStatusLabel();
  try {
    while (true) {
      const current = getPendingOps();
      if (!current.length) break;
      await runSingleOp(current[0]);
      current.shift();
      setPendingOps(current);
    }
  } catch (err) {
    console.warn('Sync paused, will retry:', err?.message || err);
  } finally {
    state.isFlushing = false;
    updateSyncStatusLabel();
  }
}

function scheduleRemoteRefresh() {
  if (getPendingOps().length > 0 || state.isFlushing) return;
  clearTimeout(state.syncTimer);
  state.syncTimer = setTimeout(async () => {
    if (getPendingOps().length > 0 || state.isFlushing) return;
    await fetchAllData();
    renderAll();
  }, 400);
}

function ensureCategoryOrderValid() {
  if (!Array.isArray(state.settings.category_order) || !state.settings.category_order.length) {
    state.settings.category_order = [...DEFAULT_CATEGORIES];
  } else {
    DEFAULT_CATEGORIES.forEach(c => {
      if (!state.settings.category_order.includes(c)) state.settings.category_order.push(c);
    });
  }
}

function getSuperList() {
  return state.lists.find(l => l.list_type === 'supermarket');
}

function getRegularLists() {
  return state.lists.filter(l => l.list_type === 'regular');
}

function ensureLocalSuperList() {
  let sl = getSuperList();
  if (sl) return sl;
  sl = { id: genUUID(), name: 'רשימת קניות', list_type: 'supermarket', created_at: new Date().toISOString() };
  state.lists.push(sl);
  saveOfflineCache();
  enqueueOp({ table: 'shopping_lists', action: 'insert', payload: { id: sl.id, name: sl.name, list_type: 'supermarket' } });
  return sl;
}

async function fetchAllData() {
  if (!state.client || !navigator.onLine) return;
  try {
    const [sr, lr, ir, fr, ar] = await Promise.all([
      state.client.from('app_settings').select('*').eq('id', 'main').maybeSingle(),
      state.client.from('shopping_lists').select('*').order('created_at', { ascending: true }),
      state.client.from('list_items').select('*').order('created_at', { ascending: true }),
      state.client.from('favorites').select('*').order('created_at', { ascending: true }),
      state.client.from('archives').select('*').order('archived_at', { ascending: false })
    ]);
    if (getPendingOps().length > 0) return;
    if (sr.data) {
      state.settings = {
        ...state.settings,
        ...sr.data,
        category_order: Array.isArray(sr.data.category_order) && sr.data.category_order.length
          ? sr.data.category_order
          : [...DEFAULT_CATEGORIES]
      };
      ensureCategoryOrderValid();
    }
    if (lr.data && lr.data.length) state.lists = lr.data;
    if (ir.data) state.items = ir.data;
    if (fr.data) state.favorites = fr.data;
    if (ar.data) state.archives = ar.data;
    saveOfflineCache();
  } catch (err) {
    console.warn('Background fetch skipped:', err?.message || err);
  }
}

// ==================== STARTUP ====================
window.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            state.waitingWorker = w;
            document.getElementById('update-banner')?.classList.remove('hidden');
          }
        });
      });
    }).catch(() => {});
  }

  document.getElementById('btn-apply-update')?.addEventListener('click', () => {
    if (state.waitingWorker) state.waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    window.location.reload();
  });

  window.addEventListener('online', () => {
    updateSyncStatusLabel();
    flushPendingOps().then(() => fetchAllData().then(renderAll));
  });
  window.addEventListener('offline', updateSyncStatusLabel);

  loadOfflineCache();
  ensureCategoryOrderValid();
  ensureLocalSuperList();
  renderAll();

  if (!SUPABASE_URL || SUPABASE_URL.includes('YOUR_SUPABASE')) {
    showToast('חסרים פרטי Supabase בקובץ app.js');
    return;
  }

  if (window.supabase && typeof window.supabase.createClient === 'function') {
    state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    flushPendingOps().then(async () => {
      await fetchAllData();
      ensureLocalSuperList();
      renderAll();
    });

    state.client.channel('arbovshop-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'list_items' }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_lists' }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'favorites' }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'archives' }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, scheduleRemoteRefresh)
      .subscribe();

    setInterval(() => {
      if (getPendingOps().length > 0 && navigator.onLine) flushPendingOps();
    }, 15000);
  }
});

// ==================== MODALS & NAVIGATION ====================
function closeAllModals() {
  ['modal-note', 'modal-favorites', 'modal-archive', 'modal-settings', 'modal-next-list', 'modal-new-list', 'modal-edit-item', 'modal-move-category', 'modal-rename-category']
    .forEach(id => document.getElementById(id)?.classList.add('hidden'));
}

function openModal(name) {
  closeAllModals();
  const el = document.getElementById(`modal-${name}`);
  if (!el) return;
  if (name === 'favorites') renderFavorites();
  if (name === 'archive') renderArchive();
  if (name === 'settings') {
    const wt = document.getElementById('setting-weight-toggle');
    if (wt) wt.checked = Boolean(state.settings.enable_weight);
  }
  el.classList.remove('hidden');
}

function setMode(mode) {
  state.mode = mode;
  state.openMenuId = null;
  closeAllModals();

  const isSuper = mode === 'supermarket';
  document.getElementById('view-supermarket').classList.toggle('hidden', !isSuper);
  document.getElementById('view-regular').classList.toggle('hidden', isSuper);
  document.getElementById('bottom-bar-super').classList.toggle('hidden', !isSuper);
  document.getElementById('bottom-bar-regular').classList.toggle('hidden', isSuper || !state.activeRegularListId);

  const tabSuper = document.getElementById('tab-supermarket');
  const tabReg = document.getElementById('tab-regular');
  if (isSuper) {
    tabSuper.className = 'flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition bg-pastelBlueBg text-pastelBlue border-sky-200';
    tabReg.className = 'flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition bg-appBg text-slate-500 border-slate-200';
  } else {
    tabReg.className = 'flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition bg-pastelLavenderBg text-pastelLavender border-purple-200';
    tabSuper.className = 'flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition bg-appBg text-slate-500 border-slate-200';
  }

  renderAll();
}

// ==================== LONG PRESS HELPER ====================
let longPressTimer = null;
let suppressNextClick = false;

function startLongPress(callback) {
  cancelLongPress();
  longPressTimer = setTimeout(() => {
    suppressNextClick = true;
    callback();
    setTimeout(() => { suppressNextClick = false; }, 350);
  }, 500);
}

function cancelLongPress() {
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

// ==================== LIVE PREVIEW & ADD ====================
function updateLivePreview() {
  const val = document.getElementById('super-search').value.trim();
  const iconEl = document.getElementById('live-icon-preview');
  const hintEl = document.getElementById('live-category-hint');
  const catNameEl = document.getElementById('live-category-name');
  if (!val) {
    iconEl.textContent = '🛒';
    hintEl.classList.add('hidden');
    return;
  }
  const g = guessCategory(val);
  iconEl.textContent = getProductIcon(val, g.category);
  catNameEl.textContent = g.category;
  hintEl.classList.remove('hidden');
}

function addFreeSuperItem() {
  const input = document.getElementById('super-search');
  const name = input.value.trim();
  if (!name) return;

  const sl = ensureLocalSuperList();
  const existing = state.items.find(i => i.list_id === sl.id && !i.is_next_list && i.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    existing.quantity = Number(existing.quantity || 1) + 1;
    saveOfflineCache();
    renderAll();
    showToast(`כמות "${existing.name}" עודכנה ל-${existing.quantity}`);
    enqueueOp({ table: 'list_items', action: 'update', match: { id: existing.id }, payload: { quantity: existing.quantity } });
  } else {
    const guess = guessCategory(name);
    const newItem = {
      id: genUUID(),
      list_id: sl.id,
      name,
      category: guess.category,
      price: 0,
      is_estimated: false,
      is_weighable: guess.weighable,
      quantity: 1,
      is_checked: false,
      is_next_list: false,
      note: '',
      created_at: new Date().toISOString()
    };
    state.items.push(newItem);
    saveOfflineCache();
    renderAll();
    showToast(`${getProductIcon(name, guess.category)} "${name}" נוסף ל${guess.category}`);
    enqueueOp({ table: 'list_items', action: 'insert', payload: newItem });
  }

  input.value = '';
  updateLivePreview();
}

// ==================== RENDER MAIN LIST ====================
function renderSupermarket() {
  const sl = getSuperList();
  const container = document.getElementById('super-categories');
  if (!sl || !container) return;

  const all = state.items.filter(i => i.list_id === sl.id);
  const activeItems = all.filter(i => !i.is_next_list);
  const missingItems = all.filter(i => i.is_next_list);

  document.getElementById('super-missing-count').textContent = missingItems.length;
  document.getElementById('super-missing-pill').classList.toggle('hidden', missingItems.length === 0);

  if (!activeItems.length) {
    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
        <div class="text-2xl mb-2">🛒</div>
        <div class="text-sm font-bold text-slate-700">הרשימה ריקה כרגע</div>
        <p class="text-xs text-slate-500 mt-1">הקלד שם מוצר למעלה או הוסף מהמועדפים (★).</p>
      </div>
    `;
  } else {
    ensureCategoryOrderValid();
    activeItems.forEach(i => {
      if (!state.settings.category_order.includes(i.category)) {
        state.settings.category_order.push(i.category);
      }
    });
    const presentCategories = state.settings.category_order.filter(cat => activeItems.some(i => i.category === cat));

    container.innerHTML = presentCategories.map((cat) => {
      const style = getCategoryStyle(cat);
      const items = activeItems.filter(i => i.category === cat);
      const isCollapsed = Boolean(state.collapsedCategories[cat]);
      const safeCat = escapeAttr(cat);

      return `
        <div class="category-card bg-white rounded-2xl border border-slate-200 shadow-sm transition-all"
             data-cat="${safeCat}"
             draggable="true"
             ondragstart="handleCatDragStart(event, '${safeCat}')"
             ondragover="handleCatDragOver(event)"
             ondrop="handleCatDrop(event, '${safeCat}')"
             ondragend="handleCatDragEnd(event)">
          <div class="px-2.5 py-2 ${isCollapsed ? 'rounded-2xl' : 'rounded-t-2xl'} ${style.headerBg} ${style.headerText} flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0 flex-1">
              <span title="גרור לשינוי סדר"
                ontouchstart="handleCatTouchStart(event, '${safeCat}')"
                ontouchmove="handleCatTouchMove(event)"
                ontouchend="handleCatTouchEnd(event)"
                class="cursor-grab active:cursor-grabbing px-1 py-1 opacity-60 hover:opacity-100 touch-none select-none shrink-0 text-sm leading-none">⋮⋮</span>
              <div
                title="לחיצה ארוכה לשינוי שם הקטגוריה"
                oncontextmenu="return false;"
                onmousedown="startLongPress(() => openRenameCategoryModal('${safeCat}'))"
                onmouseup="cancelLongPress()"
                onmouseleave="cancelLongPress()"
                ontouchstart="startLongPress(() => openRenameCategoryModal('${safeCat}'))"
                ontouchend="cancelLongPress()"
                ontouchmove="cancelLongPress()"
                class="flex items-center gap-1.5 min-w-0 flex-1 text-right font-bold text-sm py-0.5 cursor-pointer select-none">
                <span class="text-base leading-none shrink-0">${style.icon}</span>
                <span class="truncate">${escapeHtml(cat)}</span>
              </div>
            </div>
            <button onclick="toggleCollapseCategory('${safeCat}')" title="${isCollapsed ? 'הרחב קטגוריה' : 'מזער קטגוריה'}"
              class="w-7 h-7 rounded-lg hover:bg-black/5 flex items-center justify-center shrink-0 transition">
              <svg class="w-4 h-4 transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
          </div>
          <div class="${isCollapsed ? 'hidden' : 'divide-y divide-slate-100'}">
            ${items.map(item => renderSuperItemRow(item)).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  const checkedCount = activeItems.filter(i => i.is_checked).length;
  document.getElementById('super-total-count').textContent = `${activeItems.length} פריטים ברשימה`;
  document.getElementById('super-checked-count').textContent = `${checkedCount}/${activeItems.length} בעגלה`;
}

function isStarred(name) {
  return state.favorites.some(f => f.name.toLowerCase() === String(name || '').toLowerCase());
}

function renderSuperItemRow(item) {
  const qtyDisplay = (state.settings.enable_weight && item.is_weighable) ? `${item.quantity} ק"ג` : item.quantity;
  const productIcon = getProductIcon(item.name, item.category);
  const menuKey = `super_${item.id}`;
  const isMenuOpen = state.openMenuId === menuKey;
  const starred = isStarred(item.name);

  return `
    <div class="px-3.5 py-3 transition-colors last:rounded-b-2xl ${item.is_checked ? 'bg-emerald-50/70' : 'bg-white'}">
      <div
        onclick="if(!suppressNextClick) toggleCheck('${item.id}')"
        oncontextmenu="return false;"
        onmousedown="startLongPress(() => openEditItemModal('supermarket', '${item.id}'))"
        onmouseup="cancelLongPress()"
        onmouseleave="cancelLongPress()"
        ontouchstart="startLongPress(() => openEditItemModal('supermarket', '${item.id}'))"
        ontouchend="cancelLongPress()"
        ontouchmove="cancelLongPress()"
        title="לחיצה לסימון • לחיצה ארוכה לשינוי שם"
        class="flex items-center justify-between gap-2.5 cursor-pointer select-none">
        <div class="flex items-center gap-2.5 flex-1 min-w-0">
          <div class="w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition ${item.is_checked ? 'bg-pastelGreen border-pastelGreen text-white' : 'border-slate-300 bg-white'}">
            ${item.is_checked ? `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` : ''}
          </div>
          <span class="text-xl leading-none shrink-0">${productIcon}</span>
          <div class="text-sm font-semibold leading-snug break-words ${item.is_checked ? 'line-through text-slate-400 font-normal' : 'text-slate-800'}">
            ${escapeHtml(item.name)}
          </div>
        </div>
      </div>

      <div class="mt-2.5 pr-7 flex items-center justify-between gap-2 ${item.is_checked ? 'opacity-70' : ''}">
        <div class="flex items-center gap-2">
          <div class="flex items-center bg-slate-100 rounded-xl p-0.5 border border-slate-200/70">
            <button onclick="changeQty('${item.id}', 1, true)" class="w-7 h-7 rounded-lg bg-white text-slate-700 font-bold text-sm shadow-sm flex items-center justify-center active:scale-95">+</button>
            <span class="min-w-[30px] text-center text-xs font-bold px-1.5 text-slate-700">${qtyDisplay}</span>
            <button onclick="changeQty('${item.id}', -1, true)" class="w-7 h-7 rounded-lg bg-white text-slate-700 font-bold text-sm shadow-sm flex items-center justify-center active:scale-95">-</button>
          </div>
          <button onclick="openNoteModal('${item.id}')" title="הערה" class="relative w-8 h-8 rounded-xl bg-slate-50 border border-slate-200/70 hover:bg-slate-100 text-slate-500 flex items-center justify-center">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            ${item.note ? `<span class="absolute top-1 left-1 w-2.5 h-2.5 rounded-full bg-pastelPink border-2 border-white"></span>` : ''}
          </button>
        </div>

        <div class="relative item-menu-wrap">
          <button onclick="toggleItemMenu(event, '${menuKey}')" title="אפשרויות נוספות" class="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/>
            </svg>
          </button>
          ${isMenuOpen ? `
            <div class="absolute left-0 top-full mt-1 w-44 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-30">
              <button onclick="openMoveCategoryModal('${item.id}')" class="w-full px-3 py-2 text-right text-xs font-medium text-slate-700 hover:bg-sky-50 flex items-center gap-2">
                <svg class="w-4 h-4 text-pastelBlue shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                </svg>
                <span>העבר לקטגוריה</span>
              </button>
              <button onclick="markMissing('${item.id}')" class="w-full px-3 py-2 text-right text-xs font-medium text-slate-700 hover:bg-amber-50 flex items-center gap-2">
                <svg class="w-4 h-4 text-pastelBeige shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                  <line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                  <line x1="12" y1="14" x2="12" y2="18"/><line x1="10" y1="16" x2="14" y2="16"/>
                </svg>
                <span>חסר (לרשימה הבאה)</span>
              </button>
              <button onclick="toggleStar('${item.id}')" class="w-full px-3 py-2 text-right text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                <svg class="w-4 h-4 shrink-0 ${starred ? 'text-amber-400' : 'text-slate-400'}" viewBox="0 0 24 24" fill="${starred ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
                <span>${starred ? 'הסר ממועדפים' : 'הוסף למועדפים'}</span>
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

// ==================== CATEGORY COLLAPSE, DRAG & RENAME ====================
function toggleCollapseCategory(cat) {
  state.collapsedCategories[cat] = !state.collapsedCategories[cat];
  saveOfflineCache();
  renderSupermarket();
}

function reorderCategories(fromCat, toCat) {
  if (!fromCat || !toCat || fromCat === toCat) return;
  const order = [...state.settings.category_order];
  const fromIdx = order.indexOf(fromCat);
  const toIdx = order.indexOf(toCat);
  if (fromIdx === -1 || toIdx === -1) return;
  order.splice(fromIdx, 1);
  order.splice(toIdx, 0, fromCat);
  state.settings.category_order = order;
  saveOfflineCache();
  renderSupermarket();
  showToast(`"${fromCat}" הועברה`);
  enqueueOp({ table: 'app_settings', action: 'update', match: { id: 'main' }, payload: { category_order: order } });
}

function handleCatDragStart(e, cat) {
  state.draggingCategory = cat;
  e.dataTransfer.effectAllowed = 'move';
  e.currentTarget.classList.add('opacity-50', 'ring-2', 'ring-pastelBlue');
}

function handleCatDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function handleCatDrop(e, targetCat) {
  e.preventDefault();
  if (state.draggingCategory && state.draggingCategory !== targetCat) {
    reorderCategories(state.draggingCategory, targetCat);
  }
}

function handleCatDragEnd(e) {
  state.draggingCategory = null;
  e.currentTarget.classList.remove('opacity-50', 'ring-2', 'ring-pastelBlue');
}

let touchDragTargetCat = null;
function handleCatTouchStart(e, cat) {
  state.draggingCategory = cat;
  touchDragTargetCat = cat;
  const card = e.currentTarget.closest('.category-card');
  if (card) card.classList.add('opacity-60', 'ring-2', 'ring-pastelBlue');
}

function handleCatTouchMove(e) {
  if (!state.draggingCategory) return;
  e.preventDefault();
  const touch = e.touches[0];
  const el = document.elementFromPoint(touch.clientX, touch.clientY);
  const card = el ? el.closest('.category-card') : null;
  if (card && card.dataset.cat) touchDragTargetCat = card.dataset.cat;
}

function handleCatTouchEnd() {
  const fromCat = state.draggingCategory;
  const toCat = touchDragTargetCat;
  state.draggingCategory = null;
  touchDragTargetCat = null;
  if (fromCat && toCat && fromCat !== toCat) {
    reorderCategories(fromCat, toCat);
  } else {
    renderSupermarket();
  }
}

function openRenameCategoryModal(cat) {
  state.renamingCategory = cat;
  closeAllModals();
  const input = document.getElementById('rename-category-input');
  input.value = cat;
  document.getElementById('modal-rename-category').classList.remove('hidden');
  setTimeout(() => { input.focus(); input.select(); }, 50);
}

function saveCategoryRename() {
  const oldName = state.renamingCategory;
  const newName = document.getElementById('rename-category-input').value.trim();
  if (!oldName || !newName || oldName === newName) {
    closeAllModals();
    return;
  }

  if (categoryStyles[oldName] && !categoryStyles[newName]) {
    categoryStyles[newName] = { ...categoryStyles[oldName] };
  }
  if (state.collapsedCategories[oldName]) {
    state.collapsedCategories[newName] = true;
    delete state.collapsedCategories[oldName];
  }

  const order = [...state.settings.category_order];
  const idx = order.indexOf(oldName);
  if (idx !== -1) {
    if (order.includes(newName)) order.splice(idx, 1);
    else order[idx] = newName;
  }
  state.settings.category_order = order;

  state.items.forEach(item => { if (item.category === oldName) item.category = newName; });
  state.favorites.forEach(fav => { if (fav.category === oldName) fav.category = newName; });

  state.renamingCategory = null;
  closeAllModals();
  saveOfflineCache();
  renderAll();
  showToast(`הקטגוריה שונתה ל-"${newName}"`);

  enqueueOp({ table: 'app_settings', action: 'update', match: { id: 'main' }, payload: { category_order: order } });
  enqueueOp({ table: 'list_items', action: 'update', match: { category: oldName }, payload: { category: newName } });
  enqueueOp({ table: 'favorites', action: 'update', match: { category: oldName }, payload: { category: newName } });
}

// ==================== EDIT ITEM (LONG PRESS) & MOVE CATEGORY (3-DOTS) ====================
function openEditItemModal(scope, id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  state.editingItem = { scope, id };
  state.openMenuId = null;
  closeAllModals();
  const input = document.getElementById('edit-item-name-input');
  input.value = item.name;
  document.getElementById('modal-edit-item').classList.remove('hidden');
  setTimeout(() => { input.focus(); input.select(); }, 50);
}

function saveEditItem() {
  if (!state.editingItem) return;
  const { scope, id } = state.editingItem;
  const item = state.items.find(i => i.id === id);
  if (!item) return;

  const newName = document.getElementById('edit-item-name-input').value.trim();
  if (!newName) return;

  item.name = newName;
  let movedToCat = null;
  if (scope === 'supermarket') {
    const guess = guessCategory(newName);
    if (guess.matched && guess.category !== item.category) {
      item.category = guess.category;
      item.is_weighable = guess.weighable;
      movedToCat = guess.category;
    }
  }

  state.editingItem = null;
  closeAllModals();
  saveOfflineCache();
  renderAll();
  showToast(movedToCat ? `"${item.name}" הועבר אוטומטית ל${movedToCat}` : `שם המוצר עודכן ל-"${item.name}"`);
  enqueueOp({ table: 'list_items', action: 'update', match: { id: item.id }, payload: { name: item.name, category: item.category, is_weighable: item.is_weighable } });
}

function openMoveCategoryModal(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  state.movingItemId = id;
  state.openMenuId = null;
  closeAllModals();

  document.getElementById('move-category-title').textContent = `העבר "${item.name}" לקטגוריה`;
  const listEl = document.getElementById('move-category-list');
  ensureCategoryOrderValid();
  listEl.innerHTML = state.settings.category_order.map(cat => {
    const style = getCategoryStyle(cat);
    const isCurrent = cat === item.category;
    const safeCat = escapeAttr(cat);
    return `
      <button onclick="confirmMoveItemCategory('${safeCat}')" class="w-full px-3.5 py-2.5 rounded-2xl border flex items-center justify-between text-right transition ${isCurrent ? 'bg-pastelBlueBg border-sky-200 text-pastelBlue font-bold' : 'bg-appBg border-slate-200 text-slate-700 hover:bg-slate-100 font-medium'}">
        <span class="flex items-center gap-2 text-xs">
          <span class="text-base leading-none">${style.icon}</span>
          <span>${escapeHtml(cat)}</span>
        </span>
        ${isCurrent ? '<span class="text-[11px]">נוכחית ✓</span>' : '<span class="text-xs text-slate-400">←</span>'}
      </button>
    `;
  }).join('');

  document.getElementById('modal-move-category').classList.remove('hidden');
}

function confirmMoveItemCategory(targetCat) {
  const item = state.items.find(i => i.id === state.movingItemId);
  if (!item) return;
  item.category = targetCat;
  state.movingItemId = null;
  closeAllModals();
  saveOfflineCache();
  renderAll();
  showToast(`"${item.name}" הועבר ל${targetCat}`);
  enqueueOp({ table: 'list_items', action: 'update', match: { id: item.id }, payload: { category: targetCat } });
}

// ==================== REGULAR LISTS ====================
function renderRegular() {
  const rls = getRegularLists();
  const chipsWrap = document.getElementById('regular-chips');
  const noListsEl = document.getElementById('regular-no-lists-state');
  const activeSection = document.getElementById('regular-active-section');
  const bottomBarReg = document.getElementById('bottom-bar-regular');

  if (!rls.length) {
    chipsWrap.innerHTML = '';
    noListsEl.classList.remove('hidden');
    activeSection.classList.add('hidden');
    if (state.mode === 'regular') bottomBarReg.classList.add('hidden');
    return;
  }

  if (!state.activeRegularListId || !rls.some(l => l.id === state.activeRegularListId)) {
    state.activeRegularListId = rls[0].id;
  }

  noListsEl.classList.add('hidden');
  activeSection.classList.remove('hidden');
  if (state.mode === 'regular') bottomBarReg.classList.remove('hidden');

  chipsWrap.innerHTML = rls.map(list => {
    const isActive = list.id === state.activeRegularListId;
    return `
      <div onclick="selectRegularList('${list.id}')" class="inline-flex items-center gap-1.5 pr-3 pl-1.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer whitespace-nowrap transition ${isActive ? 'bg-pastelLavenderBg text-pastelLavender border-purple-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
        <span>${escapeHtml(list.name)}</span>
        <button onclick="deleteRegularList(event, '${list.id}')" title="מחק רשימה" class="w-4 h-4 rounded-full hover:bg-black/10 flex items-center justify-center text-xs leading-none">×</button>
      </div>
    `;
  }).join('');

  const activeList = rls.find(l => l.id === state.activeRegularListId);
  const all = state.items.filter(i => i.list_id === activeList.id);
  const listItems = all.filter(i => !i.is_next_list);
  const missingItems = all.filter(i => i.is_next_list);

  document.getElementById('regular-missing-count').textContent = missingItems.length;
  document.getElementById('regular-missing-pill').classList.toggle('hidden', missingItems.length === 0);

  const card = document.getElementById('regular-items-card');
  if (!listItems.length) {
    card.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">הרשימה "${escapeHtml(activeList.name)}" ריקה כרגע. הוסף פריט למעלה.</div>`;
  } else {
    card.innerHTML = listItems.map(item => {
      const icon = getProductIcon(item.name, 'מזווה וכללי');
      const menuKey = `reg_${item.id}`;
      const isMenuOpen = state.openMenuId === menuKey;
      const starred = isStarred(item.name);
      return `
        <div class="px-3.5 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl ${item.is_checked ? 'bg-emerald-50/70' : 'bg-white'}">
          <div
            onclick="if(!suppressNextClick) toggleCheck('${item.id}')"
            oncontextmenu="return false;"
            onmousedown="startLongPress(() => openEditItemModal('regular', '${item.id}'))"
            onmouseup="cancelLongPress()"
            onmouseleave="cancelLongPress()"
            ontouchstart="startLongPress(() => openEditItemModal('regular', '${item.id}'))"
            ontouchend="cancelLongPress()"
            ontouchmove="cancelLongPress()"
            class="flex items-center gap-2.5 cursor-pointer select-none">
            <div class="w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition ${item.is_checked ? 'bg-pastelGreen border-pastelGreen text-white' : 'border-slate-300 bg-white'}">
              ${item.is_checked ? `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` : ''}
            </div>
            <span class="text-lg leading-none shrink-0">${icon}</span>
            <div class="text-sm font-semibold leading-snug break-words flex-1 ${item.is_checked ? 'line-through text-slate-400 font-normal' : 'text-slate-800'}">
              ${escapeHtml(item.name)}
            </div>
          </div>

          <div class="mt-2.5 pr-7 flex items-center justify-between gap-2 ${item.is_checked ? 'opacity-70' : ''}">
            <div class="flex items-center gap-2">
              <div class="flex items-center bg-slate-100 rounded-xl p-0.5 border border-slate-200/70">
                <button onclick="changeQty('${item.id}', 1, false)" class="w-7 h-7 rounded-lg bg-white text-slate-700 font-bold text-sm shadow-sm flex items-center justify-center active:scale-95">+</button>
                <span class="min-w-[28px] text-center text-xs font-bold px-1.5 text-slate-700">${item.quantity}</span>
                <button onclick="changeQty('${item.id}', -1, false)" class="w-7 h-7 rounded-lg bg-white text-slate-700 font-bold text-sm shadow-sm flex items-center justify-center active:scale-95">-</button>
              </div>
              <button onclick="openNoteModal('${item.id}')" title="הערה" class="relative w-8 h-8 rounded-xl bg-slate-50 border border-slate-200/70 hover:bg-slate-100 text-slate-500 flex items-center justify-center">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
                ${item.note ? `<span class="absolute top-1 left-1 w-2.5 h-2.5 rounded-full bg-pastelPink border-2 border-white"></span>` : ''}
              </button>
            </div>
            <div class="relative item-menu-wrap">
              <button onclick="toggleItemMenu(event, '${menuKey}')" class="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/>
                </svg>
              </button>
              ${isMenuOpen ? `
                <div class="absolute left-0 top-full mt-1 w-44 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-30">
                  <button onclick="markMissing('${item.id}')" class="w-full px-3 py-2 text-right text-xs font-medium text-slate-700 hover:bg-amber-50 flex items-center gap-2">
                    <span>📅 חסר (לרשימה הבאה)</span>
                  </button>
                  <button onclick="toggleStar('${item.id}')" class="w-full px-3 py-2 text-right text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                    <span>★ ${starred ? 'הסר ממועדפים' : 'הוסף למועדפים'}</span>
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  const checkedCount = listItems.filter(i => i.is_checked).length;
  document.getElementById('regular-bottom-title').textContent = activeList.name;
  document.getElementById('regular-checked-count').textContent = `${checkedCount}/${listItems.length} פריטים נקנו`;
}

function renderAll() {
  updateSyncStatusLabel();
  renderSupermarket();
  renderRegular();
}

// ==================== ITEM ACTIONS ====================
document.addEventListener('click', (e) => {
  if (state.openMenuId && !e.target.closest('.item-menu-wrap')) {
    state.openMenuId = null;
    renderAll();
  }
});

function toggleItemMenu(e, menuKey) {
  e.stopPropagation();
  state.openMenuId = state.openMenuId === menuKey ? null : menuKey;
  renderAll();
}

function toggleCheck(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  item.is_checked = !item.is_checked;
  saveOfflineCache();
  renderAll();
  enqueueOp({ table: 'list_items', action: 'update', match: { id }, payload: { is_checked: item.is_checked } });
}

function changeQty(id, delta, allowWeight) {
  const idx = state.items.findIndex(i => i.id === id);
  if (idx === -1) return;
  const item = state.items[idx];
  const step = (allowWeight && state.settings.enable_weight && item.is_weighable) ? 0.5 : 1;
  const nextQty = Math.round((Number(item.quantity || 1) + delta * step) * 100) / 100;

  if (nextQty <= 0) {
    const removedName = item.name;
    state.items.splice(idx, 1);
    saveOfflineCache();
    renderAll();
    showToast(`"${removedName}" הוסר מהרשימה`);
    enqueueOp({ table: 'list_items', action: 'delete', match: { id } });
  } else {
    item.quantity = nextQty;
    saveOfflineCache();
    renderAll();
    enqueueOp({ table: 'list_items', action: 'update', match: { id }, payload: { quantity: nextQty } });
  }
}

function markMissing(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  item.is_next_list = true;
  item.is_checked = false;
  state.openMenuId = null;
  saveOfflineCache();
  renderAll();
  showToast(`"${item.name}" הועבר לרשימה הבאה`);
  enqueueOp({ table: 'list_items', action: 'update', match: { id }, payload: { is_next_list: true, is_checked: false } });
}

function toggleStar(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  state.openMenuId = null;
  const existing = state.favorites.find(f => f.name.toLowerCase() === item.name.toLowerCase());
  if (existing) {
    state.favorites = state.favorites.filter(f => f.id !== existing.id);
    saveOfflineCache();
    renderAll();
    showToast(`"${item.name}" הוסר מהמועדפים`);
    enqueueOp({ table: 'favorites', action: 'delete', match: { id: existing.id } });
  } else {
    const fav = {
      id: genUUID(),
      name: item.name,
      category: item.category || 'מזווה וכללי',
      price: 0,
      is_estimated: false,
      is_weighable: Boolean(item.is_weighable),
      list_type: state.mode,
      created_at: new Date().toISOString()
    };
    state.favorites.push(fav);
    saveOfflineCache();
    renderAll();
    showToast(`"${item.name}" נוסף למועדפים ★`);
    enqueueOp({ table: 'favorites', action: 'insert', payload: fav });
  }
}

// ==================== REGULAR LIST MANAGEMENT ====================
function openNewListModal() {
  closeAllModals();
  const input = document.getElementById('new-list-name-input');
  input.value = '';
  document.getElementById('modal-new-list').classList.remove('hidden');
  setTimeout(() => input.focus(), 50);
}

function confirmNewRegularList() {
  const name = document.getElementById('new-list-name-input').value.trim();
  if (!name) return;
  if (getRegularLists().some(l => l.name === name)) {
    showToast('כבר קיימת רשימה בשם זה');
    return;
  }
  const newList = { id: genUUID(), name, list_type: 'regular', created_at: new Date().toISOString() };
  state.lists.push(newList);
  state.activeRegularListId = newList.id;
  closeAllModals();
  saveOfflineCache();
  renderAll();
  showToast(`הרשימה "${name}" נוצרה`);
  enqueueOp({ table: 'shopping_lists', action: 'insert', payload: newList });
}

function selectRegularList(id) {
  state.activeRegularListId = id;
  state.openMenuId = null;
  renderRegular();
}

function deleteRegularList(e, id) {
  e.stopPropagation();
  const target = state.lists.find(l => l.id === id);
  state.lists = state.lists.filter(l => l.id !== id);
  state.items = state.items.filter(i => i.list_id !== id);
  if (state.activeRegularListId === id) {
    state.activeRegularListId = getRegularLists()[0]?.id || null;
  }
  saveOfflineCache();
  renderAll();
  if (target) showToast(`הרשימה "${target.name}" נמחקה`);
  enqueueOp({ table: 'shopping_lists', action: 'delete', match: { id } });
}

function addRegularItem() {
  if (!state.activeRegularListId) return;
  const input = document.getElementById('regular-input');
  const name = input.value.trim();
  if (!name) return;
  const newItem = {
    id: genUUID(),
    list_id: state.activeRegularListId,
    name,
    category: 'כללי',
    price: 0,
    is_estimated: false,
    is_weighable: false,
    quantity: 1,
    is_checked: false,
    is_next_list: false,
    note: '',
    created_at: new Date().toISOString()
  };
  state.items.push(newItem);
  input.value = '';
  saveOfflineCache();
  renderRegular();
  enqueueOp({ table: 'list_items', action: 'insert', payload: newItem });
}

// ==================== NOTES ====================
function openNoteModal(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  state.editingNoteItemId = id;
  closeAllModals();
  document.getElementById('note-modal-title').textContent = `הערה לפריט: ${item.name}`;
  document.getElementById('note-modal-textarea').value = item.note || '';
  document.getElementById('modal-note').classList.remove('hidden');
}

function saveCurrentNote() {
  const item = state.items.find(i => i.id === state.editingNoteItemId);
  if (!item) return;
  item.note = document.getElementById('note-modal-textarea').value.trim();
  closeAllModals();
  saveOfflineCache();
  renderAll();
  showToast('ההערה נשמרה');
  enqueueOp({ table: 'list_items', action: 'update', match: { id: item.id }, payload: { note: item.note } });
}

function deleteCurrentNote() {
  const item = state.items.find(i => i.id === state.editingNoteItemId);
  if (!item) return;
  item.note = '';
  closeAllModals();
  saveOfflineCache();
  renderAll();
  showToast('ההערה נמחקה');
  enqueueOp({ table: 'list_items', action: 'update', match: { id: item.id }, payload: { note: '' } });
}

// ==================== FAVORITES ====================
function renderFavorites() {
  const wrap = document.getElementById('favorites-list');
  if (!state.favorites.length) {
    wrap.innerHTML = `<div class="text-center py-8 text-xs text-slate-400">עדיין אין פריטים מועדפים. סמן פריט בכוכב מתפריט 3 הנקודות.</div>`;
    return;
  }
  wrap.innerHTML = state.favorites.map(fav => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-appBg border border-slate-200">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-lg shrink-0">${getProductIcon(fav.name, fav.category)}</span>
        <div class="min-w-0">
          <div class="text-xs font-semibold text-slate-800 truncate">${escapeHtml(fav.name)}</div>
          <div class="text-[10px] text-slate-500">${fav.list_type === 'regular' ? 'רשימה נוספת' : escapeHtml(fav.category || 'מזווה וכללי')}</div>
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button onclick="addFavoriteToActiveList('${fav.id}')" class="px-2.5 py-1.5 rounded-xl bg-pastelBlueBg text-pastelBlue text-[11px] font-semibold hover:bg-sky-200/70">+ הוסף</button>
        <button onclick="removeFavorite('${fav.id}')" title="הסר" class="w-7 h-7 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 flex items-center justify-center text-sm">×</button>
      </div>
    </div>
  `).join('');
}

function addFavoriteToActiveList(favId) {
  const fav = state.favorites.find(f => f.id === favId);
  if (!fav) return;
  const targetListId = state.mode === 'supermarket' ? ensureLocalSuperList().id : state.activeRegularListId;
  if (!targetListId) {
    showToast('יש ליצור רשימה קודם');
    return;
  }

  const existing = state.items.find(i => i.list_id === targetListId && !i.is_next_list && i.name.toLowerCase() === fav.name.toLowerCase());
  if (existing) {
    existing.quantity = Number(existing.quantity || 1) + 1;
    saveOfflineCache();
    renderAll();
    showToast(`כמות "${existing.name}" עודכנה ל-${existing.quantity}`);
    enqueueOp({ table: 'list_items', action: 'update', match: { id: existing.id }, payload: { quantity: existing.quantity } });
  } else {
    const newItem = {
      id: genUUID(),
      list_id: targetListId,
      name: fav.name,
      category: fav.category || 'מזווה וכללי',
      price: 0,
      is_estimated: false,
      is_weighable: Boolean(fav.is_weighable),
      quantity: 1,
      is_checked: false,
      is_next_list: false,
      note: '',
      created_at: new Date().toISOString()
    };
    state.items.push(newItem);
    saveOfflineCache();
    renderAll();
    showToast(`"${fav.name}" נוסף לרשימה`);
    enqueueOp({ table: 'list_items', action: 'insert', payload: newItem });
  }
}

function removeFavorite(favId) {
  state.favorites = state.favorites.filter(f => f.id !== favId);
  saveOfflineCache();
  renderFavorites();
  renderAll();
  enqueueOp({ table: 'favorites', action: 'delete', match: { id: favId } });
}

// ==================== NEXT-LIST (MISSING) ====================
function openNextListModal(scope) {
  state.activeNextListScope = scope;
  closeAllModals();
  renderNextListModal();
  document.getElementById('modal-next-list').classList.remove('hidden');
}

function renderNextListModal() {
  const lid = state.activeNextListScope === 'supermarket' ? getSuperList()?.id : state.activeRegularListId;
  const missingItems = state.items.filter(i => i.list_id === lid && i.is_next_list);
  const wrap = document.getElementById('next-list-items');
  const footer = document.getElementById('next-list-footer');

  if (!missingItems.length) {
    wrap.innerHTML = `<div class="text-center py-6 text-xs text-slate-400">אין פריטים שממתינים לרשימה הבאה.</div>`;
    footer.classList.add('hidden');
    return;
  }

  footer.classList.remove('hidden');
  wrap.innerHTML = missingItems.map(item => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-appBg border border-slate-200">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-lg shrink-0">${getProductIcon(item.name, item.category)}</span>
        <span class="text-xs font-semibold text-slate-800 truncate">${escapeHtml(item.name)}</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button onclick="restoreMissing('${item.id}')" class="px-2.5 py-1 rounded-xl bg-pastelBlueBg text-pastelBlue text-[11px] font-semibold">החזר עכשיו</button>
        <button onclick="removeMissingItem('${item.id}')" title="הסר" class="w-7 h-7 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 flex items-center justify-center text-sm">×</button>
      </div>
    </div>
  `).join('');
}

function restoreMissing(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  item.is_next_list = false;
  saveOfflineCache();
  renderNextListModal();
  renderAll();
  showToast(`"${item.name}" הוחזר לרשימה`);
  enqueueOp({ table: 'list_items', action: 'update', match: { id }, payload: { is_next_list: false } });
}

function removeMissingItem(id) {
  state.items = state.items.filter(i => i.id !== id);
  saveOfflineCache();
  renderNextListModal();
  renderAll();
  enqueueOp({ table: 'list_items', action: 'delete', match: { id } });
}

function clearAllMissingItems() {
  const lid = state.activeNextListScope === 'supermarket' ? getSuperList()?.id : state.activeRegularListId;
  if (!lid) return;
  state.items = state.items.filter(i => !(i.list_id === lid && i.is_next_list));
  saveOfflineCache();
  renderNextListModal();
  renderAll();
  showToast('רשימת הממתינים נוקתה');
  enqueueOp({ table: 'list_items', action: 'delete', match: { list_id: lid, is_next_list: true } });
}

// ==================== ARCHIVE ====================
function archiveCurrentList(scope) {
  const list = scope === 'supermarket' ? getSuperList() : state.lists.find(l => l.id === state.activeRegularListId);
  if (!list) return;
  const active = state.items.filter(i => i.list_id === list.id && !i.is_next_list);
  if (!active.length) {
    showToast('אין פריטים להעברה לארכיון');
    return;
  }

  const arch = {
    id: genUUID(),
    list_name: list.name,
    list_type: scope,
    branch_name: '',
    total_price: 0,
    items_json: active,
    archived_at: new Date().toISOString()
  };

  state.archives.unshift(arch);
  state.items = state.items
    .filter(i => !(i.list_id === list.id && !i.is_next_list))
    .map(i => (i.list_id === list.id && i.is_next_list) ? { ...i, is_next_list: false, is_checked: false } : i);

  saveOfflineCache();
  renderAll();
  showToast('הרשימה הועברה לארכיון');

  enqueueOp({ table: 'archives', action: 'insert', payload: arch });
  enqueueOp({ table: 'list_items', action: 'delete', match: { list_id: list.id, is_next_list: false } });
  enqueueOp({ table: 'list_items', action: 'update', match: { list_id: list.id, is_next_list: true }, payload: { is_next_list: false, is_checked: false } });
}

function renderArchive() {
  const wrap = document.getElementById('archive-list');
  if (!state.archives.length) {
    wrap.innerHTML = `<div class="text-center py-8 text-xs text-slate-400">הארכיון ריק כרגע.</div>`;
    return;
  }
  wrap.innerHTML = state.archives.map(entry => {
    const isOpen = state.expandedArchiveId === entry.id;
    const dt = entry.archived_at ? new Date(entry.archived_at).toLocaleDateString('he-IL') : '';
    const items = Array.isArray(entry.items_json) ? entry.items_json : [];
    return `
      <div class="rounded-2xl bg-appBg border border-slate-200 p-3">
        <div onclick="toggleArchiveCard('${entry.id}')" class="flex items-center justify-between cursor-pointer">
          <div>
            <div class="text-xs font-bold text-slate-800">${escapeHtml(entry.list_name)} • ${dt}</div>
            <div class="text-[11px] text-slate-500 mt-0.5">${items.length} פריטים</div>
          </div>
          <span class="text-xs text-slate-400">${isOpen ? '▲' : '▼'}</span>
        </div>
        ${isOpen ? `
          <div class="mt-2.5 pt-2.5 border-t border-slate-200 space-y-1.5">
            ${items.map(it => `
              <div class="flex items-center gap-2 text-xs text-slate-600">
                <span>${getProductIcon(it.name, it.category)}</span>
                <span>${escapeHtml(it.name)} × ${it.quantity || 1}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

function toggleArchiveCard(id) {
  state.expandedArchiveId = state.expandedArchiveId === id ? null : id;
  renderArchive();
}

// ==================== SETTINGS ====================
function toggleWeightMode() {
  const val = Boolean(document.getElementById('setting-weight-toggle')?.checked);
  state.settings.enable_weight = val;
  saveOfflineCache();
  renderSupermarket();
  showToast(val ? 'תצוגת משקל (ק"ג) הופעלה' : 'תצוגת משקל כובתה');
  enqueueOp({ table: 'app_settings', action: 'update', match: { id: 'main' }, payload: { enable_weight: val } });
}
