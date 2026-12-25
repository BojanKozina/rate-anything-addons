// A whole add-on, made to be copied. The app calls search() and open(); you send back plain data.
const API = 'https://api.tvmaze.com';

// Descriptions on TVmaze are HTML, and the app shows text exactly as it gets it.
const plain = html => (html ?? '').replace(/<\/p>\s*<p>/g, '\n\n').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');

// What someone typed goes in, a list of results comes out.
async function search(text) {
  const found = await getJson(`${API}/search/shows?q=${encodeURIComponent(text)}`);
  return found.map(({ show }) => ({
    id: show.id, // has to stay the same forever: ratings are saved under it
    title: show.name,
    subtitle: show.premiered?.slice(0, 4),
    picture: show.image?.medium
  }));
}

// The id of one result goes in, everything about it comes out. Leave out what you don't have.
async function open(id) {
  const show = await getJson(`${API}/shows/${encodeURIComponent(id)}?embed=cast`);
  return {
    title: show.name,
    subtitle: show.genres.join(', '),
    picture: show.image?.original,
    url: show.url,
    sections: [{ title: 'About', text: plain(show.summary) }],
    facts: [
      { label: 'Network', value: (show.network ?? show.webChannel)?.name },
      { label: 'Language', value: show.language },
      { label: 'Status', value: show.status },
      // short numbers like these are shown big; it takes at least three of them
      { label: 'First shown', value: show.premiered?.slice(0, 4) },
      { label: 'Minutes', value: show.averageRuntime },
      { label: 'TVmaze rating', value: show.rating?.average }
    ],
    lists: [{
      title: 'Cast',
      rows: (show._embedded?.cast ?? []).map(c => ({ title: c.person.name, meta: c.character.name }))
    }],
    credit: 'From TVmaze, CC BY-SA 4.0.'
  };
}

rateAnything({ search, open });
