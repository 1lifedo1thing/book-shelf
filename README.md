# Book Shelf

A shelf you browse, not a grid you scan — packaged as a single Web Component.

Three.js renders a bookcase of hardbacks. **Every binding is generated**: cloth
weave, dust jackets, foil stamping, hinge shadow, head and tail bands, board wear,
page block and spine typography are all drawn to canvas at runtime from the title
and author alone. There is no cover art, no image pipeline, and nothing to license
— point it at a list of titles and you get a real shelf.

```html
<book-shelf label="My shelf"></book-shelf>
```

![Book Shelf — browsing the shelf, pulling a book out, and opening it to a spread](docs/demo.gif)

**[Try it live → book-shelf-mu-bice.vercel.app](https://book-shelf-mu-bice.vercel.app)**

Click a book to take it off the shelf; move the pointer to turn it over; click
again to open it.

Two shelves ship in the demo: the books I've actually read, and my own work bound
as books. Same component, different list.

## What it does

- **Procedural bindings.** ~68% of books wear a bright printed dust jacket; the
  rest are bare cloth. Genre seeds the palette.
- **Series share a binding.** A run of Wheel of Time matches, the way a real run
  does. This is most of what makes a shelf look owned rather than assembled.
- **Shelf character.** Heights jump, the last book of a run leans into the gap
  after it, and a part-empty shelf gets a steel bookend. Everything stands
  upright — no books stacked flat across the tops of rows.
- **Even shelves.** The run is measured, divided, and broken on a series boundary
  — never wrapped greedily.
- **Keyboard and screen reader.** Arrow keys browse, Enter pulls a book, Escape
  shelves it; changes are announced in a live region. `prefers-reduced-motion`
  drops the browse animation and keeps the pull.
- **Deterministic.** All variation is seeded from the title, never `Math.random()`
  — your shelf looks the same on every load, so a link shows what you saw.

## Using it

```js
const shelf = document.querySelector('book-shelf')

shelf.books = [
  { title: 'Babel', author: 'R.F. Kuang', genre: 'fantasy' },
  { title: 'Ancillary Justice', author: 'Ann Leckie', genre: 'scifi', series: 'Imperial Radch' },
]

shelf.addEventListener('book-open', (e) => {
  console.log(e.detail.book)   // { title, author, genre, series?, link?, note? }
})
```

`title` and `author` are the only required fields. `genre` picks a palette
(`fantasy` `scifi` `horror` `comics` `craft` `mind` `money` `history` `work`) and
defaults to `mind`. `series` makes a run match.

### Book fields

| field | required | what it does |
| --- | --- | --- |
| `title` | yes | spine, cover, title page |
| `author` | yes | spine foot and title page. On work, put the **stack** here |
| `genre` | no | palette; defaults to `mind`. `work` is bound, never jacketed |
| `series` | no | books sharing one are bound alike and kept on the same shelf |
| `coverId` | no | Open Library cover id, written by `scripts/bake-covers.mjs` |
| `note` | no | prose on the right-hand page of the spread |
| `link` | no | shown on the spread and carried on the `book-open` event |

### Attributes

| attribute | default | what it does |
| --- | --- | --- |
| `label` | `Bookshelf` | accessible name for the shelf region |
| `covers` | *(off)* | `openlibrary` enables jacket lookup for books with no `coverId` |
| `max-vh` | `0.74` | tallest the component may grow, as a share of the window |

### Events

`book-open` fires on every state change, with
`{ book, index, state }` where `state` is `pulled`, `opened` or `shelved`.

## What was learned building it

The shelf was built from **photographs of a real one**, and almost every
correction came from the photo disagreeing with what seemed reasonable:

- **A real shelf is not tidy.** Even spacing and uniform heights read as a stock
  illustration on sight. Lean and height variance did more for believability than
  any amount of shading. (Books stacked flat on top of a row were tried and cut —
  they read as clutter at component scale rather than as character.)
- **The muted-cloth look is a book with its jacket removed** — and nobody removes
  them. Rendering everything as cloth produced a handsomer shelf than the
  photograph and a less truthful one, which is the wrong trade for something
  presented as *your* shelf.
- **A book leans into the gap after it**, so it is the last book of a run that
  tips, not the first. Getting this backwards stood the book beside the gap up
  straight and tilted the one with a whole run to lean against.
- **A tilted book occupies more shelf than its thickness.** Without accounting for
  `lean × height`, the leaner drives its head through its neighbour.
- **Title and author need separate bands on the spine.** Centring both on one axis
  runs a long title straight through the author's name — invisible until you hit
  *The Long Way to a Small, Angry Planet*.
- **A short collection needs normal furniture**, not a miniature case scaled up to
  fill the frame. The carcass is sized to the row's allotted width; the books take
  what they need and the rest is honest empty shelf.
- **A part-empty shelf stacks left against the upright.** Centred, it looks staged.
- **Centre the SPREAD, not the book.** A book's origin is its centre, but an open
  spread straddles the SPINE — half a depth off that origin. Centring the mesh ran
  the left page off the component and left dead space on the right. Measured in
  NDC: `-1.301 → 0.451` before, `-0.876 → 0.876` after.

## Cover loading

Covers are **baked, not resolved at runtime**. `scripts/bake-covers.mjs` writes a
`coverId` into the catalog once; the page then makes a single CDN image request
and nothing else.

```sh
node scripts/bake-covers.mjs src/catalog.js READING
```

Measured, on this shelf:

| path | time to jacket |
|---|---|
| warmed (first 10, fetched on idle) | **7 ms** |
| hovered 300 ms, then clicked | **31 ms** |
| hovered 700 ms, then clicked | **61 ms** |
| clicked instantly, never hovered, not warmed | falls back to the generated binding |

Three things make that work, and the first is by far the biggest:

- **Baked ids remove two sequential JSON round-trips.** The image request was
  never the slow part — a work search followed by an editions lookup, in series,
  in front of it, was.
- **Prefetch on focus.** A book starts loading its jacket the moment it is hovered
  or arrowed to, so the pointer's travel time is the download.
- **Warm the first ten on idle**, so the very first pull is instant too.
  Deliberately not all 75 — that is several megabytes nobody asked to download.

### Two traps this hit

**Open Library's "English edition" is often an audiobook.** Several of these
resolved to 500×500 square art, which is not a jacket. Metadata alone cannot tell
you — `physical_format` is frequently absent. The bake now reads the JPEG header
and takes the first candidate that is actually book-shaped (aspect 0.5–0.82).
Doing this at bake time costs nothing at runtime.

**`language=eng` on the search does nothing.** It filters *works*, and the work is
already multilingual; `cover_i` remains whatever edition happens to be first,
regularly Portuguese or Polish. The English jacket only exists at edition level.

**Work is never jacketed.** "Monodoro" and "Swatch Rack" are not published books,
so any match Open Library returns would print a stranger's cover onto your own
project. Guarded in both the bake script and the runtime.

## Development

```sh
npm install
npm run dev        # NOTE: check the port it prints — 5173 is often already taken
npm run build      # dist/book-shelf.js (ES module, Three.js bundled)
npm run build:site # site-dist/ for deployment
```

## Known rough edges

- The link on the spread is painted into the page texture, so it is readable and
  announced to screen readers but not clickable. A real anchor needs a small HTML
  layer positioned over the canvas.
- The reading shelf's spread is thin: those books carry title and author only, so
  it opens onto a title page and a sparse facing page. The work shelf, which has
  notes and links, earns its spread.
- Seven books have no usable cover and use their generated binding — mostly manga,
  comics anthologies and small-press non-fiction.
- Two work-shelf books still visually intersect at a run boundary.
- Touch scrubbing along the shelf is not implemented; pointer and keyboard only.

## Credits

Built by [Justin Finkelman](https://finktheartist.tech). MIT.
Sibling component: [Swatch Rack](https://swatch-rack.vercel.app/).
