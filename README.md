# RateAnything add-ons

An add-on gives [RateAnything](https://github.com/BojanKozina/rate-anything) one more kind of thing to rate: cars, monsters, whatever you like. It only sends data. The app draws every page, adds the stars, statuses and notes, and keeps the ratings.

This repo holds the list the app reads (`registry.json`) and four add-ons of our own.

## Make one

Copy the [`starter`](starter) folder, get it running in the app ([Try it](#try-it)), and change it bit by bit until it is yours. It is two small files that search TV shows.

- **Never programmed?** Copy [`addons/board-games`](addons/board-games) instead. It is one file of settings, and people type their titles in. It can't have a search.
- **With a search** you need a little JavaScript and a website that gives out its data (an API). Search for "free API" and your subject.

The app does the rest: the pages, stars, statuses, notes, favourites, backup, and the big numbers on a title's page.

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
| `word` | | What one title is called and what several are: `["car", "cars"]`. Without it the page says "title" and "titles". |
| `starters` | | Up to 5 titles to begin with, offered on an empty shelf. A click searches for it, or opens the form when there is no search. |
| `countBy` | | The label of one detail, such as `"Type"`. Its 3 most common values on the shelf are counted above it. |
| `groups` | | Up to 60 pictures to browse by: `{ "name": "Ferrari", "picture": "https://…" }`. A click searches for the name, or for `find` when you add one. The picture has to come from your `hosts`. |
| `backdrop` | | What moves behind the page, in your colour: `silk` (default), `waves`, `lines` or `rings`. |
| `total` | | Adds up one detail over everything with one status: `{ "word": "Worth", "fact": "Price", "status": "Own it" }`. The detail has to start with a number, like `€1.50`. |
| `showcase` | | Up to 8 pictures beside its name on the Add-ons page. See [the showcase](#the-showcase). |
| `art` | | For cards: where the art sits inside the picture, in percent, as `[left, top, width, height]`. Some shines keep to it, and with it every card turns towards the mouse, shiny or not. |
| `credits` | | Where your data comes from. Most APIs require this. |
| `privacy` | | What the websites you use, and you, get to see. |
| `contact` | | An email address or an `https` link where people can reach you. Everyone can see it, so don't use a private address. |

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
- A row of a list can have a `find`. Clicking it searches for that, so a card's pack can lead to every card in the pack. Only give one that your `search` really finds: when it only looks at names, a cocktail's "Lime juice" leads nowhere.
- A row of a list can open another title of your add-on: give it that title's `id`. When every row has one and there are `picture`s, the list becomes a row of pictures, such as the generations of a car.
- A list whose rows are versions of the title, such as printings of a card, can say `versions: 'Own it'`, naming one of your statuses. Each row gets a "This is mine" button that sets it. A row can also have a `shine`: `shimmer`, `gilded`, `prism`, `rainbow`, `ghost` or `gold`, and the app puts that foil over the picture.
- `search` can give back up to 500 results.
- An `id` has to stay the same forever, and uses letters, numbers and `. _ : ~ -`, up to 100 of them.
- Everything is plain text. HTML shows up as HTML.
- `getJson(address)` is `fetch` that gives back the JSON. When a website says no, the error has its `status`.
- `fetch` works too. The website has to allow calls from other pages (CORS), or it needs a small server of yours in between.
- The script runs alone in a locked worker: no page, no storage, no `import`, 20 seconds per answer. It never sees who the person is or what they rated.

### Pictures

- Except in [the showcase](#the-showcase), a picture is always a link, and its website has to be in `hosts`.
- Most APIs give you picture links. For pictures of your own, such as the ones for `groups`, put them in your GitHub repo and add `raw.githubusercontent.com` to `hosts`. The link is `https://raw.githubusercontent.com/you/your-repo/main/pictures/fiat.jpg`.
- The link has to lead straight to the picture: one that sends the app on to another address is refused.
- About 600 pixels wide is plenty. Use only pictures you are allowed to use, and say whose they are in `credits`.

### The showcase

The slanted pictures beside your add-on on the Add-ons page. Name up to 8 of them in `addon.json`, best first:

```json
"showcase": ["pictures/martini.webp", "pictures/mojito.webp", "https://www.thecocktaildb.com/images/media/drink/5noda61589575158.jpg"]
```

- A name such as `pictures/martini.webp` is a file next to your `addon.json`, or in one folder beside it. It needs no `hosts`, so an add-on without a script can have a showcase too. [Board games](addons/board-games/addon.json) does it this way.
- A link works as well, when its website is in `hosts` and it leads straight to the picture.
- png, jpg or webp, up to 300 KB each. About 480 pixels wide is plenty. No svg: those can carry scripts.
- It takes at least 3. Next to each other fit 5 for `portrait`, 4 for `square` and 3 for `wide`, in two lines. With twice that many every picture shows once; with fewer the second line repeats the first.
- Without a `showcase` the app uses the titles someone saved, then the pictures of your `groups`. With fewer than 3 people see your icon.

### An API that needs a secret key

Everything in an add-on can be read by anyone, so a key can't go in it. Put a small server of your own in between that keeps the key. [`worker/worker.js`](worker/worker.js) is one, ready to fill in, and a free [Cloudflare](https://dash.cloudflare.com) account can run it:

1. At the top of `worker.js`, set `API`, the `PATHS` your add-on needs, and how your API wants its key.
2. On Cloudflare, create a Worker, open its code editor, replace everything there with your `worker.js`, and deploy it.
3. In the Worker's settings, under variables and secrets, add a **secret** called `API_KEY` with your key in it. Never write the key in the file.
4. Open `https://your-worker.your-name.workers.dev/search?q=test` in a browser. You should see the API's answer.
5. In your add-on, put `your-worker.your-name.workers.dev` in `hosts` and ask that address instead of the API.

- **Anyone who finds the address can use it**, so list only the paths you need. It keeps each answer for an hour, which spares your API's limit.
- **Check that your API allows this.** Some forbid passing their data on, or keeping it.
- Pictures don't go through it: their own website still has to be in `hosts`.
- `node worker/test.mjs` tries it on your computer. It expects the example settings, so change it along with yours.

To the app it is a website like any other. The same goes for a database of your own.

## Try it

1. Install [Node.js](https://nodejs.org), download this repo (Code, Download ZIP), and run `node serve.mjs` in its folder. Any other server that allows CORS works too.
2. In the app: Settings, Add-ons, turn on "I make add-ons".
3. Load `http://localhost:4173/starter`, or the folder yours is in. After a change, press Reload on its page.

No Node.js? Open Add-ons in the app and drag your folder onto the page. After a change, drag it there again; your ratings stay.

When something doesn't work:

- **The app names a line:** that is the line in your own file.
- **It can't reach its website:** open the address in a browser. If it works there, the website probably doesn't allow calls from other pages (CORS).
- **Something is missing from the page:** it had the wrong shape, or a picture's website isn't in `hosts`. The app leaves out what it can't read. Lists are the usual one: `lists` is a list of `{ title, rows }`, and `rows` is a list too.
- **You need to look inside:** `return { title: JSON.stringify(x).slice(0, 200) }` in `open` shows you what the website sent.

When a setting is wrong or misspelled, the app says which one as you load it. For everyone else it skips settings it doesn't know, so an older app still opens an add-on that uses newer ones.

## Share it

**With a link:** put the two files in a GitHub repo. Anyone can paste its address under Add-ons, "Install another one", or drag its folder onto that page. They get the version that is there at that moment, and a warning that nobody checked it.

**On the list:** open a pull request that adds one line to `registry.json`:

```json
{ "id": "your-id", "repo": "you/your-repo", "path": "", "ref": "the full 40-character commit", "hosts": ["api.example.com"] }
```

`path` is the folder inside your repo, or empty. A person reads that exact version before it is accepted. For an update, open another pull request with the new commit.

Every add-on in the app has a mark:

| Mark | Who made it | Updates |
|---|---|---|
| **Official** | Us. It lives in this repo. | On their own |
| **Trusted** | An author we know well. We decide who, and add `"trusted": true` and a branch name in `ref` to their line. | On their own; a new website in `hosts` still needs a pull request |
| **Verified** | Anyone else whose pull request was accepted. | Another pull request with the new commit |
| **Not checked** | Anyone. It was installed from a link or a folder and isn't on the list. | Paste the link or drag the folder again |

What we don't accept: adult or hateful content, tracking, data taken against a website's rules, code we can't read.

An add-on that turns bad goes into `blocked` as `{ "id": "its-id", "why": "One sentence people will see." }`. It stops working for everyone, and they keep their ratings. One installed from a link is blocked as `"owner.id"`.

## Licence

This repo is under the [GNU General Public License v3.0](LICENSE).

The [RateAnything app](https://github.com/BojanKozina/rate-anything) that draws the pages also uses a few animated components from [React Bits](https://reactbits.dev) by David Haz. They keep their own licence (MIT + Commons Clause), which doesn't allow selling them on their own. None of them are in this repo.
