import { store, normalize, uid, SECTIONS, STYLE } from './store.js';

const app = document.getElementById('app');
const dialog = document.getElementById('dialog');
const message = document.getElementById('message');

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}
const button = (label, onclick, className = '') => el('button', { type: 'button', textContent: label, onclick: () => guard(onclick), className });
const fail = (error) => {
  console.error(error);
  message.hidden = false;
  message.textContent = 'That did not work: ' + error.message + '. Your saved data was not replaced.';
};
const guard = async (fn) => {
  try { message.hidden = true; await fn(); } catch (e) { fail(e); }
};

// fields: [key, label, value, multiline]. Resolves to values, or null if cancelled.
function ask(title, fields, ok = 'Save') {
  const inputs = fields.map(([key, label, value = '', multi], i) => {
    const input = el(multi ? 'textarea' : 'input', { name: key, value, rows: 5, required: i === 0 && fields.length > 0 });
    return el('label', {}, label, input);
  });
  const form = el('form', { method: 'dialog' }, el('h2', { textContent: title }), ...inputs,
    el('div', { className: 'row' }, el('button', { value: 'cancel', textContent: 'Cancel', formNoValidate: true }), el('button', { value: 'ok', textContent: ok, className: 'primary' })));
  dialog.replaceChildren(form);
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => dialog.addEventListener('close', () => {
    resolve(dialog.returnValue === 'ok' ? Object.fromEntries(new FormData(form)) : null);
  }, { once: true }));
}

// Always re-read before writing so another open tab is not overwritten.
async function change(id, edit) {
  const data = await store.load();
  const project = data.projects.find((p) => p.id === id);
  if (!project) throw new Error('This story no longer exists');
  edit(project, data);
  project.updatedAt = Date.now();
  await store.save(data);
  await render();
}

const storyFields = (p = {}) => [
  ['title', 'Story title', p.title], ['description', 'Story description', p.description, true],
  ['genre', 'Genre', p.genre], ['world', 'Story world', p.world], ['style', 'Visual style', p.style || STYLE],
];

async function newStory() {
  const values = await ask('New story', storyFields(), 'Create story');
  if (!values?.title.trim()) return;
  const project = normalize(values);
  const data = await store.load();
  data.projects.push(project);
  await store.save(data);
  location.hash = project.id;
}

async function rename(p) {
  const v = await ask('Rename story', [['title', 'Story title', p.title]]);
  if (v?.title.trim()) await change(p.id, (x) => { x.title = v.title.trim(); });
}

async function remove(p) {
  if (!confirm(`Delete "${p.title}" and everything in it? This cannot be undone.`)) return;
  const data = await store.load();
  data.projects = data.projects.filter((x) => x.id !== p.id);
  await store.save(data);
  await render();
}

function thumbnail(p) {
  const hue = [...p.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  const t = el('div', { className: 'thumb', textContent: p.title.slice(0, 1).toUpperCase() });
  t.style.setProperty('--hue', p.builtIn ? 265 : hue);
  return t;
}

function card(p) {
  return el('article', {}, thumbnail(p), el('h3', { textContent: p.title }),
    el('p', { textContent: 'Last edited ' + new Date(p.updatedAt).toLocaleString() }),
    el('div', { className: 'row' }, button('Open', () => { location.hash = p.id; }, 'primary'), button('Rename', () => rename(p)), !p.builtIn && button('Delete', () => remove(p), 'danger')));
}

function workspace(p) {
  const edit = async () => {
    const v = await ask('Story settings', storyFields(p));
    if (v?.title.trim()) await change(p.id, (x) => Object.assign(x, v));
  };
  const editItem = async (section, item) => {
    const v = await ask((item ? 'Edit ' : 'Add to ') + section, [['name', 'Name', item?.name], ['notes', section === 'scripts' ? 'Script' : 'Notes', item?.notes, true]]);
    if (!v?.name.trim()) return;
    await change(p.id, (x) => {
      const found = item && x[section].find((i) => i.id === item.id);
      if (found) Object.assign(found, v);
      else x[section].push({ id: uid(), ...v });
    });
  };
  const removeItem = async (section, item) => {
    if (confirm(`Remove "${item.name}"?`)) await change(p.id, (x) => { x[section] = x[section].filter((i) => i.id !== item.id); });
  };
  return [
    el('a', { href: '#', textContent: '\u2039 All stories' }),
    el('h2', { textContent: p.title }),
    el('p', { textContent: p.description || 'No description yet.' }),
    el('p', { textContent: [p.genre, p.world, p.style].filter(Boolean).join(' | ') }),
    el('div', { className: 'row' }, button('Story settings', edit), p.builtIn && el('a', { href: 'studio.html', className: 'primary', textContent: 'Open 3D studio' })),
    !p.builtIn && el('p', { textContent: 'This story has its own empty library. The 3D studio is not available for new stories yet.' }),
    ...SECTIONS.map((s) => el('section', {},
      el('div', { className: 'row between' }, el('h3', { textContent: s[0].toUpperCase() + s.slice(1) }), button('Add', () => editItem(s))),
      ...(p[s].length ? p[s].map((i) => el('div', { className: 'item' }, el('span', {}, el('strong', { textContent: i.name }), el('small', { textContent: i.notes })), button('Edit', () => editItem(s, i)), button('Remove', () => removeItem(s, i), 'danger')))
        : [el('p', { textContent: 'Nothing here yet.' })]))),
  ];
}

async function exportBackup() {
  const data = await store.load();
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: 'hyperframe-backup.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Import only adds stories. It never overwrites existing ones.
async function importBackup(file) {
  const incoming = JSON.parse(await file.text());
  if (!Array.isArray(incoming?.projects)) throw new Error('That file is not a Hyperframe backup');
  const data = await store.load();
  for (const raw of incoming.projects) {
    const p = normalize(raw);
    const same = data.projects.find((x) => x.id === p.id);
    if (same && JSON.stringify(same) === JSON.stringify(p)) continue;
    if (same) Object.assign(p, { id: uid(), title: p.title + ' (imported)', builtIn: false });
    data.projects.push(p);
  }
  await store.save(data);
  await render();
}

async function render() {
  const data = await store.load();
  const open = data.projects.find((p) => p.id === location.hash.slice(1));
  if (open) return app.replaceChildren(...workspace(open).filter(Boolean));
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => file.files[0] && guard(() => importBackup(file.files[0])) });
  app.replaceChildren(
    button('Create new story', newStory, 'primary wide'),
    el('h2', { textContent: 'Your stories' }),
    el('div', { className: 'grid' }, ...data.projects.sort((a, b) => b.updatedAt - a.updatedAt).map(card)),
    el('p', { textContent: 'Stories are saved only in this browser. Export a backup to keep a copy.' }),
    el('div', { className: 'row' }, button('Export backup', exportBackup), button('Import backup', () => file.click())), file);
}

addEventListener('hashchange', () => { scrollTo(0, 0); guard(render); });
addEventListener('pageshow', () => guard(render));
addEventListener('storage', () => guard(render));
guard(render);
