const API = 'https://www.dnd5eapi.co';
/** The API has no search with stats, so the first few results are looked up one by one. */
const LOOK_UP = 24;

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
const hit = m => ({ id: m.index, title: m.name, subtitle: `${cap(m.type)}, CR ${rating(m)}`, picture: card(m.index) });

async function search(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const start = words.join(' ');
  const group = Object.keys(GROUPS).find(g => g.toLowerCase() === start);
  const inside = group && new Set(GROUPS[group].split(' '));
  const found = (await all())
    .filter(m => (inside ? inside.has(m.index) : words.every(w => m.name.toLowerCase().includes(w))))
    .sort((a, b) => b.name.toLowerCase().startsWith(start) - a.name.toLowerCase().startsWith(start));
  // one that can't be looked up right now still shows by name
  const known = await Promise.all(found.slice(0, LOOK_UP).map(m => monster(m.index).then(hit, () => null)));
  return found.map((m, i) => known[i] ?? { id: m.index, title: m.name, picture: card(m.index) });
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
    credit: `From the D&D 5e SRD 5.1 (CC BY 4.0), through dnd5eapi.co.`
  };
}

/** Every monster in exactly one group. addon.json shows the same names to browse by, and each has a card in pictures/. */
const GROUPS = {
  'Big cats': 'cat lion panther tiger saber-toothed-tiger',
  'Bears': 'black-bear brown-bear polar-bear',
  'Wolves and dogs': 'wolf dire-wolf mastiff jackal hyena giant-hyena winter-wolf worg death-dog',
  'Apes': 'ape giant-ape baboon',
  'Hoofed animals': 'boar giant-boar camel deer elk giant-elk goat giant-goat draft-horse riding-horse warhorse pony mule',
  'Elephants and rhinos': 'elephant mammoth rhinoceros',
  'Small beasts': 'badger giant-badger bat giant-bat swarm-of-bats rat giant-rat giant-rat-diseased swarm-of-rats weasel giant-weasel',
  'Birds': 'axe-beak blood-hawk eagle giant-eagle hawk owl giant-owl raven swarm-of-ravens vulture giant-vulture',
  'Reptiles and frogs': 'constrictor-snake giant-constrictor-snake crocodile giant-crocodile flying-snake frog giant-frog lizard giant-lizard poisonous-snake giant-poisonous-snake swarm-of-poisonous-snakes giant-toad',
  'Spiders and insects': 'spider giant-spider giant-wolf-spider swarm-of-spiders scorpion giant-scorpion giant-centipede swarm-of-centipedes giant-fire-beetle swarm-of-beetles giant-wasp swarm-of-wasps swarm-of-insects stirge',
  'Sea animals': 'crab giant-crab octopus giant-octopus sea-horse giant-sea-horse reef-shark hunter-shark giant-shark killer-whale quipper swarm-of-quippers',
  'Dinosaurs': 'plesiosaurus triceratops tyrannosaurus-rex',
  'Black dragons': 'black-dragon-wyrmling young-black-dragon adult-black-dragon ancient-black-dragon',
  'Blue dragons': 'blue-dragon-wyrmling young-blue-dragon adult-blue-dragon ancient-blue-dragon',
  'Brass dragons': 'brass-dragon-wyrmling young-brass-dragon adult-brass-dragon ancient-brass-dragon',
  'Bronze dragons': 'bronze-dragon-wyrmling young-bronze-dragon adult-bronze-dragon ancient-bronze-dragon',
  'Copper dragons': 'copper-dragon-wyrmling young-copper-dragon adult-copper-dragon ancient-copper-dragon',
  'Gold dragons': 'gold-dragon-wyrmling young-gold-dragon adult-gold-dragon ancient-gold-dragon',
  'Green dragons': 'green-dragon-wyrmling young-green-dragon adult-green-dragon ancient-green-dragon',
  'Red dragons': 'red-dragon-wyrmling young-red-dragon adult-red-dragon ancient-red-dragon',
  'Silver dragons': 'silver-dragon-wyrmling young-silver-dragon adult-silver-dragon ancient-silver-dragon',
  'White dragons': 'white-dragon-wyrmling young-white-dragon adult-white-dragon ancient-white-dragon',
  'Lesser dragons': 'dragon-turtle pseudodragon wyvern',
  'Goblins and orcs': 'bugbear goblin hobgoblin gnoll kobold orc',
  'Werecreatures': 'werebear-bear werebear-human werebear-hybrid wereboar-boar wereboar-human wereboar-hybrid wererat-human wererat-hybrid wererat-rat weretiger-human weretiger-hybrid weretiger-tiger werewolf-human werewolf-hybrid werewolf-wolf',
  'Hidden folk': 'deep-gnome-svirfneblin drow duergar grimlock lizardfolk merfolk sahuagin',
  'People': 'acolyte archmage assassin bandit bandit-captain berserker commoner cult-fanatic cultist druid gladiator guard half-red-dragon-veteran knight mage noble priest scout spy thug tribal-warrior veteran',
  'Winged monsters': 'chimera cockatrice griffon harpy hippogriff manticore roc androsphinx gynosphinx',
  'Serpents and hydras': 'basilisk behir guardian-naga spirit-naga hydra medusa purple-worm remorhaz kraken',
  'Half-human monsters': 'centaur doppelganger drider lamia merrow minotaur',
  'Dungeon creatures': 'ankheg bulette darkmantle ettercap gorgon grick mimic owlbear phase-spider roper rust-monster tarrasque',
  'Skeletons and zombies': 'skeleton minotaur-skeleton warhorse-skeleton zombie ogre-zombie ghoul ghast',
  'Ghosts': 'ghost shadow specter wraith will-o-wisp',
  'Vampires': 'vampire-vampire vampire-bat vampire-mist vampire-spawn',
  'Mummies and liches': 'lich mummy mummy-lord wight',
  'Demons': 'balor dretch glabrezu hezrou marilith nalfeshnee quasit vrock',
  'Devils': 'barbed-devil bearded-devil bone-devil chain-devil erinyes horned-devil ice-devil imp lemure pit-fiend',
  'Other fiends': 'hell-hound night-hag nightmare rakshasa succubus-incubus',
  'Giants': 'cloud-giant ettin fire-giant frost-giant hill-giant ogre oni stone-giant storm-giant troll',
  'Elementals': 'air-elemental azer djinni dust-mephit earth-elemental efreeti fire-elemental gargoyle ice-mephit invisible-stalker magma-mephit magmin salamander steam-mephit water-elemental xorn',
  'Constructs': 'animated-armor clay-golem flesh-golem flying-sword homunculus iron-golem rug-of-smothering shield-guardian stone-golem',
  'Plants': 'awakened-shrub awakened-tree shambling-mound shrieker treant violet-fungus',
  'Fey': 'blink-dog dryad green-hag satyr sea-hag sprite',
  'Celestials': 'couatl deva pegasus planetar solar unicorn',
  'Aberrations': 'aboleth chuul cloaker gibbering-mouther otyugh',
  'Oozes': 'black-pudding gelatinous-cube gray-ooze ochre-jelly'
};

const PICTURES = 'https://raw.githubusercontent.com/BojanKozina/rate-anything-addons/main/addons/bestiary/pictures';
/** These have a card of their own; every other monster wears the card of its group. */
const FAMOUS = `aboleth air-elemental animated-armor balor basilisk bugbear bulette centaur chimera cockatrice djinni drider
  drow earth-elemental efreeti fire-giant frost-giant gargoyle gnoll goblin gynosphinx harpy hell-hound imp
  iron-golem kobold kraken lich lizardfolk manticore medusa merfolk mummy night-hag ogre orc owlbear pegasus
  pit-fiend purple-worm rakshasa rust-monster satyr skeleton storm-giant tarrasque troll unicorn water-elemental
  zombie`.split(/\s+/);
const cards = new Map(Object.entries(GROUPS).flatMap(([name, ids]) => ids.split(' ').map(id => [id, `${PICTURES}/${name.toLowerCase().replace(/ /g, '-')}.webp`])));
FAMOUS.forEach(id => cards.set(id, `${PICTURES}/${id}.webp`));
const card = id => cards.get(id) ?? null;

rateAnything({ search, open });
