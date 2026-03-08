/* ════════════════════════════════════════════
   Tasks · by Pranav Chauhan — app.js
   ════════════════════════════════════════════ */

/* ─── STATE ─── */
let tasks = JSON.parse(localStorage.getItem('pc_tasks') || '[]');
let trash = JSON.parse(localStorage.getItem('pc_trash') || '[]');
let cats  = JSON.parse(localStorage.getItem('pc_cats')  || JSON.stringify([
  { id: 'work',     name: 'Work',     color: '#3b82f6' },
  { id: 'personal', name: 'Personal', color: '#8b5cf6' },
  { id: 'health',   name: 'Health',   color: '#10b981' },
  { id: 'learning', name: 'Learning', color: '#f59e0b' },
  { id: 'creative', name: 'Creative', color: '#ec4899' },
  { id: 'urgent',   name: 'Urgent',   color: '#ef4444' },
]));

let view        = 'all';
let selPriority = 'medium';
let selCatId    = null;
let ctxId       = null;
let searchQ     = '';
let sortMode    = 'default';
let editId      = null;
let newColor    = '#3b82f6';
let meridiem    = 'AM';

const SWCOLS = [
  '#3b82f6','#8b5cf6','#10b981','#f59e0b','#ec4899','#ef4444',
  '#06b6d4','#84cc16','#f97316','#6366f1','#14b8a6','#a855f7','#e11d48','#0ea5e9'
];

/* ─── HELPERS ─── */
const uid      = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const save     = () => {
  localStorage.setItem('pc_tasks', JSON.stringify(tasks));
  localStorage.setItem('pc_trash', JSON.stringify(trash));
  localStorage.setItem('pc_cats',  JSON.stringify(cats));
};
const todayStr = () => new Date().toISOString().slice(0, 10);
const esc      = s => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const getCat   = id => cats.find(c => c.id === id) || null;

/* ─── TREE HELPERS ─── */
function findTask(id, arr = tasks) {
  for (const t of arr) {
    if (t.id === id) return t;
    if (t.subtasks?.length) { const f = findTask(id, t.subtasks); if (f) return f; }
  }
  return null;
}
function removeTask(id, arr = tasks) {
  const i = arr.findIndex(t => t.id === id);
  if (i > -1) { arr.splice(i, 1); return true; }
  for (const t of arr) { if (t.subtasks?.length && removeTask(id, t.subtasks)) return true; }
  return false;
}

/* ─── TIME UTILS ─── */
function dueCls(date) {
  if (!date) return '';
  const td = todayStr();
  return date < td ? 'ov' : date === td ? 'td' : '';
}

function to12(h24, min24) {
  if (!h24 && h24 !== 0) return '';
  let h = parseInt(h24, 10), m = parseInt(min24 || 0, 10);
  const suf = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12; else if (h > 12) h -= 12;
  return `${h}:${String(m).padStart(2, '0')} ${suf}`;
}

function from12(hr, min, mer) {
  let h = parseInt(hr, 10) || 0, m = parseInt(min, 10) || 0;
  if (mer === 'AM' && h === 12) h = 0;
  else if (mer === 'PM' && h !== 12) h += 12;
  return { h24: String(h).padStart(2, '0'), m24: String(m).padStart(2, '0') };
}

/* ═══════════════════════════════════════════
   CATEGORY SIDEBAR
   ═══════════════════════════════════════════ */
function renderCatNav() {
  const nav = document.getElementById('cat-nav');
  nav.innerHTML = cats.map(c => {
    const n = tasks.filter(t => t.category === c.id && !t.done).length;
    const isActive = view === `cat-${c.id}`;
    return `<div class="nav${isActive ? ' active' : ''}" data-view="cat-${c.id}" data-catid="${c.id}" role="button" tabindex="0">
      <span class="cdot" style="background:${c.color}"></span>
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.name)}</span>
      <span class="badge-n" id="cc-${c.id}">${n}</span>
      <button class="cat-x" data-delcat="${c.id}" title="Delete category &amp; move tasks to Trash" aria-label="Delete ${esc(c.name)}">
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>`;
  }).join('');

  // Event delegation — handles both nav clicks and delete button
  nav.onclick = function (e) {
    const delBtn = e.target.closest('[data-delcat]');
    if (delBtn) { e.stopPropagation(); deleteCat(delBtn.dataset.delcat); return; }
    const navEl = e.target.closest('[data-catid]');
    if (navEl) setView('cat-' + navEl.dataset.catid, navEl);
  };
}

function deleteCat(id) {
  const cat = getCat(id);
  if (!cat) return;
  const taskCount = tasks.filter(t => t.category === id).length;
  const msg = taskCount > 0
    ? `Delete "${cat.name}"?\n\n${taskCount} task${taskCount !== 1 ? 's' : ''} will be moved to Trash.`
    : `Delete "${cat.name}"?`;
  if (!confirm(msg)) return;

  tasks.filter(t => t.category === id).forEach(t => {
    trash.unshift({ ...JSON.parse(JSON.stringify(t)), deletedAt: Date.now(), _catDeleted: cat.name });
  });
  tasks = tasks.filter(t => t.category !== id);
  cats  = cats.filter(c => c.id !== id);

  if (view === `cat-${id}`) setView('all', document.querySelector('[data-view="all"]'));
  save(); renderCatNav(); renderModalCats(); render();
}

/* ═══════════════════════════════════════════
   CATEGORY MODAL
   ═══════════════════════════════════════════ */
function openCatModal() {
  document.getElementById('cat-name').value = '';
  newColor = SWCOLS[0]; renderSwatches();
  document.getElementById('cat-backdrop').classList.add('on');
  setTimeout(() => document.getElementById('cat-name').focus(), 60);
}
function closeCatModal() { document.getElementById('cat-backdrop').classList.remove('on'); }
function closeCatMbg(e) { if (e.target.id === 'cat-backdrop') closeCatModal(); }

function renderSwatches() {
  document.getElementById('swatches').innerHTML = SWCOLS.map(c =>
    `<div class="sw${c === newColor ? ' on' : ''}" style="background:${c}" onclick="pickColor('${c}')" role="radio" aria-checked="${c === newColor}" aria-label="Color ${c}" tabindex="0"></div>`
  ).join('');
}
function pickColor(c) { newColor = c; renderSwatches(); }

function saveCat() {
  const name = document.getElementById('cat-name').value.trim();
  if (!name) return;
  cats.push({ id: 'c' + uid(), name, color: newColor });
  save(); closeCatModal(); renderCatNav(); renderModalCats();
}

/* ═══════════════════════════════════════════
   TASK MODAL
   ═══════════════════════════════════════════ */
function renderModalCats() {
  document.getElementById('m-cats').innerHTML = cats.map(c =>
    `<div class="cpill${selCatId === c.id ? ' on' : ''}" style="--c:${c.color}" onclick="pickCat('${c.id}',this)" role="checkbox" aria-checked="${selCatId === c.id}" tabindex="0">
      <span class="cdot" style="background:${c.color}"></span>${esc(c.name)}
    </div>`
  ).join('');
}

function openModal(id = null) {
  editId = id; selCatId = null; meridiem = 'AM';
  renderModalCats();
  const modal = document.getElementById('task-modal');

  if (id) {
    const t = findTask(id); if (!t) return;
    document.getElementById('m-title').value = t.text;
    document.getElementById('m-notes').value = t.notes || '';
    document.getElementById('m-date').value  = t.date  || '';
    if (t.h24) {
      let h = parseInt(t.h24, 10);
      meridiem = h >= 12 ? 'PM' : 'AM';
      if (h === 0) h = 12; else if (h > 12) h -= 12;
      document.getElementById('m-hr').value  = String(h);
      document.getElementById('m-min').value = t.m24 || '00';
    } else {
      document.getElementById('m-hr').value  = '';
      document.getElementById('m-min').value = '';
    }
    selPri(t.priority || 'medium');
    if (t.category) { selCatId = t.category; renderModalCats(); }
  } else {
    document.getElementById('m-title').value = '';
    document.getElementById('m-notes').value = '';
    document.getElementById('m-date').value  = '';
    document.getElementById('m-hr').value    = '';
    document.getElementById('m-min').value   = '';
    selPri('medium');
  }
  updateMeridiem();
  modal.classList.add('on');
  setTimeout(() => document.getElementById('m-title').focus(), 60);
}
function closeModal() { document.getElementById('task-modal').classList.remove('on'); editId = null; }
function closeTMbg(e) { if (e.target.id === 'task-modal') closeModal(); }

function setMeridiem(m) { meridiem = m; updateMeridiem(); }
function updateMeridiem() {
  document.getElementById('am-btn').classList.toggle('on', meridiem === 'AM');
  document.getElementById('pm-btn').classList.toggle('on', meridiem === 'PM');
  document.getElementById('am-btn').setAttribute('aria-pressed', meridiem === 'AM');
  document.getElementById('pm-btn').setAttribute('aria-pressed', meridiem === 'PM');
}

function selPri(p, el) {
  selPriority = p;
  document.querySelectorAll('.pp').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
  const map = { high: 'pp-h', medium: 'pp-m', low: 'pp-l' };
  const t = el || document.querySelector('.' + map[p]);
  if (t) { t.classList.add('on'); t.setAttribute('aria-checked', 'true'); }
}

function pickCat(id, el) {
  if (selCatId === id) {
    selCatId = null;
    document.querySelectorAll('.cpill').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
    return;
  }
  selCatId = id;
  document.querySelectorAll('.cpill').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
  if (el) { el.classList.add('on'); el.setAttribute('aria-checked', 'true'); }
}

function saveTask() {
  const text = document.getElementById('m-title').value.trim(); if (!text) return;
  const hrRaw  = document.getElementById('m-hr').value;
  const minRaw = document.getElementById('m-min').value;
  let h24 = '', m24 = '';
  if (hrRaw) { const r = from12(hrRaw, minRaw || '0', meridiem); h24 = r.h24; m24 = r.m24; }

  if (editId) {
    const t = findTask(editId); if (!t) return;
    Object.assign(t, { text, notes: document.getElementById('m-notes').value,
      priority: selPriority, category: selCatId,
      date: document.getElementById('m-date').value, h24, m24 });
  } else {
    tasks.unshift({ id: uid(), text,
      notes: document.getElementById('m-notes').value,
      done: false, priority: selPriority, category: selCatId,
      date: document.getElementById('m-date').value, h24, m24,
      subtasks: [], expanded: false, created: Date.now() });
  }
  save(); closeModal(); render();
}

/* ═══════════════════════════════════════════
   QUICK ADD
   ═══════════════════════════════════════════ */
function quickAdd(e) {
  if (e.key !== 'Enter') return;
  const text = e.target.value.trim(); if (!text) return;
  tasks.unshift({ id: uid(), text, done: false, priority: 'medium', subtasks: [], expanded: false, created: Date.now() });
  e.target.value = ''; save(); render();
}

/* ═══════════════════════════════════════════
   VIEW / FILTER / SORT
   ═══════════════════════════════════════════ */
const VIEW_TITLES = { all: 'All Tasks', today: 'Today', upcoming: 'Upcoming', overdue: 'Overdue', done: 'Completed', priority: 'High Priority', trash: 'Trash' };

function setView(v, el) {
  view = v;
  document.querySelectorAll('.nav').forEach(x => x.classList.remove('active'));
  if (el) el.classList.add('active');
  let title = VIEW_TITLES[v];
  if (!title && v.startsWith('cat-')) { const c = getCat(v.slice(4)); title = c ? c.name : 'Category'; }
  document.getElementById('view-title').textContent = title || 'Tasks';
  document.getElementById('qadd').style.display = v === 'trash' ? 'none' : 'flex';
  render();
}

function getFiltered() {
  const td = todayStr(); let list = tasks;
  if      (view === 'today')              list = tasks.filter(t => t.date === td && !t.done);
  else if (view === 'upcoming')           list = tasks.filter(t => t.date && t.date > td && !t.done);
  else if (view === 'overdue')            list = tasks.filter(t => t.date && t.date < td && !t.done);
  else if (view === 'done')               list = tasks.filter(t => t.done);
  else if (view === 'priority')           list = tasks.filter(t => t.priority === 'high' && !t.done);
  else if (view.startsWith('cat-'))       list = tasks.filter(t => t.category === view.slice(4));

  if (searchQ) { const q = searchQ.toLowerCase();
    list = list.filter(t => t.text.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q)); }

  if (sortMode === 'priority') { const o = { high: 0, medium: 1, low: 2 }; list = [...list].sort((a, b) => (o[a.priority] || 1) - (o[b.priority] || 1)); }
  else if (sortMode === 'date')  list = [...list].sort((a, b) => (a.date || 'z') > (b.date || 'z') ? 1 : -1);
  else if (sortMode === 'alpha') list = [...list].sort((a, b) => a.text.localeCompare(b.text));
  return list;
}

const SORTS = ['default', 'priority', 'date', 'alpha'];
const SORTL = { default: 'Sort', priority: '⭐ Priority', date: '📅 Due Date', alpha: '🔤 A–Z' };

function cycleSort() {
  sortMode = SORTS[(SORTS.indexOf(sortMode) + 1) % SORTS.length];
  document.getElementById('sort-btn').innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="9" y2="18"/></svg>${SORTL[sortMode]}`;
  render();
}
function doSearch(q) { searchQ = q; render(); }

/* ═══════════════════════════════════════════
   RENDER
   ═══════════════════════════════════════════ */
function render() {
  updateCounts();
  const tc = document.getElementById('tc'), es = document.getElementById('es');
  if (view === 'trash') { renderTrash(); return; }
  const list   = getFiltered();
  const active = list.filter(t => !t.done);
  const done   = list.filter(t => t.done);
  if (!list.length) { tc.innerHTML = ''; es.style.display = 'block'; updateStats(); return; }
  es.style.display = 'none';
  tc.innerHTML = (active.length ? mkGroup('Active', active) : '') + (done.length ? mkGroup('Completed', done, view !== 'done') : '');
  updateStats();
}

function renderTrash() {
  const tc = document.getElementById('tc');
  document.getElementById('es').style.display = 'none';
  if (!trash.length) {
    tc.innerHTML = `<div class="empty">
      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/><path d="M9 6V4h6v2"/></svg>
      <h3>Trash is empty</h3><p>Deleted tasks appear here and can be restored.</p></div>`;
    return;
  }
  tc.innerHTML = `<div class="tbanner" role="alert">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
    <span>${trash.length} deleted item${trash.length !== 1 ? 's' : ''} — restore or permanently delete.</span>
    <div class="tbanner-actions">
      <button class="btn btn-ghost" style="font-size:12px;padding:4px 10px" onclick="restoreAll()">Restore all</button>
      <button class="btn btn-danger" style="font-size:12px;padding:4px 10px" onclick="emptyTrash()">Empty trash</button>
    </div>
  </div>
  ${trash.map(t => `<div class="tcard done" id="ti-${t.id}">
    <div class="trow">
      <div class="tcont">
        <div class="ttext">${esc(t.text)}</div>
        ${t._catDeleted ? `<div class="tmeta"><span class="bdg" style="background:var(--surface-hover);color:var(--text-3)">From: ${esc(t._catDeleted)}</span></div>` : ''}
      </div>
      <div class="tacts" style="opacity:1">
        <button class="bico" onclick="restoreTask('${t.id}')" title="Restore task" aria-label="Restore ${esc(t.text)}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 102.13-9.36L1 10"/></svg>
        </button>
        <button class="bico r" onclick="permDel('${t.id}')" title="Delete permanently" aria-label="Permanently delete ${esc(t.text)}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
        </button>
      </div>
    </div>
  </div>`).join('')}`;
}

function mkGroup(label, list, collapsed = false) {
  const id = 'g-' + label.replace(/\s/, '-').toLowerCase();
  return `<div class="tgroup">
    <div class="gh" onclick="togGroup('${id}')" role="button" tabindex="0" aria-expanded="${!collapsed}">
      <svg class="gh-arrow" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" id="${id}-a" style="transform:rotate(${collapsed ? '-90deg' : '0deg'})" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
      <span class="gt">${label}</span><span class="gc">${list.length}</span>
    </div>
    <div id="${id}-b" style="${collapsed ? 'display:none' : ''}">
      ${list.map(t => mkTask(t)).join('')}
    </div>
  </div>`;
}

function togGroup(id) {
  const b = document.getElementById(id + '-b'), a = document.getElementById(id + '-a');
  const h = b.style.display === 'none'; b.style.display = h ? '' : 'none';
  a.style.transform = h ? 'rotate(0deg)' : 'rotate(-90deg)';
  a.closest('.gh').setAttribute('aria-expanded', h);
}

function mkDueBadge(date, h24, m24) {
  if (!date) return '';
  const cls = dueCls(date);
  const timeStr = h24 ? ` ${to12(h24, m24)}` : '';
  const label = `Due ${date}${timeStr}`;
  return `<span class="bdg bdg-due ${cls}" title="${label}"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>${label}</span>`;
}

function mkTask(t) {
  const hasSub  = t.subtasks && t.subtasks.length > 0;
  const doneCnt = hasSub ? t.subtasks.filter(s => s.done).length : 0;
  const prog    = hasSub ? Math.round(doneCnt / t.subtasks.length * 100) : 0;
  const cat     = getCat(t.category);
  const priBdg  = t.priority === 'high' ? `<span class="bdg bdg-hi">High</span>` : t.priority === 'low' ? `<span class="bdg bdg-lo">Low</span>` : '';
  const catBdg  = cat ? `<span class="bdg bdg-cat" style="background:${cat.color}">${esc(cat.name)}</span>` : '';
  const dueBdg  = mkDueBadge(t.date, t.h24, t.m24);
  const meta    = (priBdg || dueBdg || catBdg || hasSub)
    ? `<div class="tmeta">${priBdg}${dueBdg}${catBdg}${hasSub ? `<span style="font-size:11px;color:var(--text-3)">${doneCnt}/${t.subtasks.length} subtasks</span>` : ''}</div>` : '';
  const pb         = hasSub ? `<div class="prog-w"><div class="prog-b" style="width:${prog}%"></div></div>` : '';
  const subContent = t.expanded ? `<div class="sub-wrap">
    ${(t.subtasks || []).map(s => mkSub(s)).join('')}
    <div class="sadd"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--text-3);flex-shrink:0" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><input placeholder="Add subtask… (Enter)" onkeydown="addSub(event,'${t.id}')" aria-label="Add subtask"></div>
  </div>` : '';

  return `<div class="tcard${t.done ? ' done' : ''}${t.expanded ? ' exp' : ''}" id="task-${t.id}" oncontextmenu="showCtx(event,'${t.id}')" role="listitem">
    <div class="trow" onclick="togExpand('${t.id}',event)">
      <div class="dh" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="6" r="1" fill="currentColor"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="9" cy="18" r="1" fill="currentColor"/><circle cx="15" cy="6" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="18" r="1" fill="currentColor"/></svg></div>
      <button class="chk${t.done ? ' on' : ''}" onclick="togDone('${t.id}',event)" aria-label="${t.done ? 'Mark incomplete' : 'Mark complete'}"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg></button>
      <div class="tcont">
        <div class="ttext" ondblclick="inlineEdit('${t.id}',this)" title="Double-click to edit">${esc(t.text)}</div>
        ${meta}${pb}
      </div>
      <div class="tacts">
        <button class="bico" onclick="openModal('${t.id}');event.stopPropagation()" title="Edit task" aria-label="Edit task"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4z"/></svg></button>
        <button class="bico r" onclick="trashTask('${t.id}',event)" title="Move to trash" aria-label="Delete task"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/><path d="M9 6V4h6v2"/></svg></button>
        <button class="xbtn${t.expanded ? ' open' : ''}" onclick="togExpand('${t.id}',event)" title="${t.expanded ? 'Collapse' : 'Expand subtasks'}" aria-label="${t.expanded ? 'Collapse' : 'Expand'}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg></button>
      </div>
    </div>
    ${subContent}
  </div>`;
}

function mkSub(s, lv = 1) {
  const subContent2 = s.expanded ? `<div class="sub-wrap" style="padding-left:22px">
    ${(s.subtasks || []).map(ss => mkSub(ss, lv + 1)).join('')}
    <div class="sadd"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--text-3);flex-shrink:0" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><input placeholder="Add nested subtask…" onkeydown="addSub(event,'${s.id}')" aria-label="Add nested subtask"></div>
  </div>` : '';

  return `<div class="tcard${s.done ? ' done' : ''}${s.expanded ? ' exp' : ''}" id="task-${s.id}" oncontextmenu="showCtx(event,'${s.id}')" role="listitem">
    <div class="trow sub-row-pad" onclick="togExpand('${s.id}',event)">
      <button class="chk sq${s.done ? ' on' : ''}" onclick="togDone('${s.id}',event)" aria-label="${s.done ? 'Mark incomplete' : 'Mark complete'}"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg></button>
      <div class="tcont"><div class="ttext" style="font-size:13px" ondblclick="inlineEdit('${s.id}',this)">${esc(s.text)}</div></div>
      <div class="tacts">
        <button class="bico r" onclick="trashTask('${s.id}',event)" title="Delete subtask" aria-label="Delete subtask"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg></button>
        <button class="xbtn${s.expanded ? ' open' : ''}" onclick="togExpand('${s.id}',event)" aria-label="${s.expanded ? 'Collapse' : 'Expand'}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg></button>
      </div>
    </div>
    ${subContent2}
  </div>`;
}

/* ═══════════════════════════════════════════
   INTERACTIONS
   ═══════════════════════════════════════════ */
function togDone(id, e) {
  e.stopPropagation();
  const t = findTask(id); if (!t) return;
  t.done = !t.done; save(); render();
}
function togExpand(id, e) {
  if (e.target.closest('.chk') || e.target.closest('.bico')) return;
  const t = findTask(id); if (!t) return;
  t.expanded = !t.expanded; save(); render();
}
function addSub(e, pid) {
  if (e.key !== 'Enter') return;
  const text = e.target.value.trim(); if (!text) return;
  const p = findTask(pid); if (!p) return;
  if (!p.subtasks) p.subtasks = [];
  p.subtasks.push({ id: uid(), text, done: false, subtasks: [], expanded: false, created: Date.now() });
  p.expanded = true; e.target.value = ''; save(); render();
}
function inlineEdit(id,el){
  const t=findTask(id); 
  if(!t) return;

  const orig = t.text;
  const inp = document.createElement('input');

  inp.className = 'ie';
  inp.value = orig;

  el.replaceWith(inp);
  inp.focus();
  inp.select();

  function saveEdit(){
    const val = inp.value.trim();
    if(val) t.text = val;
    save();
    render();
  }

  function cancelEdit(){
    render();
  }

  inp.addEventListener('keydown', e=>{
    if(e.key === 'Enter') saveEdit();
    if(e.key === 'Escape') cancelEdit();
  });

  inp.addEventListener('blur', saveEdit);
}

/* ═══════════════════════════════════════════
   TRASH
   ═══════════════════════════════════════════ */
function trashTask(id, e) {
  if (e) e.stopPropagation();
  const t = findTask(id); if (!t) return;
  trash.unshift({ ...JSON.parse(JSON.stringify(t)), deletedAt: Date.now() });
  const el = document.getElementById('task-' + id); if (el) el.classList.add('fout');
  setTimeout(() => { removeTask(id); save(); render(); }, 210);
}
function restoreTask(id) {
  const i = trash.findIndex(t => t.id === id); if (i < 0) return;
  const t = trash.splice(i, 1)[0]; delete t.deletedAt; delete t._catDeleted;
  tasks.unshift(t); save(); render();
}
function permDel(id) { trash = trash.filter(t => t.id !== id); save(); render(); }
function restoreAll() {
  tasks = [...trash.map(t => { const c = { ...t }; delete c.deletedAt; delete c._catDeleted; return c; }), ...tasks];
  trash = []; save(); render();
}
function emptyTrash() {
  if (confirm('Permanently delete all trashed items?\n\nThis cannot be undone.')) { trash = []; save(); render(); }
}

/* ═══════════════════════════════════════════
   CONTEXT MENU
   ═══════════════════════════════════════════ */
function showCtx(e, id) {
  e.preventDefault(); ctxId = id;
  const m = document.getElementById('cmenu');
  m.style.left = Math.min(e.clientX, window.innerWidth - 190) + 'px';
  m.style.top  = Math.min(e.clientY, window.innerHeight - 170) + 'px';
  m.classList.add('on');
}
document.addEventListener('click', () => document.getElementById('cmenu').classList.remove('on'));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeCatModal(); document.getElementById('cmenu').classList.remove('on'); }
});

function ca(action) {
  document.getElementById('cmenu').classList.remove('on');
  const t = findTask(ctxId); if (!t) return;
  if      (action === 'edit')   openModal(ctxId);
  else if (action === 'trash')  trashTask(ctxId);
  else if (action === 'dupe')   { const c = JSON.parse(JSON.stringify(t)); c.id = uid(); c.text += ' (copy)'; c.created = Date.now(); tasks.unshift(c); save(); render(); }
  else if (action === 'addSub') { t.expanded = true; save(); render(); setTimeout(() => { const el = document.querySelector(`#task-${ctxId} .sadd input`); if (el) el.focus(); }, 120); }
}

/* ═══════════════════════════════════════════
   COUNTS & STATS
   ═══════════════════════════════════════════ */
function updateCounts() {
  const td = todayStr();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('v-all',      tasks.filter(t => !t.done).length);
  set('v-today',    tasks.filter(t => t.date === td && !t.done).length);
  set('v-upcoming', tasks.filter(t => t.date && t.date > td && !t.done).length);
  set('v-overdue',  tasks.filter(t => t.date && t.date < td && !t.done).length);
  set('v-done',     tasks.filter(t => t.done).length);
  const tc = document.getElementById('v-trash');
  if (tc) { tc.textContent = trash.length; tc.style.display = trash.length ? '' : 'none'; }
  cats.forEach(c => set('cc-' + c.id, tasks.filter(t => t.category === c.id && !t.done).length));
}
function updateStats() {
  const total = tasks.length, done = tasks.filter(t => t.done).length;
  const ov = tasks.filter(t => t.date && t.date < todayStr() && !t.done).length;
  document.getElementById('st-t').textContent = total;
  document.getElementById('st-d').textContent = done;
  document.getElementById('st-r').textContent = total - done;
  document.getElementById('st-o').textContent = ov;
}

/* ═══════════════════════════════════════════
   THEME
   ═══════════════════════════════════════════ */
function toggleTheme() {
  const d = document.documentElement;
  d.dataset.theme = d.dataset.theme === 'dark' ? '' : 'dark';
  localStorage.setItem('pc_theme', d.dataset.theme);
}

/* ═══════════════════════════════════════════
   KEYBOARD SHORTCUTS
   ═══════════════════════════════════════════ */
document.addEventListener('keydown', e => {
  if (e.key === 'n' && !e.ctrlKey && !e.metaKey && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
    e.preventDefault(); openModal();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault(); document.querySelector('.sinp').focus();
  }
});

/* ═══════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════ */
(function init() {
  const th = localStorage.getItem('pc_theme');
  if (th) document.documentElement.dataset.theme = th;

  if (!tasks.length) {
    const t  = todayStr();
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
    const yStr  = yesterday.toISOString().slice(0, 10);
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tmStr = tomorrow.toISOString().slice(0, 10);

    tasks = [
      { id: uid(), text: 'Design new landing page', done: false, priority: 'high', category: 'work',
        date: t, h24: '17', m24: '00', notes: 'Figma mockups ready — check shared drive',
        subtasks: [
          { id: uid(), text: 'Create wireframes', done: true, subtasks: [], expanded: false },
          { id: uid(), text: 'Choose color palette', done: false, subtasks: [
            { id: uid(), text: 'Research competitor sites', done: false, subtasks: [], expanded: false },
            { id: uid(), text: 'Pick 3 font pairings',      done: false, subtasks: [], expanded: false },
          ], expanded: false },
          { id: uid(), text: 'Write hero section copy', done: false, subtasks: [], expanded: false },
        ], expanded: false, created: Date.now() },

      { id: uid(), text: 'Morning workout', done: false, priority: 'medium', category: 'health',
        date: t, h24: '07', m24: '00', notes: '',
        subtasks: [
          { id: uid(), text: '20 min cardio warm-up',    done: true,  subtasks: [], expanded: false },
          { id: uid(), text: 'Strength training — legs', done: false, subtasks: [], expanded: false },
          { id: uid(), text: 'Cool down stretch',        done: false, subtasks: [], expanded: false },
        ], expanded: false, created: Date.now() },

      { id: uid(), text: 'Read Atomic Habits', done: false, priority: 'low', category: 'learning',
        date: tmStr, h24: '', m24: '', notes: 'Chapter 5 onward',
        subtasks: [], expanded: false, created: Date.now() },

      { id: uid(), text: 'Buy groceries', done: false, priority: 'medium', category: 'personal',
        date: t, h24: '', m24: '', notes: '',
        subtasks: [
          { id: uid(), text: 'Vegetables & fruits', done: false, subtasks: [], expanded: false },
          { id: uid(), text: 'Dairy & eggs',         done: false, subtasks: [], expanded: false },
        ], expanded: false, created: Date.now() },

      { id: uid(), text: 'Submit Q2 report', done: false, priority: 'high', category: 'urgent',
        date: yStr, h24: '18', m24: '00', notes: 'Overdue — need to send ASAP',
        subtasks: [], expanded: false, created: Date.now() },
    ];
    save();
  }

  renderCatNav();
  renderSwatches();
  render();
})();
