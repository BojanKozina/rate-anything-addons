const API = 'https://db.ygoprodeck.com/api/v7/cardinfo.php';

const hit = c => ({
  id: String(c.id),
  title: c.name,
  subtitle: c.atk === undefined ? c.humanReadableCardType : `${c.race}, ${c.atk < 0 ? '?' : c.atk} ATK`,
  picture: c.card_images[0].image_url_small
});

// what was found is kept while the add-on runs: YGOPRODeck asks for as few requests as possible
const cards = new Map();

async function search(text) {
  // what a click on a pack searches for
  const pack = /^pack: *(.+)/i.exec(text)?.[1];
  try {
    const { data } = await getJson(pack ? `${API}?cardset=${encodeURIComponent(pack)}` : `${API}?fname=${encodeURIComponent(text)}&num=42&offset=0`);
    data.forEach(c => cards.set(String(c.id), c));
    const start = text.toLowerCase();
    return data.sort((a, b) => b.name.toLowerCase().startsWith(start) - a.name.toLowerCase().startsWith(start)).map(hit);
  } catch (e) {
    if (e.status === 400) return []; // how it says that nothing matches
    throw e;
  }
}

/** The app draws the shine; it only has to know which kind. */
const shine = rarity =>
  /ghost/i.test(rarity) ? 'ghost'
  : /gold/i.test(rarity) ? 'gold'
  : /starlight|quarter century|collector|grand master|starfoil|shatterfoil|mosaic|parallel/i.test(rarity) ? 'rainbow'
  : /secret|platinum/i.test(rarity) ? 'prism'
  : /ultra|ultimate/i.test(rarity) ? 'gilded'
  : /super/i.test(rarity) ? 'shimmer' : null;

const price = (p, sign) => (Number(p) > 0 ? sign + p : '');

/** Asked for by its number a card comes without its other artworks, so it is asked for again by name. */
async function card(id) {
  const c = (await getJson(`${API}?id=${encodeURIComponent(id)}`)).data[0];
  return getJson(`${API}?name=${encodeURIComponent(c.name)}`).then(r => r.data[0], () => c);
}

async function open(id) {
  const c = cards.get(id) ?? await card(id);
  cards.set(id, c);
  const monster = c.atk !== undefined;
  const prices = c.card_prices?.[0] ?? {};
  return {
    title: c.name,
    subtitle: c.humanReadableCardType,
    picture: c.card_images[0].image_url,
    url: c.ygoprodeck_url,
    sections: [{ title: 'Card text', text: c.desc }],
    facts: [
      { label: monster ? 'Type' : 'Kind', value: c.race },
      { label: 'Attribute', value: c.attribute },
      { label: c.frameType === 'xyz' ? 'Rank' : 'Level', value: c.level },
      { label: 'Link rating', value: c.linkval },
      { label: 'Link arrows', value: c.linkmarkers?.join(', ') },
      { label: 'Pendulum scale', value: c.scale },
      { label: 'Attack', value: c.atk < 0 ? '?' : c.atk },
      { label: 'Defence', value: c.def < 0 ? '?' : c.def },
      { label: 'Archetype', value: c.archetype },
      { label: 'Cardmarket', value: price(prices.cardmarket_price, '€') },
      { label: 'TCGplayer', value: price(prices.tcgplayer_price, '$') }
    ],
    lists: [{
      title: 'Printed in',
      versions: 'Own it',
      rows: (c.card_sets ?? []).map(s => ({ title: s.set_name, meta: s.set_code, text: s.set_rarity, find: `Pack: ${s.set_name}`, shine: shine(s.set_rarity) }))
    }],
    gallery: c.card_images.length > 1 ? c.card_images.map((i, n) => ({ picture: i.image_url, caption: n ? `Alternative art ${n}` : 'Original art' })) : [],
    credit: 'From YGOPRODeck. Card pictures and text © Konami.'
  };
}

rateAnything({ search, open });
