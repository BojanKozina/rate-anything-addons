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
const hit = m => ({ id: m.index, title: m.name, subtitle: `${cap(m.type)}, CR ${rating(m)}`, picture: drawing(m.index)?.url ?? null });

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
  return found.map((m, i) => known[i] ?? { id: m.index, title: m.name, picture: drawing(m.index)?.url ?? null });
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
    credit: `From the D&D 5e SRD 5.1 (CC BY 4.0), through dnd5eapi.co.${drawing(id) ? ` Picture: ${drawing(id).credit}. Public domain, from Wikimedia Commons.` : ''}`
  };
}

/** Every monster in exactly one group. addon.json shows the same names as pictures to browse by. */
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

/**
 * Old public-domain drawings on Wikimedia Commons, matched by hand: where they come from, then
 * the monsters (every age of a dragon shares one) and the file. A monster that is missing here
 * has no picture.
 */
const ART = [
  ["Dictionnaire infernal, drawn by Louis Le Breton, 1863", {
    "kobold": "a/a9/Ill_dict_infernal_p0191-175_cobales.jpg",
    "duergar": "9/9e/Duergars.png",
    "deep-gnome-svirfneblin": "9/9b/Ill_dict_infernal_p0320-304_gnomes.jpg",
    "will-o-wisp": "4/44/Ill_dict_infernal_p0287-271_feux_follets.jpg",
    "specter wraith": "6/64/Ill_dict_infernal_p0275-259_fantomes_2.jpg",
    "pit-fiend": "9/94/Asmodeus.jpg",
    "chain-devil": "4/4d/Alastor_%28Dictionnaire_Infernal%29.png",
    "bone-devil": "c/cd/Ill_dict_infernal_p0270-254_eurynome_demon.jpg",
    "dretch": "a/a4/Ill_dict_infernal_p0600_ronwe.jpg",
    "nalfeshnee": "f/f5/Ill_dict_infernal_p0100-86_behemoth.jpg",
    "vrock": "2/21/Ill_dict_infernal_p0455_malphas.jpg",
    "magma-mephit steam-mephit": "e/e8/Dictionnaire_Infernal_-_Ukobach.jpg",
    "hell-hound": "a/a7/Ill_dict_infernal_p0461_marchocias.jpg",
    "quasit": "1/16/Ill_dict_infernal_p0489_monturesdesesprits.jpg",
    "night-hag": "c/c4/Aliorumnas.png",
    "mage": "e/e0/Astrologues_-_1.png",
    "bandit": "2/2f/Ill_dict_infernal_p0639_sorciersbandits.jpg",
    "swarm-of-insects": "9/99/Ill_dict_infernal_p0103-89_belzebuth.jpg",
    "crocodile giant-crocodile": "c/c8/Ill_dict_infernal_p0207-191_crocodiles.jpg",
    "owl giant-owl": "c/c3/Ill_dict_infernal_p0350-334_hibou.jpg",
    "frog giant-frog": "4/42/Ill_dict_infernal_p0594_revenants.jpg",
    "poisonous-snake giant-poisonous-snake swarm-of-poisonous-snakes": "f/fd/Ill_dict_infernal_p0624_serpentdemer.jpg",
    "wolf dire-wolf winter-wolf worg werewolf-wolf": "9/92/Ill_dict_infernal_p0430_loup.jpg"
  }],
  ["Medieval English bestiary (British Library, Harley MS 3244)", {
    "green-dragon": "2/2b/Dragon_3244.jpg",
    "red-dragon": "9/98/Dragon_Harley_MS_3244.png",
    "griffon": "e/e0/Griffon_3244.jpg",
    "salamander": "f/ff/Salamandre_3244.jpg",
    "satyr": "1/11/Satyr_3244.jpg"
  }],
  ["Medieval English bestiary (British Library, Royal MS 12 C XIX)", {
    "centaur": "6/6b/Centaure_royal_MS_12.jpg",
    "white-dragon flying-snake": "0/07/Jaculus_royal_MS12.jpg",
    "manticore": "f/f5/Manticore_royal_MS12.jpg"
  }],
  ["Medieval bestiary (British Library, Additional MS 11283)", {
    "copper-dragon": "f/f7/BL-Add_11283%2C_fo.025r-draco.jpg"
  }],
  ["Aberdeen Bestiary, 12th century", {
    "basilisk": "c/cc/Aberdeen_Bestiary_Basilisk.jpg",
    "brass-dragon": "3/36/AberdeenBestiaryFolio065vDragonDetail.jpg",
    "boar giant-boar wereboar-boar": "a/a0/%D0%94%D0%B8%D0%BA%D0%B8%D0%B5_%D0%BA%D0%B0%D0%B1%D0%B0%D0%BD%D1%8B._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "goat giant-goat": "a/ac/%D0%94%D0%B8%D0%BA%D0%B8%D0%B9_%D0%BA%D0%BE%D0%B7%D0%B5%D0%BB._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "cat": "2/2d/%D0%9A%D0%BE%D1%88%D0%BA%D0%B8._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "weasel giant-weasel": "1/12/%D0%9B%D0%B0%D1%81%D0%BA%D0%B0._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "ape giant-ape": "b/b0/%D0%9E%D0%B1%D0%B5%D0%B7%D1%8C%D1%8F%D0%BD%D1%8B._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "eagle giant-eagle": "b/b9/%D0%9E%D1%80%D0%BB%D1%8B._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "blink-dog": "d/d7/%D0%A1%D0%BE%D0%B1%D0%B0%D0%BA%D0%B8._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "hawk blood-hawk": "7/7d/%D0%AF%D1%81%D1%82%D1%80%D0%B5%D0%B1._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "gold-dragon": "3/3b/%D0%A3%D0%B4%D0%B0%D0%B2._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png",
    "blue-dragon": "1/12/%D0%A1%D1%86%D0%B8%D1%82%D0%B0%D0%BB%D0%B8%D1%81._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png"
  }],
  ["Iconographia Zoologica, University of Amsterdam, 1700–1880", {
    "tiger weretiger-tiger": "9/99/Felis_tigris_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22100099.tif",
    "lion": "e/e7/Felis_leo_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22100019.tif",
    "panther": "8/80/Felis_pardus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22100208.tif",
    "baboon": "3/30/Cynocephalus_doguera_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ20100027.tif",
    "badger giant-badger": "f/fd/Meles_anakuma_-_met_schedel_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22500169.tif",
    "black-bear": "a/a4/Ursus_americanus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_%28white_background%29.jpg",
    "polar-bear": "a/a8/Ursus_maritimus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22600069.tif",
    "brown-bear werebear-bear": "5/5d/Ursus_arctos_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_%28white_background%29.jpg",
    "deer": "e/e9/Cervus_elaphus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ21500212.tif",
    "elk giant-elk": "0/00/Cervus_alces_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ21500098.tif",
    "warhorse": "3/3f/Equus_caballus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ21700075.tif",
    "riding-horse draft-horse pony": "d/dd/Equus_caballus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ21800009.tif",
    "jackal": "b/bd/Canis_aureus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22200037.tif",
    "mastiff": "1/1b/Canis_familiaris_danicus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22300063.tif",
    "rat giant-rat giant-rat-diseased swarm-of-rats wererat-rat": "d/de/Mus_decumanus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ20500079.tif",
    "giant-toad": "a/ac/Bufo_vulgaris_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ11500139.tif",
    "spider giant-spider giant-wolf-spider phase-spider swarm-of-spiders": "e/ee/Mygale_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBAINV0274_068_14_0008.tif",
    "giant-fire-beetle swarm-of-beetles": "d/d2/Lucanus_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBAINV0274_018_13_0010.tif",
    "quipper swarm-of-quippers": "0/0f/Serrasalmo_piraya_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ14700093.tif",
    "vulture giant-vulture": "7/75/Vultur_chincou_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ18100045.tif",
    "raven swarm-of-ravens": "5/51/Corvus_corax_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ15700199.tif",
    "hyena giant-hyena": "9/90/Hyaena_crocuta_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22200083.tif",
    "bat giant-bat swarm-of-bats": "9/96/Vespertilio_bonariensis_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ20800083.tif",
    "vampire-bat": "7/74/Phyllostoma_spectrum_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ20700079.tif",
    "constrictor-snake giant-constrictor-snake": "9/9a/Boa_constrictor_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ11900023.tif",
    "elephant": "3/3d/Elephas_africanus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ22000092.tif"
  }],
  ["Friedrich Justin Bertuch, 1806", {
    "cockatrice": "d/dd/Bertuch-Basilisk.png",
    "bronze-dragon": "4/48/Friedrich-Johann-Justin-Bertuch_Mythical-Creature-Dragon_1806-d%C3%A9tour%C3%A9.png",
    "unicorn": "0/0f/Bertuch-Unicorn.png"
  }],
  ["After Charles Owen, 1741", {
    "wyvern": "a/af/Winged_Dragon_after_Owen_1741.png",
    "silver-dragon": "f/fe/Ethiopian_Dragon_after_Owen_1741.png"
  }],
  ["Woodcut, 1658", {
    "black-dragon": "e/ef/WingedDragon.jpg"
  }],
  ["Jan Jonston, 1665", {
    "hydra": "7/74/Historiae_naturalis_de_serpentibus_libri_II_1665_%2822303304%29_%28cropped%29.jpg"
  }],
  ["Jan Jonston, 1657", {
    "gorgon": "5/55/Catoblepas_1657_%2822295803%29.jpg"
  }],
  ["Ulisse Aldrovandi, Monstrorum historia, 1642", {
    "harpy": "3/3b/Harpyje.jpg"
  }],
  ["Arthur Rackham", {
    "merfolk": "0/0a/A_Crowned_Merman_-_Arthur_Rackham.jpg"
  }],
  ["Caravaggio, about 1597", {
    "medusa": "1/15/Caravaggio_-_Medusa_-_Google_Art_Project.jpg"
  }],
  ["George Frederic Watts, 1885", {
    "minotaur": "e/ec/George_Frederic_Watts_-_The_Minotaur_-_Google_Art_Project.jpg"
  }],
  ["Greek plate from Apulia, Louvre", {
    "chimera": "b/b3/Chimera_Apulia_Louvre_K362.jpg"
  }],
  ["Greek vase by the Eumenides Painter, Louvre", {
    "erinyes": "c/cc/Klytaimnestra_Erinyes_Louvre_Cp710.jpg"
  }],
  ["Indian painting, about 1830", {
    "rakshasa": "2/2a/The_three-headed_rakshasa_Trishiras_sits_in_lalitasana_on_a_throne_facing_a_fire_altar_in_which_a_severed_head_is_burning.jpg"
  }],
  ["Mikoláš Aleš, 1899", {
    "clay-golem": "f/f1/Golem_%E2%80%93_Mikol%C3%A1%C5%A1_Ale%C5%A1_%28Star%C3%A9_pov%C4%9Bsti_%C4%8Desk%C3%A9%29.jpg"
  }],
  ["Katsushika Hokusai", {
    "oni": "4/4a/Kobo_Daishi_Practicing_the_Tantra%2C_with_Demon_and_Wolf%2C_by_Hokusai.jpg"
  }],
  ["Louis Huard", {
    "hill-giant": "3/30/Louis_Huard_-_Giant_Skrymir_and_Thor.jpg"
  }],
  ["Ludwig Pietsch, 1865", {
    "frost-giant": "2/2b/Thor_und_Hrungnir.jpg"
  }],
  ["John Charles Dollman, 1909", {
    "fire-giant": "7/7d/The_giant_with_the_flaming_sword_by_Dollman.jpg"
  }],
  ["John Bauer, 1915", {
    "troll": "c/c7/John_Bauer_1915.jpg"
  }],
  ["John D. Batten, 1890", {
    "goblin": "a/ac/Goblin_illustration_from_19th_century.png"
  }],
  ["Francisco de Goya, 1799", {
    "bugbear": "a/ac/Francisco_de_Goya%2C_Que_viene_el_coco_%28Here_Comes_the_Bogey-Man%29%2C_published_1799%2C_NGA_7459.jpg"
  }],
  ["Bernard de Montfaucon", {
    "druid": "2/27/Two_Druids.PNG"
  }],
  ["Henry Fuseli, The Nightmare, 1781", {
    "nightmare succubus-incubus": "1/15/Johann_Heinrich_F%C3%BCssli_-_The_Nightmare_55.5.A-d1-2019-04-15.jpg"
  }],
  ["Arthur Rackham, 1920", {
    "green-hag": "e/e7/11_The_Hag_of_the_Mill_was_a_bony%2C_thin_pole_of_a_hag_with_odd_feet.jpg"
  }],
  ["Old print of the Hammersmith Ghost", {
    "ghost": "0/02/Hammersmith_Ghost.PNG"
  }],
  ["After Robert Smirke, 1840", {
    "ghoul ghast": "0/0e/Amine_Discovered_with_the_Goule.jpg"
  }],
  ["Michael Wolgemut, Nuremberg Chronicle", {
    "skeleton": "a/a7/Nuremberg_chronicles_-_Dance_of_Death_%28CCLXIIIIv%29.jpg"
  }],
  ["Pierre Denys de Montfort, 1801", {
    "kraken octopus giant-octopus": "4/44/Le_Poulpe_Colossal.jpg"
  }],
  ["Rembert Dodoens, 1583", {
    "awakened-shrub": "6/68/Mandragoras_454_Dodoens_1583.png"
  }],
  ["Mexican codex, about the 15th century", {
    "couatl": "e/e5/Quetzalc%C3%B3atl_como_la_serpiente_emplumada_y_el_dios_del_viento_Eh%C3%A9catl%2C_en_el_folio_19.jpg"
  }],
  ["Simon Blocquel, about 1838", {
    "imp": "6/69/Imp_with_cards_-_illustration_from_Le_grand_Etteilla.jpg"
  }],
  ["Howard Pyle, 1903", {
    "archmage": "7/79/Arthur-Pyle_The_Enchanter_Merlin.JPG"
  }],
  ["Albrecht Dürer, 1513", {
    "knight": "0/0a/Albrecht_D%C3%BCrer%2C_Knight%2C_Death_and_Devil%2C_1513%2C_NGA_6637.jpg"
  }],
  ["Roman mosaic from Zliten, about AD 200", {
    "gladiator": "7/7e/Gladiators_from_the_Zliten_mosaic_3.JPG"
  }],
  ["Joseph Nicholls, 1736", {
    "bandit-captain": "3/30/Edward_Teach_Commonly_Call%27d_Black_Beard_%28bw%29_%28cropped%29.jpg"
  }],
  ["Daniel Hopfer", {
    "guard veteran": "e/ea/Five_German_Soldiers_MET_DP822162.jpg"
  }],
  ["Dante Gabriel Rossetti, about 1860", {
    "doppelganger": "2/2d/Dante_Gabriel_Rossetti_-_How_They_Met_Themselves_%281860-64_circa%29.jpg"
  }],
  ["Guido Reni, about 1630", {
    "solar planetar": "7/7a/GuidoReni_MichaelDefeatsSatan.jpg"
  }],
  ["Eduard Oscar Schmidt, 1878", {
    "crab giant-crab": "7/74/Gro%C3%9Fer_Taschenkrebs.png"
  }],
  ["Charles R. Knight, 1916", {
    "mammoth": "9/93/Wooly_Mammoths.jpg"
  }],
  ["Charles R. Knight, 1903", {
    "saber-toothed-tiger": "4/4f/Smilodon_Knight.jpg"
  }],
  ["Othniel Charles Marsh, 1896", {
    "triceratops": "f/f5/Triceratops_prorsus_old.jpg"
  }],
  ["Henry De la Beche, 1830", {
    "plesiosaurus": "a/a0/Duria_Antiquior.jpg"
  }],
  ["Albrecht Dürer, 1515", {
    "rhinoceros": "b/bc/The_Rhinoceros_%28NGA_1964.8.697%29_enhanced.png"
  }]
];

const drawings = new Map(ART.flatMap(([credit, files]) => Object.entries(files).flatMap(([ids, file]) => {
  const name = file.split('/')[2];
  const url = `https://thumb.wikimedia.org/wikipedia/commons/thumb/${file}/${name.endsWith('.tif') ? `lossy-page1-500px-${name}.jpg` : `500px-${name}`}`;
  return ids.split(' ').map(id => [id, { url, credit }]);
})));
const drawing = id => drawings.get(id.replace(/^(adult|ancient|young)-(?=.*-dragon$)|-wyrmling$/g, ''));

rateAnything({ search, open });
