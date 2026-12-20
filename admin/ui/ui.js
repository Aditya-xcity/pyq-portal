// Admin UI. All dynamic text is inserted with textContent / value, never innerHTML.
const $ = (s, el = document) => el.querySelector(s);
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid ?? '')));
  return el;
};

let token = sessionStorage.getItem('adminToken') ?? '';
const toast = (msg) => {
  const t = $('#toast');
  t.textContent = msg;
  t.style.display = 'block';
  setTimeout(() => (t.style.display = 'none'), 3500);
};

async function api(method, path, body, raw) {
  const res = await fetch(path, {
    method,
    headers: { 'X-Admin-Token': token, ...(body && !raw ? { 'Content-Type': 'application/json' } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    token = prompt('Admin token (printed in the terminal where the server started):') ?? '';
    sessionStorage.setItem('adminToken', token);
    if (token) return api(method, path, body, raw);
  }
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

const state = { tab: 'inbox', data: null, selected: null, docs: [], q: '' };
const TABS = [['inbox', 'Inbox'], ['published', 'Published'], ['trash', 'Trash'], ['dups', 'Duplicates'], ['courses', 'Courses'], ['git', 'Git & publish']];

async function refresh() {
  state.data = await api('GET', '/api/state');
  state.docs = (await api('GET', '/api/documents')).documents;
  render();
}

function metaForm(initial, unis) {
  const f = {};
  const input = (name, label, type = 'text', opts) => {
    const el = opts
      ? h('select', {}, h('option', { value: '' }, '—'), opts.map((o) => h('option', { value: o[0] }, o[1])))
      : h('input', { type, name });
    el.value = initial?.[name] ?? '';
    f[name] = el;
    return h('label', {}, label, el);
  };
  const form = h('div', { class: 'form' },
    input('universityId', 'University', 'text', unis.map((u) => [u.id, u.short])),
    input('branch', 'Branch', 'text', [['CSE', 'CSE'], ['Common', 'Common (first year)']]),
    input('semester', 'Semester', 'number'),
    input('group', 'Group', 'text', [['Chemistry', 'Chemistry'], ['Physics', 'Physics']]),
    input('courseCode', 'Course code (TCS-509)'),
    input('subject', 'Subject'),
    input('examType', 'Exam type', 'text', [['mid', 'Mid'], ['end', 'End']]),
    input('examYear', 'Year', 'number'),
    input('examMonth', 'Month (1-12)', 'number'),
    input('examSet', 'Set (A-D)'),
  );
  const get = () => Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value || undefined]));
  return { form, get };
}

function viewInbox(root) {
  const items = state.data.inbox;
  const list = h('ul', { class: 'list' }, items.map((i) =>
    h('li', {}, h('button', { 'aria-pressed': state.selected === i.rel, onclick: () => { state.selected = i.rel; render(); } }, i.rel))));
  const right = h('div', { class: 'panel' });
  if (state.selected && items.some((i) => i.rel === state.selected)) {
    const draft = state.data.drafts[state.selected]?.meta;
    const { form, get } = metaForm(draft, state.data.universities);
    right.append(
      h('strong', {}, state.selected),
      h('iframe', { title: 'PDF preview', src: `/api/file?root=inbox&path=${encodeURIComponent(state.selected)}&t=${encodeURIComponent(token)}` }),
      form,
      h('div', { class: 'row' },
        h('button', { onclick: async () => { try { const r = await api('POST', '/api/draft', { file: state.selected, meta: get() }); toast(r.valid ? 'Draft saved' : 'Saved, still incomplete: ' + r.errors.join(', ')); await refresh(); } catch (e) { toast(e.message); } } }, 'Save draft'),
        h('button', { class: 'primary', onclick: async () => { try { const r = await api('POST', '/api/publish', { file: state.selected, meta: get() }); toast('Published to ' + r.path + (r.warning ? ' (' + r.warning + ')' : '')); state.selected = null; await refresh(); } catch (e) { toast(e.message); } } }, 'Publish')));
  } else right.append(h('p', { class: 'muted' }, 'Select an inbox file to preview and classify it. Nothing is public until you publish and then commit.'));
  const pdfInput = h('input', { type: 'file', accept: '.pdf', multiple: true, 'aria-label': 'Add PDFs' });
  const zipInput = h('input', { type: 'file', accept: '.zip', 'aria-label': 'Import ZIP' });
  pdfInput.addEventListener('change', async () => {
    for (const f of pdfInput.files) { try { await api('POST', `/api/upload?name=${encodeURIComponent(f.name)}`, null, f); } catch (e) { toast(f.name + ': ' + e.message); } }
    toast('Upload finished'); await refresh();
  });
  zipInput.addEventListener('change', async () => {
    const f = zipInput.files[0];
    if (!f) return;
    try { const r = await api('POST', `/api/import-zip?name=${encodeURIComponent(f.name)}`, null, f); toast(`Extracted ${r.extracted}, skipped ${r.skipped.length}`); await refresh(); } catch (e) { toast(e.message); }
  });
  root.append(h('div', { class: 'row panel' }, h('label', {}, 'Add PDFs', pdfInput), h('label', {}, 'Import ZIP', zipInput), h('span', { class: 'muted' }, `${items.length} in inbox`)),
    h('div', { class: 'split' }, h('div', { class: 'panel' }, list), right));
}

function viewPublished(root) {
  const q = state.q.toLowerCase();
  const docs = state.docs.filter((d) => !q || `${d.courseCode} ${d.subject} ${d.originalFilename} ${d.universityId}`.toLowerCase().includes(q)).slice(0, 400);
  const list = h('ul', { class: 'list' }, docs.map((d) => h('li', {}, h('button', { 'aria-pressed': state.selected === d.id, onclick: () => { state.selected = d.id; render(); } }, `${d.universityId.toUpperCase()} · ${d.courseCode ?? '—'} · ${d.originalFilename}`))));
  const search = h('input', { type: 'search', placeholder: 'Filter…', value: state.q, 'aria-label': 'Filter published documents' });
  search.addEventListener('input', () => { state.q = search.value; render(); $('input[type=search]')?.focus(); });
  const right = h('div', { class: 'panel' });
  const doc = state.docs.find((d) => d.id === state.selected);
  if (doc) {
    const { form, get } = metaForm(doc, state.data.universities);
    right.append(h('strong', {}, doc.path), h('iframe', { title: 'PDF preview', src: `/api/file?root=public&path=${encodeURIComponent(doc.path)}&t=${encodeURIComponent(token)}` }), form,
      h('div', { class: 'row' },
        h('button', { class: 'primary', onclick: async () => { try { await api('POST', '/api/update', { id: doc.id, meta: get() }); toast('Updated'); await refresh(); } catch (e) { toast(e.message); } } }, 'Save changes'),
        h('button', { class: 'danger', onclick: async () => { if (!confirm('Move this document to the trash? It can be restored from the Trash tab.')) return; try { await api('POST', '/api/delete', { id: doc.id, confirm: true }); state.selected = null; toast('Moved to trash'); await refresh(); } catch (e) { toast(e.message); } } }, 'Move to trash')));
  } else right.append(h('p', { class: 'muted' }, 'Select a document.'));
  root.append(h('div', { class: 'split' }, h('div', { class: 'panel' }, search, list), right));
}

function viewTrash(root) {
  const t = state.data.trash;
  root.append(h('div', { class: 'panel' }, t.length === 0 ? h('p', { class: 'muted' }, 'Trash is empty.') : t.map((b) =>
    h('div', { class: 'row' }, h('span', {}, b), h('button', { onclick: async () => { try { await api('POST', '/api/restore', { bucket: b }); toast('Restored'); await refresh(); } catch (e) { toast(e.message); } } }, 'Restore')))));
}

async function viewDups(root) {
  const { groups } = await api('GET', '/api/duplicates');
  root.append(h('div', { class: 'panel' }, groups.length === 0 ? h('p', { class: 'muted' }, 'No exact duplicates (by SHA-256).') : groups.map((g) => h('pre', {}, g.map((x) => `${x.where}: ${x.ref}`).join('\n')))));
}

function viewCourses(root) {
  const u = h('select', { 'aria-label': 'University' }, state.data.universities.map((x) => h('option', { value: x.id }, x.short)));
  const code = h('input', { placeholder: 'TCS-509', 'aria-label': 'Course code' });
  const name = h('input', { placeholder: 'Subject name', 'aria-label': 'Subject name' });
  root.append(h('div', { class: 'panel' }, h('div', { class: 'row' }, u, code, name,
    h('button', { class: 'primary', onclick: async () => { try { await api('POST', '/api/course', { universityId: u.value, code: code.value, name: name.value }); toast('Saved'); await refresh(); } catch (e) { toast(e.message); } } }, 'Add / rename subject'))));
}

async function viewGit(root) {
  const s = await api('GET', '/api/git/status');
  const out = h('pre', {}, s.changes.join('\n') || 'No pending changes in published resources.');
  const msg = h('input', { placeholder: 'Commit message', maxlength: 200, 'aria-label': 'Commit message' });
  root.append(h('div', { class: 'panel' },
    h('p', {}, `Branch ${s.branch} · committing as ${s.identity}`), out,
    h('div', { class: 'row' }, h('button', { onclick: async () => { try { out.textContent = (await api('POST', '/api/git/preview')).stat || 'Nothing staged.'; } catch (e) { toast(e.message); } } }, 'Preview commit'), msg,
      h('button', { class: 'primary', onclick: async () => { if (!msg.value.trim() || !confirm('Commit the previewed changes?')) return; try { out.textContent = (await api('POST', '/api/git/commit', { message: msg.value, confirm: true })).output; } catch (e) { toast(e.message); } } }, 'Commit'),
      h('button', { onclick: async () => { if (!confirm(`Push ${s.branch} to origin? (never forced)`)) return; try { out.textContent = (await api('POST', '/api/git/push', { confirm: true })).output || 'Pushed.'; } catch (e) { toast(e.message); } } }, 'Push'))));
}

async function render() {
  const nav = $('#tabs');
  nav.replaceChildren(...TABS.map(([k, l]) => h('button', { 'aria-pressed': state.tab === k, onclick: () => { state.tab = k; state.selected = null; render(); } }, l)));
  const root = $('#main');
  root.replaceChildren();
  if (!state.data) return;
  try { await ({ inbox: viewInbox, published: viewPublished, trash: viewTrash, dups: viewDups, courses: viewCourses, git: viewGit })[state.tab](root); } catch (e) { toast(e.message); }
}

refresh().catch((e) => toast(e.message));
