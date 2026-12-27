// Project storage. load/save are async so a cloud adapter can replace localStorage later.
const KEY = 'hyperframe.v1';
export const SECTIONS = ['characters', 'environments', 'scenes', 'animations', 'scripts', 'assets'];
export const STYLE = 'Realistic Roblox-style 3D';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const text = (v) => (typeof v === 'string' ? v : '');
const entry = (name, notes = '') => ({ id: uid(), name, notes });

export function normalize(p = {}) {
  const out = {
    id: text(p.id) || uid(), title: text(p.title) || 'Untitled story', description: text(p.description),
    genre: text(p.genre), world: text(p.world), style: text(p.style) || STYLE, builtIn: p.builtIn === true,
    createdAt: Number(p.createdAt) || Date.now(), updatedAt: Number(p.updatedAt) || Date.now(),
    settings: p.settings && typeof p.settings === 'object' ? p.settings : {},
  };
  for (const s of SECTIONS)
    out[s] = (Array.isArray(p[s]) ? p[s] : []).map((i) => ({
      id: text(i?.id) || uid(), name: text(i?.name), notes: text(i?.notes),
      ...(i?.look && typeof i.look === 'object' && { look: i.look }),
    }));
  return out;
}

const inThisTown = () => normalize({
  id: 'in-this-town', title: 'IN THIS TOWN', builtIn: true, genre: 'Medieval action', world: 'Medieval tournament town',
  characters: [entry('Kael', 'Main character. One sword, dark-purple Void Aura.'), entry('Alex', 'Rival and best friend. Two swords, blue lightning.'), entry('Lucian', 'Strongest swordsman. Two legendary swords, golden-white aura.')],
  environments: [entry('Tournament stadium')],
  animations: [entry('Idle'), entry('Walk'), entry('Sword swing')],
});

export const store = {
  async load() {
    const raw = localStorage.getItem(KEY);
    if (raw === null) {
      const data = { version: 1, projects: [inThisTown()] };
      await this.save(data);
      return data;
    }
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.projects)) throw new Error('Saved projects are unreadable');
    return { version: 1, projects: data.projects.map(normalize) };
  },
  async save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  },
};
