#!/usr/bin/env node
/* Resolve Open Library cover IDs once and write them into the catalog.
 *
 * Resolving at runtime costs TWO API calls per book — a work search, then an
 * editions lookup to find an English printing — before the image request can even
 * start. For a static catalog that work is identical on every page load for every
 * visitor, so it belongs in the data, not the render path. With `coverId` baked in
 * the runtime does one CDN image request and nothing else.
 *
 *   node scripts/bake-covers.mjs src/catalog.js READING
 *
 * Re-run it when the catalog changes. Books that do not resolve are left without a
 * coverId and fall back to their generated binding, which is the desired outcome —
 * a shelf must never have a hole in it.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const [file, exportName] = process.argv.slice(2)
if (!file || !exportName) {
  console.error('usage: node scripts/bake-covers.mjs <catalog.js> <EXPORT_NAME>')
  process.exit(1)
}

const CONCURRENCY = 4
const PAUSE_MS = 120          // be a good citizen; this is a free public API

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

/* Read JPEG dimensions from the first few KB, without decoding the image.
   Needed because Open Library happily returns 500×500 AUDIOBOOK art as an
   "English edition cover" — square, obviously not a jacket, and impossible to
   detect from the metadata alone. Checking the actual pixels at bake time is the
   only way to be sure, and bake time is exactly where that cost belongs. */
function jpegSize(buf) {
  if (buf[0] !== 0xFF || buf[1] !== 0xD8) return null
  let i = 2
  while (i < buf.length - 9) {
    if (buf[i] !== 0xFF) { i++; continue }
    const marker = buf[i + 1]
    // SOF0..SOF15, skipping the non-frame markers in that range
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
    }
    i += 2 + buf.readUInt16BE(i + 2)
  }
  return null
}

const BOOKISH = (w, h) => { const ar = w / h; return ar >= 0.5 && ar <= 0.82 && h >= 220 }

async function coverIsBookish(id) {
  try {
    const res = await fetch(`https://covers.openlibrary.org/b/id/${id}-L.jpg`)
    if (!res.ok) return false
    const buf = Buffer.from(await res.arrayBuffer())
    const size = jpegSize(buf)
    return size ? BOOKISH(size.w, size.h) : false
  } catch { return false }
}

async function resolveCover(book) {
  // Never look up work. "Monodoro" and "Swatch Rack" are not published books, so
  // any match Open Library returns is a stranger's cover printed onto your own
  // project. Work is bound, not jacketed — that is a rule, not a default.
  if (book.genre === 'work') return null
  try {
    const q = new URLSearchParams({ title: book.title, author: book.author, limit: '1', fields: 'key,cover_i' })
    const res = await fetch(`https://openlibrary.org/search.json?${q}`)
    if (!res.ok) return null
    const doc = (await res.json())?.docs?.[0]
    if (!doc) return null

    const candidates = []
    try {
      const eds = await fetch(`https://openlibrary.org${doc.key}/editions.json?limit=80`)
      if (eds.ok) {
        const entries = (await eds.json())?.entries || []
        const english = entries.filter(e => e.covers?.length
          && (e.languages || []).some(l => l.key === '/languages/eng'))
        // Print editions first: an audiobook's square art is never the jacket.
        const isPrint = e => /hardcover|paperback|mass market|print|book/i.test(e.physical_format || '')
        const isAudio = e => /audio|cd|cassette|mp3/i.test(e.physical_format || '')
        for (const e of [...english.filter(isPrint), ...english.filter(x => !isPrint(x) && !isAudio(x))]) {
          candidates.push({ id: e.covers[0], src: 'english-edition' })
        }
      }
    } catch { /* fall through */ }
    if (doc.cover_i) candidates.push({ id: doc.cover_i, src: 'work-default' })

    // Take the first candidate whose cover is actually shaped like a book.
    for (const c of candidates.slice(0, 6)) {
      if (await coverIsBookish(c.id)) return c
      await sleep(60)
    }
    return null
  } catch { return null }
}

const path = resolve(file)
const mod = await import(`file://${path}`)
const books = mod[exportName]
if (!Array.isArray(books)) { console.error(`no array export "${exportName}" in ${file}`); process.exit(1) }

const results = new Array(books.length).fill(null)
let cursor = 0
async function worker() {
  while (cursor < books.length) {
    const i = cursor++
    results[i] = await resolveCover(books[i])
    process.stdout.write(results[i] ? '.' : 'x')
    await sleep(PAUSE_MS)
  }
}
console.log(`resolving ${books.length} covers (. = hit, x = miss)`)
await Promise.all(Array.from({ length: CONCURRENCY }, worker))
console.log('')

// Rewrite the catalog with coverId added, preserving field order and formatting.
let src = await readFile(path, 'utf8')
let added = 0, english = 0
books.forEach((book, i) => {
  const r = results[i]
  if (!r) return
  added++
  if (r.src === 'english-edition') english++
  const needle = JSON.stringify(book.title)
  const line = src.split('\n').find(l => l.includes(`"title": ${needle}`) || l.includes(`"t": ${needle}`))
  if (!line || line.includes('"coverId"')) return
  src = src.replace(line, line.replace(/\}\s*,?\s*$/, (m) => `, "coverId": ${r.id}${m}`))
})
await writeFile(path, src)

const missed = books.filter((_, i) => !results[i]).map(b => b.title)
console.log(`baked ${added}/${books.length}  (english editions: ${english}, work default: ${added - english})`)
if (missed.length) console.log(`no cover — will use the generated binding:\n  ${missed.join('\n  ')}`)
