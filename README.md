# RateAnything add-ons

An add-on gives [RateAnything](https://github.com/BojanKozina/rate-anything) one more kind of thing to rate: cars, monsters, whatever you like. It only sends data. The app draws every page, adds the stars, statuses and notes, and keeps the ratings.

This repo holds the list the app reads (`registry.json`) and four add-ons of our own.

## Make one

You need two files in a folder. Look at [`addons/bestiary`](addons/bestiary) for a short example with a search, and [`addons/board-games`](addons/board-games) for one without any code.

### `addon.json`

| Key | | What goes in |
|---|---|---|
| `id` | needed | Small letters, numbers and dashes, 2 to 30 long. |
| `name` | needed | Up to 24 characters. |
| `about` | needed | One sentence, up to 120 characters. |
| `icon` | needed | `puzzle` `car` `cards` `dice` `sword` `podcast` `music` `tv` `coffee` `food` `drink` `ticket` `building` `mountain` |
| `shape` | | Of your pictures: `square` (default), `portrait` or `wide`. |
| `color` | | Tints the page background, like `"#4f7fa8"`. |
| `statuses` | | Up to 5, up to 20 characters each. Once people use it, only add new ones at the end: they are saved by position. |
| `hosts` | | The websites it uses, up to 8, like `"api.example.com"`. **The app blocks every other one**, for pictures too. Leave it out for an add-on without a script. |
| `manual` | | `true` lets people type titles in by hand. |
| `fields` | | Up to 6 details they can fill in for those. |
| `credits` | | Where your data comes from. Most APIs require this. |
| `privacy` | | What the websites you use, and you, get to see. |
| `contact` | | An `https` link where people can reach you. |

### `addon.js`

```js
async function search(text) {
  const found = await getJson('https://api.example.com/search?q=' + encodeURIComponent(text));
  return found.map(x => ({ id: x.id, title: x.name, subtitle: x.year, picture: x.image }));
}

async function open(id) {
  const x = await getJson('https://api.example.com/things/' + encodeURIComponent(id));
  return {
    title: x.name,
    subtitle: 'One line under the title',
    picture: x.image,
    url: x.website,
    tags: ['Red', 'Fast'],
    facts: [{ label: 'Weight', value: '900 kg' }],
    sections: [{ title: 'About', text: x.description }],
    lists: [{ title: 'Versions', rows: [{ title: 'GT', meta: '1998', text: 'The loud one.' }] }],
    gallery: [{ picture: x.photo, caption: 'Photo: someone' }],
    credit: 'From Example.com'
  };
}

rateAnything({ search, open });
```

- Only `title` is needed in `open`, and only `id` and `title` in `search`. Leave out what you don't have.
- An `id` has to stay the same forever, and uses letters, numbers and `. _ : ~ -`, up to 100 of them.
- Everything is plain text. HTML shows up as HTML.
- `getJson(address)` is `fetch` that gives back the JSON. When a website says no, the error has its `status`.
- `fetch` works too. The website has to allow calls from other pages (CORS), or it needs a small server of yours in between.
- The script runs alone in a locked worker: no page, no storage, no `import`, 20 seconds per answer. It never sees who the person is or what they rated.

### An API that needs a secret key

Everything in an add-on can be read by anyone, so a key can't go in it. Put a small server of your own in between (a free Cloudflare Worker will do), keep the key there, and list that server in `hosts`. To the app it is a website like any other. The same goes for a database of your own.

## Try it

1. `node serve.mjs` in this folder, or any server that allows CORS.
2. In the app: Settings, Add-ons, turn on "I make add-ons".
3. Load `http://localhost:4173/addons/your-addon`. After a change, press Reload on its page.

## Share it

**With a link:** put the two files in a GitHub repo. Anyone can paste its address under Add-ons, "Install another one", or choose the two files there. They get the version that is there at that moment, and a warning that nobody checked it.

**On the list:** open a pull request that adds one line to `registry.json`:

```json
{ "id": "your-id", "repo": "you/your-repo", "path": "", "ref": "the full 40-character commit", "hosts": ["api.example.com"] }
```

`path` is the folder inside your repo, or empty. A person reads that exact version before it is accepted. For an update, open another pull request with the new commit.

Authors we know well get `"verified": true` and a branch name in `ref`, and their updates go out on their own. A new website in `hosts` still needs a pull request.

What we don't accept: adult or hateful content, tracking, data taken against a website's rules, code we can't read.

An add-on that turns bad goes into `blocked` as `{ "id": "its-id", "why": "One sentence people will see." }`. It stops working for everyone, and they keep their ratings. One installed from a link is blocked as `"owner.id"`.
