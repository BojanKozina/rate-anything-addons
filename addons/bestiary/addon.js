const API = 'https://www.dnd5eapi.co';
/** The API has no search with stats, so the first few results are looked up one by one. */
const LOOK_UP = 12;

let names; // every monster's id and name, asked for once
const monsters = new Map();

const all = () => (names ??= getJson(`${API}/api/2014/monsters`).then(r => r.results).catch(e => { names = undefined; throw e; }));
const monster = id => {
  if (!monsters.has(id)) {
    monsters.set(id, getJson(`${API}/api/2014/monsters/${encodeURIComponent(id)}`).catch(e => { monsters.delete(id); throw e; }));
  }
  return monsters.get(id);
};

const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
const FRACTIONS = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
const rating = m => FRACTIONS[m.challenge_rating] ?? String(m.challenge_rating);
const picture = m => (m.image ? API + m.image : null);
const hit = m => ({ id: m.index, title: m.name, subtitle: `${cap(m.type)}, CR ${rating(m)}`, picture: picture(m) });

async function search(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const start = words.join(' ');
  const found = (await all())
    .filter(m => words.every(w => m.name.toLowerCase().includes(w)))
    .sort((a, b) => b.name.toLowerCase().startsWith(start) - a.name.toLowerCase().startsWith(start));
  // one that can't be looked up right now still shows by name
  const known = await Promise.all(found.slice(0, LOOK_UP).map(m => monster(m.index).then(hit, () => null)));
  return found.map((m, i) => known[i] ?? { id: m.index, title: m.name });
}

const ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const signed = n => (n < 0 ? `−${-n}` : `+${n}`);
const pairs = o => Object.entries(o ?? {}).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v === true ? '' : v}`.trim()).join(', ');
const moves = list => (list ?? []).map(a => ({
  title: a.name,
  meta: a.usage ? [a.usage.times && `${a.usage.times} ${a.usage.type}`, a.usage.dice && `recharge ${a.usage.min_value}–6`].filter(Boolean).join('') || cap(a.usage.type) : '',
  text: a.desc
}));
const skills = (m, kind) => m.proficiencies.filter(p => p.proficiency.name.startsWith(kind)).map(p => `${p.proficiency.name.slice(kind.length)} ${signed(p.value)}`).join(', ');

async function open(id) {
  const m = await monster(id);
  return {
    ...hit(m),
    subtitle: `${m.size} ${m.type}${m.subtype ? ` (${m.subtype})` : ''}, ${m.alignment}`,
    sections: m.desc?.length ? [{ title: 'About', text: [].concat(m.desc).join('\n') }] : [],
    facts: [
      { label: 'Challenge rating', value: `${rating(m)} (${m.xp.toLocaleString('en-US')} XP)` },
      { label: 'Type', value: cap(m.type) },
      { label: 'Size', value: m.size },
      { label: 'Hit points', value: `${m.hit_points} (${m.hit_points_roll})` },
      { label: 'Armor class', value: m.armor_class.map(a => `${a.value}${a.type === 'dex' ? '' : ` (${a.type})`}`).join(', ') },
      { label: 'Speed', value: pairs(m.speed) },
      ...ABILITIES.map(a => ({ label: cap(a), value: `${m[a]} (${signed(Math.floor((m[a] - 10) / 2))})` })),
      { label: 'Saving throws', value: skills(m, 'Saving Throw: ') },
      { label: 'Skills', value: skills(m, 'Skill: ') },
      { label: 'Weak to', value: m.damage_vulnerabilities.join(', ') },
      { label: 'Resists', value: m.damage_resistances.join(', ') },
      { label: 'Immune to', value: [...m.damage_immunities, ...m.condition_immunities.map(c => c.name.toLowerCase())].join(', ') },
      { label: 'Senses', value: pairs(m.senses) },
      { label: 'Languages', value: m.languages }
    ],
    lists: [
      { title: 'Abilities', rows: moves(m.special_abilities) },
      { title: 'Actions', rows: moves(m.actions) },
      { title: 'Reactions', rows: moves(m.reactions) },
      { title: 'Legendary actions', rows: moves(m.legendary_actions) }
    ],
    credit: 'From the D&D 5e SRD 5.1 (CC BY 4.0), through dnd5eapi.co.'
  };
}

rateAnything({ search, open });
