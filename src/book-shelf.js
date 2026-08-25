import * as THREE from 'three'
import { READING } from './catalog.js'

/* ═══════════════════════════════════════════════════════════════════════════
   BOOK SHELF — a shelf you browse, not a grid you scan.

   Every book is generated: cloth, foil, board wear, page block and spine
   typography are drawn to canvas at runtime from the title and author alone.
   There are no cover images, so pointing this at any list of titles produces a
   real shelf with nothing to upload and nothing to license.

   Two rules carry the whole illusion, and both came from photographing a real
   shelf rather than imagining one:

   1. A REAL SHELF IS NOT TIDY. Heights jump, books lean into their neighbours,
      and something is always lying flat across the top of a run. An evenly
      spaced row of upright spines reads as a stock illustration instantly.
   2. A REAL SHELF HAS RUNS. Series cluster, and their spines match. That
      repetition is most of what makes a shelf look owned instead of assembled.

   Variation is seeded from the title, never Math.random(), so a given book looks
   the same on every load — you can point someone at your shelf and they see what
   you saw.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── deterministic per-title variation ─────────────────────────────────────── */
function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

/* ── cloth palettes ────────────────────────────────────────────────────────
   Bookbinding colours, not UI colours: muted, slightly dirty, low chroma. The
   saturated end of a screen palette reads as plastic the moment it is cloth. */
const PALETTES = {
  fantasy: [['#2c3f5a', '#c9a227'], ['#3d2b4f', '#b98a3c'], ['#1f3b34', '#c2a15a'], ['#42302a', '#caa96b']],
  scifi:   [['#16303a', '#7fb4c4'], ['#232a3d', '#9aa7d4'], ['#0f2b2b', '#84c1b0'], ['#2a2140', '#b0a0d8']],
  horror:  [['#1c1b1e', '#8f2f2a'], ['#241f22', '#6f5a4a'], ['#141518', '#9a8b6c']],
  comics:  [['#8f2f2a', '#f0e3c8'], ['#1a1a1c', '#d94f36'], ['#123a54', '#e8b23a']],
  craft:   [['#e6dfd0', '#2b2a27'], ['#d8cdb8', '#3a352c'], ['#cfd6cf', '#2e3630']],
  mind:    [['#4a4034', '#d8c7a4'], ['#3a4740', '#cbbf9c'], ['#54463c', '#e0d2b4']],
  money:   [['#1f4038', '#d9c06a'], ['#2b3a4a', '#cfa94e'], ['#3f3326', '#d6b76a']],
  history: [['#5a3a2e', '#e2d3ae'], ['#2f3a44', '#cbb894'], ['#463a2c', '#d9c9a6']],
  work:    [['#101418', '#e8a33d'], ['#141a1f', '#d9d2c4']],
}

/* Dust jackets.
   The muted-cloth look is what a hardback looks like with its jacket REMOVED —
   and almost nobody removes them. A real shelf is mostly bright printed paper
   punching through a few bare bindings. Rendering everything as cloth produced a
   handsomer shelf than the photograph and a less truthful one, which is the wrong
   trade for something presented as *your* shelf. */
const JACKETS = {
  fantasy: [['#f2e3c0', '#3a2a18'], ['#e8b23a', '#231a10'], ['#b3452f', '#f6ece0'], ['#1d5f6e', '#f0e2c4']],
  scifi:   [['#f4f1ea', '#16303a'], ['#ef7130', '#20140c'], ['#2b5fa8', '#f2f4f8'], ['#d9e24a', '#1a1c10']],
  horror:  [['#c8342a', '#f4ece0'], ['#f0ece2', '#1a1418'], ['#e8a020', '#1c1410']],
  comics:  [['#e33b2c', '#fdf3df'], ['#f4c518', '#17171a'], ['#1f6fb2', '#fdf6e6']],
  craft:   [['#fbf7ee', '#1e1d1b'], ['#f0e64a', '#1a1a16'], ['#e2ded4', '#2a2824']],
  mind:    [['#f5efdf', '#3a2f22'], ['#e9d9a8', '#2c2418'], ['#cfe0d8', '#233029']],
  money:   [['#f6f2e6', '#1f4038'], ['#e9c341', '#241d10'], ['#2f6d59', '#f6f2e4']],
  history: [['#f3ead6', '#4a2e1e'], ['#c5442e', '#f7f0e2'], ['#22405c', '#f2ead6']],
  work:    [['#101418', '#e8a33d'], ['#e8a33d', '#101418']],
}

/* A series shares a binding — cloth or jacket, the whole run matches. Keyed off
   the series name so every volume lands the same regardless of its own hash. */
function bindingFor(book) {
  const key = book.series || book.title
  const h = hash(key)
  // Work is bound, not jacketed: a portfolio case should not cosplay as a novel.
  const jacketed = book.genre !== 'work' && (h % 100) < 68
  const set = (jacketed ? JACKETS : PALETTES)[book.genre] || PALETTES.mind
  const pair = set[h % set.length]
  return { base: pair[0], ink: pair[1], jacketed }
}

/* ── spine typography ──────────────────────────────────────────────────────
   The part that decides whether this reads as a book or as a coloured box.
   Titles run top-to-bottom on the spine (US/UK binding convention), the author
   sits at the foot, and long titles are condensed rather than truncated —
   a real binder squeezes the type, they do not cut the title in half. */
function fitText(ctx, text, maxWidth, weight, family, startSize, minSize) {
  let size = startSize
  ctx.font = `${weight} ${size}px ${family}`
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 1
    ctx.font = `${weight} ${size}px ${family}`
  }
  return size
}

const SERIF = 'Georgia, "Iowan Old Style", "Times New Roman", serif'
const SANS = '"Helvetica Neue", Arial, sans-serif'

function spineTexture(book, px, renderer) {
  const { base: cloth, ink: foil, jacketed } = bindingFor(book)
  const r = rng(hash(book.title))
  const W = 150, H = 1024
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')

  x.fillStyle = cloth
  x.fillRect(0, 0, W, H)

  if (jacketed) {
    // Printed paper: flat tooth, plus the colour-block band a designed jacket
    // usually carries across the spine.
    x.globalAlpha = 0.045
    for (let i = 0; i < H; i += 3) { x.fillStyle = i % 6 ? '#fff' : '#000'; x.fillRect(0, i, W, 1) }
    x.globalAlpha = 1
    if (r() > 0.45) {
      x.fillStyle = foil
      x.globalAlpha = 0.16
      const bandY = r() > 0.5 ? 150 : H - 330
      x.fillRect(0, bandY, W, 120 + r() * 90)
      x.globalAlpha = 1
    }
  } else {
    // Cloth weave — a fine cross-hatch, low contrast. Without it the spine reads
    // as flat vector fill; with it the eye accepts it as a material.
    x.globalAlpha = 0.05
    for (let i = 0; i < H; i += 2) { x.fillStyle = i % 4 ? '#ffffff' : '#000000'; x.fillRect(0, i, W, 1) }
    for (let i = 0; i < W; i += 3) { x.fillStyle = i % 6 ? '#ffffff' : '#000000'; x.fillRect(i, 0, 1, H) }
    x.globalAlpha = 1
  }

  // Hinge shadows: a bound spine is rounded, so its edges fall away.
  const hinge = x.createLinearGradient(0, 0, W, 0)
  hinge.addColorStop(0, 'rgba(0,0,0,0.42)')
  hinge.addColorStop(0.12, 'rgba(0,0,0,0.06)')
  hinge.addColorStop(0.5, 'rgba(255,255,255,0.07)')
  hinge.addColorStop(0.88, 'rgba(0,0,0,0.06)')
  hinge.addColorStop(1, 'rgba(0,0,0,0.42)')
  x.fillStyle = hinge
  x.fillRect(0, 0, W, H)

  // Head and tail bands.
  x.fillStyle = foil
  x.globalAlpha = 0.9
  x.fillRect(16, 92, W - 32, 3)
  x.fillRect(16, 116, W - 32, 1.5)
  x.fillRect(16, H - 150, W - 32, 1.5)
  x.fillRect(16, H - 130, W - 32, 3)
  x.globalAlpha = 1

  // Type runs down the spine.
  x.save()
  x.translate(W / 2, H / 2)
  x.rotate(Math.PI / 2)
  x.textAlign = 'center'
  x.textBaseline = 'middle'

  // Title and author each get their OWN band along the spine. Centring both on
  // the same axis meant a long title ran straight through the author's name —
  // the collision is invisible until you hit a title like "The Long Way to a
  // Small, Angry Planet", and then it is the only thing you can see.
  const AUTHOR_BAND = 210
  const runway = H - 320 - AUTHOR_BAND
  const titleMid = -(AUTHOR_BAND / 2)

  const title = book.title.toUpperCase()
  const size = fitText(x, title, runway, '600', SERIF, 74, 17)
  x.font = `600 ${size}px ${SERIF}`
  // Foil sits proud of the cloth: a dark offset under a bright face.
  x.fillStyle = 'rgba(0,0,0,0.45)'
  x.fillText(title, titleMid + 1.5, 2.5 - 6)
  x.fillStyle = foil
  x.fillText(title, titleMid, -6)

  const author = book.author.toUpperCase()
  const aSize = fitText(x, author, AUTHOR_BAND - 30, '500', SANS, 30, 11)
  x.font = `500 ${aSize}px ${SANS}`
  const authorMid = H / 2 - 160 - AUTHOR_BAND / 2 + AUTHOR_BAND / 2
  x.fillStyle = 'rgba(0,0,0,0.35)'
  x.fillText(author, authorMid + 1, 2 - 6)
  x.fillStyle = foil
  x.fillText(author, authorMid, -6)
  x.restore()

  // Publisher colophon at the foot — a small mark, never legible, always there.
  x.strokeStyle = foil
  x.globalAlpha = 0.75
  x.lineWidth = 2
  x.beginPath()
  x.arc(W / 2, H - 74, 13, 0, Math.PI * 2)
  x.moveTo(W / 2 - 6, H - 74); x.lineTo(W / 2 + 6, H - 74)
  x.stroke()
  x.globalAlpha = 1

  // Wear: rubbed head and tail, a few shelf scuffs. Seeded, so a book wears the
  // same way every time you load it.
  const wear = x.createLinearGradient(0, 0, 0, H)
  wear.addColorStop(0, 'rgba(0,0,0,0.30)')
  wear.addColorStop(0.06, 'rgba(0,0,0,0)')
  wear.addColorStop(0.94, 'rgba(0,0,0,0)')
  wear.addColorStop(1, 'rgba(0,0,0,0.34)')
  x.fillStyle = wear
  x.fillRect(0, 0, W, H)
  if (jacketed) {
    // A jacket is loose paper: it nicks along the head and frays at the corners.
    x.globalAlpha = 0.5
    for (let i = 0; i < 7; i++) {
      x.fillStyle = 'rgba(0,0,0,0.25)'
      const yy = r() > 0.5 ? r() * 26 : H - r() * 26
      x.fillRect(r() * W, yy, r() * 7 + 2, 2)
    }
    x.globalAlpha = 1
  }
  x.globalAlpha = 0.10
  for (let i = 0; i < 26; i++) {
    x.fillStyle = r() > 0.5 ? '#ffffff' : '#000000'
    x.fillRect(r() * W, r() * H, r() * 5 + 1, r() * 1.6 + 0.4)
  }
  x.globalAlpha = 1

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return tex
}

function coverTexture(book, renderer, img) {
  if (img) return realCoverTexture(book, renderer, img)
  const { base: cloth, ink: foil, jacketed } = bindingFor(book)
  const r = rng(hash(book.title + 'cover'))
  const W = 620, H = 900
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')

  x.fillStyle = cloth
  x.fillRect(0, 0, W, H)
  x.globalAlpha = 0.05
  for (let i = 0; i < H; i += 2) { x.fillStyle = i % 4 ? '#fff' : '#000'; x.fillRect(0, i, W, 1) }
  for (let i = 0; i < W; i += 3) { x.fillStyle = i % 6 ? '#fff' : '#000'; x.fillRect(i, 0, 1, H) }
  x.globalAlpha = 1

  // Blind-stamped rule inset from the board edge.
  x.strokeStyle = 'rgba(0,0,0,0.28)'
  x.lineWidth = 2
  x.strokeRect(40, 40, W - 80, H - 80)
  x.strokeStyle = foil
  x.globalAlpha = 0.85
  x.lineWidth = 1.5
  x.strokeRect(48, 48, W - 96, H - 96)
  x.globalAlpha = 1

  x.textAlign = 'center'
  const words = book.title.toUpperCase().split(' ')
  const lines = []
  let line = ''
  x.font = `600 54px ${SERIF}`
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (x.measureText(test).width > W - 160 && line) { lines.push(line); line = w } else line = test
  }
  if (line) lines.push(line)
  const size = lines.length > 3 ? 40 : 54
  x.font = `600 ${size}px ${SERIF}`
  let y = H * 0.34 - (lines.length - 1) * size * 0.62
  for (const l of lines) {
    x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillText(l, W / 2 + 2, y + 3)
    x.fillStyle = foil; x.fillText(l, W / 2, y)
    y += size * 1.24
  }

  x.font = `500 26px ${SANS}`
  x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillText(book.author.toUpperCase(), W / 2 + 1, H * 0.72 + 1)
  x.fillStyle = foil; x.fillText(book.author.toUpperCase(), W / 2, H * 0.72)

  const vig = x.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.8)
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, 'rgba(0,0,0,0.28)')
  x.fillStyle = vig
  x.fillRect(0, 0, W, H)
  x.globalAlpha = 0.09
  for (let i = 0; i < 60; i++) {
    x.fillStyle = r() > 0.5 ? '#fff' : '#000'
    x.fillRect(r() * W, r() * H, r() * 6 + 1, r() * 2 + 0.4)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return tex
}

/* A fetched jacket, printed onto the board. The art is cover-fitted rather than
   stretched — a squashed cover is more obviously wrong than a letterboxed one —
   and the board colour behind it is drawn from the binding so the margins belong
   to the book instead of framing it in grey. */
function realCoverTexture(book, renderer, img) {
  const { base } = bindingFor(book)
  const W = 620, H = 900
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')
  x.fillStyle = base
  x.fillRect(0, 0, W, H)

  const ar = img.naturalWidth / img.naturalHeight
  let dw = W, dh = W / ar
  if (dh < H) { dh = H; dw = H * ar }          // cover-fit, crop the overflow
  x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)

  // Paper, not a screenshot: a little tooth, a slight sheen off the board, and
  // the darkening every jacket picks up along the hinge.
  const r = rng(hash(book.title + 'real'))
  x.globalAlpha = 0.05
  for (let i = 0; i < 420; i++) {
    x.fillStyle = r() > 0.5 ? '#fff' : '#000'
    x.fillRect(r() * W, r() * H, r() * 3 + 0.6, r() * 1.4 + 0.4)
  }
  x.globalAlpha = 1
  const hinge = x.createLinearGradient(0, 0, W * 0.18, 0)
  hinge.addColorStop(0, 'rgba(0,0,0,0.30)')
  hinge.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = hinge
  x.fillRect(0, 0, W * 0.18, H)
  const sheen = x.createLinearGradient(0, 0, W, H)
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)')
  sheen.addColorStop(0.45, 'rgba(255,255,255,0)')
  sheen.addColorStop(1, 'rgba(0,0,0,0.16)')
  x.fillStyle = sheen
  x.fillRect(0, 0, W, H)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  tex.userData.realJacket = true    // so tooling can tell a jacket from a fallback
  return tex
}

/* Page block — the fore-edge and head. Cream, with fine leaf striations. This is
   the surface that sells thickness; a flat tan face makes the book look solid. */
let PAGE_TEX = null
function pageTexture(renderer) {
  if (PAGE_TEX) return PAGE_TEX
  const W = 256, H = 512
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')
  x.fillStyle = '#e6dcc4'
  x.fillRect(0, 0, W, H)
  const r = rng(99)
  for (let i = 0; i < W; i += 1) {
    const v = 0.06 + r() * 0.12
    x.fillStyle = `rgba(120,104,74,${v})`
    x.fillRect(i, 0, 1, H)
  }
  const shade = x.createLinearGradient(0, 0, W, 0)
  shade.addColorStop(0, 'rgba(60,48,30,0.34)')
  shade.addColorStop(0.5, 'rgba(255,255,255,0.06)')
  shade.addColorStop(1, 'rgba(60,48,30,0.34)')
  x.fillStyle = shade
  x.fillRect(0, 0, W, H)
  PAGE_TEX = new THREE.CanvasTexture(c)
  PAGE_TEX.colorSpace = THREE.SRGBColorSpace
  PAGE_TEX.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return PAGE_TEX
}

/* ── real cover art ────────────────────────────────────────────────────────
   Open Library, opt-in via covers="openlibrary". Coverage on a real shelf runs
   around two thirds — mainstream fiction resolves, sports books, manga deluxe
   editions and small-press non-fiction generally do not — so a miss must fall
   back to the generated binding rather than leaving a hole. Procedural stays the
   default: it is what lets this work offline, instantly, for any list. */
const coverCache = new Map()

async function fetchCover(book) {
  if (book.genre === 'work') return null      // see bake-covers.mjs: never jacket work
  const key = `${book.title}|${book.author}`
  if (coverCache.has(key)) return coverCache.get(key)
  const p = (async () => {
    try {
      // A baked coverId skips BOTH lookups. That is the whole difference between
      // a cover that appears a beat after you pull the book and one that is
      // already there — the image request was never the slow part, the two
      // sequential JSON round-trips in front of it were.
      let id = book.coverId ?? null

      if (!id) {
        const q = new URLSearchParams({ title: book.title, author: book.author, limit: '1', fields: 'key,cover_i' })
        const res = await fetch(`https://openlibrary.org/search.json?${q}`)
        if (!res.ok) return null
        const doc = (await res.json())?.docs?.[0]
        if (!doc) return null
        // The work's default cover is whichever edition happens to be first, which
        // is regularly a Portuguese or Polish printing. `language=eng` on the search
        // does NOT fix this — it filters works, and the work is already multilingual.
        try {
          const eds = await fetch(`https://openlibrary.org${doc.key}/editions.json?limit=50`)
          if (eds.ok) {
            const entries = (await eds.json())?.entries || []
            const english = entries.find(e => e.covers?.length
              && (e.languages || []).some(l => l.key === '/languages/eng'))
            if (english) id = english.covers[0]
          }
        } catch { /* fall back to the work cover */ }
        if (!id) id = doc.cover_i
      }
      if (!id) return null

      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = `https://covers.openlibrary.org/b/id/${id}-L.jpg`
      await img.decode()
      if (img.naturalWidth <= 4) return null
      const ar = img.naturalWidth / img.naturalHeight
      // A bound book is roughly 0.45–0.85 wide-to-tall. Squarer than that is a
      // placeholder card, a box set, or a scan of something that is not a cover.
      if (ar < 0.45 || ar > 0.85) return null
      return img
    } catch { return null }
  })()
  p.then((img) => { if (img) p.resolved = img })
  coverCache.set(key, p)
  return p
}

/* ── the opened spread ─────────────────────────────────────────────────────
   What a pulled book is FOR. The left page carries the cover (real if it
   resolved, generated if not); the right page carries what the book is and where
   to find it. */
function spreadTexture(book, renderer) {
  const W = 1400, H = 900
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')

  x.fillStyle = '#f3ecdb'
  x.fillRect(0, 0, W, H)
  const r = rng(hash(book.title + 'page'))
  x.globalAlpha = 0.05
  for (let i = 0; i < 900; i++) {
    x.fillStyle = r() > 0.5 ? '#8a7a5c' : '#ffffff'
    x.fillRect(r() * W, r() * H, r() * 2.5 + 0.4, r() * 1.2 + 0.3)
  }
  x.globalAlpha = 1
  // Gutter: the shadow where the pages meet the binding.
  const gut = x.createLinearGradient(W / 2 - 90, 0, W / 2 + 90, 0)
  gut.addColorStop(0, 'rgba(60,46,28,0)')
  gut.addColorStop(0.5, 'rgba(60,46,28,0.34)')
  gut.addColorStop(1, 'rgba(60,46,28,0)')
  x.fillStyle = gut
  x.fillRect(W / 2 - 90, 0, 180, H)

  // ── left page: the title page ──
  // The cover now lives on the board where it belongs, so this is a title page —
  // which is what actually faces you when a hardback falls open.
  const lx = 150, lw = W / 2 - 260
  x.textAlign = 'left'
  x.fillStyle = '#2b2317'
  const ltSize = book.title.length > 26 ? 34 : 44
  x.font = `600 ${ltSize}px ${SERIF}`
  const ltw = []; let ltl = ''
  for (const w of book.title.split(' ')) {
    const t = ltl ? `${ltl} ${w}` : w
    if (x.measureText(t).width > lw && ltl) { ltw.push(ltl); ltl = w } else ltl = t
  }
  if (ltl) ltw.push(ltl)
  let ly = 300
  for (const l of ltw) { x.fillText(l, lx, ly); ly += ltSize * 1.2 }

  x.strokeStyle = '#c9bda4'; x.lineWidth = 1.5
  x.beginPath(); x.moveTo(lx, ly + 22); x.lineTo(lx + lw * 0.42, ly + 22); x.stroke()

  x.font = `400 22px ${SANS}`
  x.fillStyle = '#6a5b45'
  x.fillText(book.author, lx, ly + 74)

  // Publisher device at the foot of the title page.
  x.strokeStyle = '#8a7a5c'; x.lineWidth = 2
  x.beginPath()
  x.arc(lx + 22, H - 190, 20, 0, Math.PI * 2)
  x.moveTo(lx + 12, H - 190); x.lineTo(lx + 32, H - 190)
  x.stroke()
  x.font = `500 14px ${SANS}`
  x.fillStyle = '#8a7a5c'
  x.fillText((book.genre || '').toUpperCase(), lx + 56, H - 184)

  // ── right page: what it is, and where ──
  const px = W / 2 + 90
  const pw = W / 2 - 180
  x.textAlign = 'left'
  x.fillStyle = '#2b2317'
  const tSize = book.title.length > 30 ? 40 : 52
  x.font = `600 ${tSize}px ${SERIF}`
  const tw = []; let tl = ''
  for (const w of book.title.split(' ')) {
    const t = tl ? `${tl} ${w}` : w
    if (x.measureText(t).width > pw && tl) { tw.push(tl); tl = w } else tl = t
  }
  if (tl) tw.push(tl)
  let ty = 190
  for (const l of tw) { x.fillText(l, px, ty); ty += tSize * 1.18 }

  x.font = `400 24px ${SANS}`
  x.fillStyle = '#6a5b45'
  x.fillText(book.author, px, ty + 12)
  ty += 62

  if (book.series) {
    x.font = `500 17px ${SANS}`
    x.fillStyle = '#8a7a5c'
    x.fillText(book.series.toUpperCase(), px, ty)
    ty += 34
  }

  x.strokeStyle = '#c9bda4'; x.lineWidth = 1.5
  x.beginPath(); x.moveTo(px, ty); x.lineTo(px + pw, ty); x.stroke()
  ty += 44

  if (book.note) {
    x.font = `400 23px ${SERIF}`
    x.fillStyle = '#3c3222'
    let nl = ''
    for (const w of book.note.split(' ')) {
      const t = nl ? `${nl} ${w}` : w
      if (x.measureText(t).width > pw && nl) { x.fillText(nl, px, ty); ty += 34; nl = w } else nl = t
    }
    if (nl) { x.fillText(nl, px, ty); ty += 34 }
    ty += 18
  }

  if (book.link) {
    x.font = `500 19px ${SANS}`
    x.fillStyle = '#8a5a12'
    const label = book.link.replace(/^https?:\/\//, '').replace(/\/$/, '')
    x.fillText(label, px, ty)
    x.strokeStyle = '#c79a4e'; x.lineWidth = 1.5
    const lw = x.measureText(label).width
    x.beginPath(); x.moveTo(px, ty + 7); x.lineTo(px + lw, ty + 7); x.stroke()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return tex
}

/* ── the shelf ─────────────────────────────────────────────────────────────── */
const UNIT = 1

class Shelf {
  constructor(host, canvas, books, opts = {}) {
    this.host = host
    this.books = books
    this.reduced = opts.reduced
    this.covers = opts.covers
    this.onFocus = opts.onFocus || (() => {})
    this.onOpen = opts.onOpen || (() => {})

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
    this.camera.position.set(0, 0.4, 13)

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55))
    const key = new THREE.DirectionalLight(0xfff2dd, 2.1)
    key.position.set(-4, 7, 8)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.left = -12; key.shadow.camera.right = 12
    key.shadow.camera.top = 8; key.shadow.camera.bottom = -8
    key.shadow.bias = -0.0006
    this.scene.add(key)
    const fill = new THREE.DirectionalLight(0xbfd4ff, 0.5)
    fill.position.set(6, 2, 5)
    this.scene.add(fill)

    this.group = new THREE.Group()
    this.scene.add(this.group)

    this.raycaster = new THREE.Raycaster()
    this.pointer = new THREE.Vector2(-2, -2)
    this.focus = -1
    this.pulled = -1        // out of the shelf, cover facing you, swivels with the pointer
    this.opened = false     // and then hinged open onto the spread
    this.t = 0

    this.buildBoards()
    this.buildBooks()
    this.frameShelf()
    this.warmCovers()
  }

  buildBoards() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5334, roughness: 0.78, metalness: 0.02 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.85 })
    this.case = new THREE.Group()
    this.group.add(this.case)
    this.woodMat = wood
    this.darkMat = dark
  }

  /* Built after the books, because the carcass has to be sized to the run rather
     than the run squeezed into a guessed carcass. */
  buildCase(rows, rowH, span) {
    const W = span + 1.9, H = rows * rowH + 0.9
    const T = 0.34
    const add = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || this.woodMat)
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
      this.case.add(m); return m
    }
    // back panel
    const back = add(W, H, 0.16, 0, H / 2 - 0.45, -1.42, this.darkMat)
    back.castShadow = false
    // uprights + top + shelves
    add(T, H, 2.9, -W / 2 + T / 2, H / 2 - 0.45, 0)
    add(T, H, 2.9, W / 2 - T / 2, H / 2 - 0.45, 0)
    add(W, T, 2.9, 0, H - 0.45 - T / 2, 0)
    for (let i = 0; i < rows; i++) add(W - T * 2, 0.26, 2.86, 0, i * rowH - 0.13, 0)
  }

  buildBooks() {
    const pages = pageTexture(this.renderer)
    this.items = []
    const MAX_W = 17
    const ROW_H = 4.65
    // Measure the whole run first, then divide it evenly. Wrapping greedily at a
    // fixed width fills shelf one to the brim and leaves the last one a third
    // full — which no owner would tolerate and which looks broken.
    let total = 0
    let prev = null
    for (const b of this.books) {
      const rr = rng(hash(b.title + 'geo'))
      const thick = 0.24 + rr() * 0.42
      total += (b.series !== prev ? 0.11 : 0.012) + thick
      prev = b.series || null
    }
    const rowCount = Math.max(1, Math.ceil(total / MAX_W))
    const ROW_W = Math.max(total / rowCount, 14)
    let cursor = 0, row = 0
    const rowWidth = new Array(rowCount).fill(0)
    let prevSeries = null
    let prevLean = 0

    this.books.forEach((book, i) => {
      const r = rng(hash(book.title + 'geo'))
      // Thickness, height and depth all vary. A shelf of identical blocks is the
      // single clearest tell that something was generated.
      const thick = 0.24 + r() * 0.42
      const tall = 3.1 + r() * 1.15 + (book.genre === 'comics' ? 0.35 : 0)
      const deep = 2.15 + r() * 0.42

      const geo = new THREE.BoxGeometry(thick, tall, deep)
      const spine = new THREE.MeshStandardMaterial({ map: spineTexture(book, thick, this.renderer), roughness: 0.72 })
      const cover = new THREE.MeshStandardMaterial({ map: coverTexture(book, this.renderer), roughness: 0.74 })
      const edge = new THREE.MeshStandardMaterial({ map: pages, roughness: 0.94 })
      // BoxGeometry face order is +X −X +Y −Y +Z −Z. Spine faces the room (+Z);
      // the fore-edge and both head/tail faces are page block; the boards are ±X.
      const mesh = new THREE.Mesh(geo, [cover, cover, edge, edge, spine, edge])
      mesh.castShadow = true
      mesh.receiveShadow = true

      // A run of the same series stands square and tight; a change of series is
      // where a shelf opens a gap and the last book leans into it.
      const newRun = book.series !== prevSeries
      const gap = newRun ? 0.06 + r() * 0.10 : 0.012
      // Break to the next shelf on a run boundary where possible — a series split
      // across two shelves is the one arrangement no real owner would leave.
      // Prefer to break on a run boundary — a series split across two shelves is
      // the one arrangement no real owner would leave — but break regardless once
      // the row is genuinely full, or the last shelf absorbs the remainder.
      const footprint = thick + Math.abs(prevLean) * tall
      const full = cursor + gap + footprint > ROW_W
      const nearlyFull = cursor > ROW_W * 0.88
      if (row < rowCount - 1 && (full || (nearlyFull && newRun))) { row += 1; cursor = 0 }
      cursor += gap + thick / 2

      const next = this.books[i + 1]
      const endOfRun = !next || (next.series || null) !== (book.series || null)
      // Negative z tips the head to the right, i.e. into the gap it is beside.
      const lean = endOfRun && next && r() > 0.7 ? -(0.03 + r() * 0.05) : 0
      const shelfY = (rowCount - 1 - row) * ROW_H
      mesh.position.set(cursor, shelfY + tall / 2 + Math.abs(Math.sin(lean)) * 0.1, -0.1 + r() * 0.12)
      mesh.rotation.z = lean

      cursor += thick / 2 + Math.abs(lean) * tall
      prevSeries = book.series || null
      prevLean = lean

      mesh.userData = { index: i, base: mesh.position.clone(), lean, tall, thick, row: rowCount - 1 - row, srcRow: row }
      rowWidth[row] = cursor + thick / 2
      this.group.add(mesh)
      this.items.push({ book, mesh, tall, thick })
    })

    this.rows = rowCount
    this.rowH = ROW_H
    // The case spans the allotted row width; the books occupy however much of it
    // they need. A part-empty shelf is honest — and a shelf with room left on it
    // reads as a collection still growing rather than a display.
    this.spanWidth = ROW_W
    this.items.forEach(({ mesh }) => {
      const w = rowWidth[mesh.userData.srcRow]
      // A full row centres. A short row stacks to the left against the upright,
      // the way books actually sit — a half-empty shelf centred looks staged.
      const shift = w > ROW_W * 0.9 ? w / 2 : ROW_W / 2 - 0.35
      mesh.position.x -= shift
      mesh.userData.base.x -= shift
    })
    this.buildCase(this.rows, ROW_H, this.spanWidth)
    this.addBookends(rowWidth, ROW_W, rowCount, ROW_H)
  }

  /* Something is always lying flat across the top of a run. This one detail did
     more for believability than any amount of shading. */
  /* A plain steel bookend, only where a shelf has room left on it. */
  addBookends(rowWidth, ROW_W, rowCount, ROW_H) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x3d4148, roughness: 0.42, metalness: 0.65 })
    rowWidth.forEach((w, srcRow) => {
      if (w <= 0 || w > ROW_W * 0.9) return
      const y = (rowCount - 1 - srcRow) * ROW_H
      const x = w - ROW_W / 2 - 0.35 + 0.18
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.10, 3.0, 2.0), steel)
      upright.position.set(x + 0.1, y + 1.5, -0.12)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 2.0), steel)
      foot.position.set(x + 0.6, y + 0.04, -0.12)
      ;[upright, foot].forEach(m => { m.castShadow = true; m.receiveShadow = true; this.group.add(m) })
    })
  }

  frameShelf() {
    this.camera.position.x = 0
    this.targetX = 0
  }

  setPointer(nx, ny) { this.pointer.set(nx, ny) }

  setFocus(i) {
    if (i === this.focus) return
    this.focus = i
    if (i >= 0) {
      this.onFocus(this.books[i], i)
      // Start the jacket the moment the book is even looked at. By the time a
      // pointer travels to a click the image is usually decoded, so the cover is
      // on the board before the book finishes turning.
      if (this.covers) fetchCover(this.books[i])
    }
  }

  /* Warm the first handful once the shelf is idle, so the very first pull — the
     one before any hover has happened — is instant too. Deliberately not all of
     them: 75 jackets is several megabytes nobody asked to download. */
  warmCovers(n = 10) {
    if (!this.covers) return
    const go = () => this.books.slice(0, n).forEach(b => fetchCover(b))
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2500 })
    else setTimeout(go, 1200)
  }

  /* One click pulls it out, a second opens it, a third puts it back. Pulling and
     opening are separate beats because a book you have taken off a shelf is worth
     looking at before you read it — and it is the pulled state that lets you turn
     it over. */
  advance(i) {
    if (this.pulled !== i) { this.pulled = i; this.opened = false; this.buildBoard(i); this.onOpen(this.books[i], i, 'pulled') }
    else if (!this.opened) { this.opened = true; this.buildSpread(i); this.onOpen(this.books[i], i, 'opened') }
    else { this.shelve() }
  }

  shelve() {
    const i = this.pulled
    this.pulled = -1
    this.opened = false
    if (i >= 0) this.onOpen(this.books[i], i, 'shelved')
  }

  /* The board carries the real jacket if the host asked for covers and Open
     Library has one; the generated binding stands in until it lands, and stays if
     it never does. Built on PULL, not on open — the cover is the point of pulling. */
  buildBoard(i) {
    const item = this.items[i]
    if (item.hinge) return
    const { mesh, book, tall, thick } = item
    const deep = mesh.geometry.parameters.depth
    const hinge = new THREE.Group()
    hinge.position.set(thick / 2 + 0.004, 0, deep / 2)
    // If the prefetch already resolved, build the board WITH the jacket rather
    // than building it generated and swapping a frame later — the swap is visible.
    const ready = coverCache.get(`${book.title}|${book.author}`)?.resolved
    const mat = new THREE.MeshStandardMaterial({
      map: coverTexture(book, this.renderer, ready || undefined), roughness: 0.74,
    })
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.055, tall, deep), mat)
    board.castShadow = true
    board.position.set(0, 0, -deep / 2)
    hinge.add(board)
    mesh.add(hinge)
    item.hinge = hinge
    item.boardMat = mat

    if (this.covers) {
      fetchCover(book).then((img) => {
        if (!img || !item.boardMat) return
        item.boardMat.map?.dispose()
        item.boardMat.map = coverTexture(book, this.renderer, img)
        item.boardMat.needsUpdate = true
      })
    }
  }

  /* The spread is built the first time a book is opened, not up front — 75 page
     textures at 1400×900 is ~380MB of canvas nobody asked for. */
  buildSpread(i) {
    const item = this.items[i]
    if (item.spread) return
    const { mesh, book, tall, thick } = item
    const deep = mesh.geometry.parameters.depth
    const pages = new THREE.Mesh(
      new THREE.PlaneGeometry(deep * 2.06, tall * 0.94),
      new THREE.MeshStandardMaterial({
        map: spreadTexture(book, this.renderer), roughness: 0.92, transparent: true, opacity: 0,
      }),
    )
    pages.rotation.y = Math.PI / 2
    pages.position.set(thick / 2 + 0.075, 0, deep / 2)
    mesh.add(pages)
    item.spread = pages
  }

  frameShelf() {
    this.camera.position.x = 0
    this.targetX = 0
  }

  setPointer(nx, ny) { this.pointer.set(nx, ny) }

  setFocus(i) {
    if (i === this.focus) return
    this.focus = i
    if (i >= 0) {
      this.onFocus(this.books[i], i)
      // Start the jacket the moment the book is even looked at. By the time a
      // pointer travels to a click the image is usually decoded, so the cover is
      // on the board before the book finishes turning.
      if (this.covers) fetchCover(this.books[i])
    }
  }

  /* Warm the first handful once the shelf is idle, so the very first pull — the
     one before any hover has happened — is instant too. Deliberately not all of
     them: 75 jackets is several megabytes nobody asked to download. */
  warmCovers(n = 10) {
    if (!this.covers) return
    const go = () => this.books.slice(0, n).forEach(b => fetchCover(b))
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2500 })
    else setTimeout(go, 1200)
  }

  /* One click pulls it out, a second opens it, a third puts it back. Pulling and
     opening are separate beats because a book you have taken off a shelf is worth
     looking at before you read it — and it is the pulled state that lets you turn
     it over. */
  advance(i) {
    if (this.pulled !== i) { this.pulled = i; this.opened = false; this.buildBoard(i); this.onOpen(this.books[i], i, 'pulled') }
    else if (!this.opened) { this.opened = true; this.buildSpread(i); this.onOpen(this.books[i], i, 'opened') }
    else { this.shelve() }
  }

  shelve() {
    const i = this.pulled
    this.pulled = -1
    this.opened = false
    if (i >= 0) this.onOpen(this.books[i], i, 'shelved')
  }

  /* The board carries the real jacket if the host asked for covers and Open
     Library has one; the generated binding stands in until it lands, and stays if
     it never does. Built on PULL, not on open — the cover is the point of pulling. */
  buildBoard(i) {
    const item = this.items[i]
    if (item.hinge) return
    const { mesh, book, tall, thick } = item
    const deep = mesh.geometry.parameters.depth
    const hinge = new THREE.Group()
    hinge.position.set(thick / 2 + 0.004, 0, deep / 2)
    // If the prefetch already resolved, build the board WITH the jacket rather
    // than building it generated and swapping a frame later — the swap is visible.
    const ready = coverCache.get(`${book.title}|${book.author}`)?.resolved
    const mat = new THREE.MeshStandardMaterial({
      map: coverTexture(book, this.renderer, ready || undefined), roughness: 0.74,
    })
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.055, tall, deep), mat)
    board.castShadow = true
    board.position.set(0, 0, -deep / 2)
    hinge.add(board)
    mesh.add(hinge)
    item.hinge = hinge
    item.boardMat = mat

    if (this.covers) {
      fetchCover(book).then((img) => {
        if (!img || !item.boardMat) return
        item.boardMat.map?.dispose()
        item.boardMat.map = coverTexture(book, this.renderer, img)
        item.boardMat.needsUpdate = true
      })
    }
  }

  /* The spread is built the first time a book is opened, not up front — 75 page
     textures at 1400×900 is ~380MB of canvas nobody asked for. */
  buildSpread(i) {
    const item = this.items[i]
    if (item.spread) return
    const { mesh, book, tall, thick } = item
    const deep = mesh.geometry.parameters.depth

    // Pages: a plane sitting just proud of the front board, revealed as it swings.
    const pages = new THREE.Mesh(
      new THREE.PlaneGeometry(deep * 2.06, tall * 0.94),
      new THREE.MeshStandardMaterial({
        map: spreadTexture(book, this.renderer), roughness: 0.92, transparent: true, opacity: 0,
      }),
    )
    // Local space: +x is the cover normal, +z the spine. Rotate the spread to lie
    // on the cover plane, and centre it across the gutter at the spine edge.
    pages.rotation.y = Math.PI / 2
    pages.position.set(thick / 2 + 0.075, 0, deep / 2)
    mesh.add(pages)
    item.spread = pages

    // The front board, hinged on the spine edge so it swings like a cover.
    const hinge = new THREE.Group()
    hinge.position.set(thick / 2 + 0.004, 0, deep / 2)
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, tall, deep),
      new THREE.MeshStandardMaterial({ map: coverTexture(book, this.renderer), roughness: 0.74 }),
    )
    board.castShadow = true
    board.position.set(0, 0, -deep / 2)
    hinge.add(board)
    mesh.add(hinge)
    item.hinge = hinge

    // Real cover art, if the host asked for it and Open Library has one.
    if (this.covers) {
      fetchCover(book).then((img) => {
        if (!img) return
        item.spread.material.map?.dispose()
        item.spread.material.map = spreadTexture(book, this.renderer, img)
        item.spread.material.needsUpdate = true
      })
    }
  }

  /* Aspect the case actually wants, so the host box can be sized to the furniture
     rather than the furniture floated inside a guessed box. */
  naturalAspect() {
    const span = (this.spanWidth || 26) + 2.6
    const tall = (this.rows || 1) * (this.rowH || 4.65) + 1.5
    return span / tall
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // Pull back far enough that the whole run is in frame on any width.
    const span = (this.spanWidth || 26) + 2.6
    const tall = (this.rows || 1) * (this.rowH || 5) + 1.2
    const fov = THREE.MathUtils.degToRad(this.camera.fov)
    const byH = (tall / 2) / Math.tan(fov / 2)
    const byW = (span / this.camera.aspect / 2) / Math.tan(fov / 2)
    this.baseZ = Math.max(byH, byW) * 1.08
    this.camera.position.z = this.baseZ * (this.zoom ?? 1)
    this.camY = tall / 2 - 0.4
    this.camera.position.y = this.camY
    this.camera.lookAt(0, this.camY, 0)
    this.camera.updateProjectionMatrix()
  }

  hitTest() {
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects(this.items.map(i => i.mesh), false)
    return hits.length ? hits[0].object.userData.index : -1
  }

  tick(dt) {
    this.t += dt
    if (this.pointer.x > -1.5 && this.pulled < 0) {
      const hit = this.hitTest()
      if (hit >= 0) this.setFocus(hit)
    }

    this.items.forEach(({ mesh, tall }, i) => {
      const d = this.focus < 0 ? 99 : Math.abs(i - this.focus)
      const isPulled = this.pulled === i
      const u = mesh.userData
      const k = this.reduced ? 1 : 1 - Math.pow(0.0015, dt)

      if (isPulled) {
        // Front and centre, and sized to the frame rather than to a guess: put it
        // between the case and the camera, then scale it so the book fills a fixed
        // share of the visible height at THAT distance. Works at any viewport.
        const fov = THREE.MathUtils.degToRad(this.camera.fov)
        const bookZ = (this.baseZ || 20) * 0.46
        const visH = 2 * ((this.camera.position.z - bookZ)) * Math.tan(fov / 2)
        // Closed, fit to height. Open, the spread is roughly twice as wide as the
        // book, so it has to be fitted to whichever axis runs out first or it
        // simply hangs off the sides of the window.
        const visW = visH * this.camera.aspect
        const deepB = mesh.geometry.parameters.depth
        const want = this.opened
          ? Math.min((visH * 0.62) / tall, (visW * 0.66) / (deepB * 2.06))
          : (visH * 0.58) / tall
        if (!this.opened) mesh.position.x += (0 - mesh.position.x) * k
        mesh.position.y += ((this.camY ?? 2) - mesh.position.y) * k
        mesh.position.z += (bookZ - mesh.position.z) * k
        const sc = mesh.scale.x + (want - mesh.scale.x) * k
        mesh.scale.setScalar(sc)
        mesh.renderOrder = 10

        // Centre the SPREAD, not the book. A book's origin is its centre, but an
        // open spread straddles the SPINE — which sits half a depth off that
        // origin — so centring the mesh pushes the pages half a page to one side
        // and the left edge runs off the component. Offset by the spine.
        if (this.opened) {
          const spine = (mesh.geometry.parameters.depth / 2) * sc
          mesh.position.x += (spine - mesh.position.x) * k
        }

        // Swivel: while it is out and still closed, the pointer turns it over.
        // Once open it locks square, because a spread you have to read should not
        // wander under the cursor.
        const swivelY = this.opened ? 0 : (this.pointer.x > -1.5 ? this.pointer.x * 0.55 : 0)
        const swivelX = this.opened ? 0 : (this.pointer.x > -1.5 ? this.pointer.y * 0.30 : 0)
        mesh.rotation.y += ((-Math.PI / 2 + swivelY) - mesh.rotation.y) * k
        mesh.rotation.x += (swivelX - mesh.rotation.x) * k
        mesh.rotation.z += (0 - mesh.rotation.z) * k
      } else {
        let lift = 0, out = 0, tilt = u.lean
        if (!this.reduced) {
          if (d === 0) { lift = 0.30; out = 0.62; tilt = u.lean * 0.25 }
          else if (d === 1) { lift = 0.05; out = 0.14; tilt = u.lean + (i < this.focus ? -0.05 : 0.05) }
          else if (d === 2) { lift = 0.01; out = 0.04 }
        }
        mesh.position.x += (u.base.x - mesh.position.x) * k
        mesh.position.y += (u.base.y + lift - mesh.position.y) * k
        mesh.position.z += (u.base.z + out - mesh.position.z) * k
        mesh.rotation.y += (0 - mesh.rotation.y) * k
        mesh.rotation.x += (0 - mesh.rotation.x) * k
        mesh.rotation.z += (tilt - mesh.rotation.z) * k
        mesh.scale.setScalar(mesh.scale.x + (1 - mesh.scale.x) * k)
        mesh.renderOrder = 0
      }

      const item = this.items[i]
      if (item.hinge) {
        // The cover only swings once the book has settled square to you; opening
        // it mid-swivel reads as the book coming apart in your hands.
        const square = Math.abs(mesh.rotation.y - (-Math.PI / 2)) < 0.12
        // A full 180°, not 158°. Stopping short leaves the board standing as a
        // visible third panel beside the two pages; flat, it sits directly behind
        // the left page where a real opened cover goes, and you see a spread.
        const want = isPulled && this.opened && square ? -Math.PI : 0
        const hk = this.reduced ? 1 : 1 - Math.pow(0.004, dt)
        item.hinge.rotation.y += (want - item.hinge.rotation.y) * hk
        if (item.spread) {
          const openness = Math.min(1, Math.abs(item.hinge.rotation.y) / (Math.PI * 0.5))
          item.spread.material.opacity = this.opened && isPulled ? openness : 0
        }
      }
    })

    // Ease the camera back when something is open, so a spread twice the width of
    // a closed book still lands inside the frame.
    const wantZoom = this.pulled >= 0 ? 1.05 : 1
    this.zoom = (this.zoom ?? 1) + (wantZoom - (this.zoom ?? 1)) * (1 - Math.pow(0.02, dt))
    if (this.baseZ) this.camera.position.z = this.baseZ * this.zoom

    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.items.forEach(({ mesh }) => {
      mesh.geometry.dispose()
      mesh.material.forEach(m => { m.map?.dispose(); m.dispose() })
    })
    this.renderer.dispose()
  }
}

/* ── the element ───────────────────────────────────────────────────────────── */
const STYLE = `
:host { display: block; position: relative; container-type: inline-size; }
.stage {
  position: relative; margin: 0 auto; min-height: 240px;
  background: var(--shelf-surface, #ded5c4); border-radius: 10px; overflow: hidden;
  /* Sized in JS, not CSS: the box has to hug the furniture at its own aspect AND
     never exceed the window. Clamping height while width stays 100% letterboxes
     the case inside a box far wider than the thing it contains. */
}
canvas { width: 100%; height: 100%; display: block; cursor: pointer; touch-action: pan-y; }
.readout {
  display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap;
  padding: 12px 2px 0; margin: 10px auto 0;
}
.readout .t { font: 600 16px/1.3 Georgia, serif; }
.readout .a { font: 400 13px/1.3 system-ui, sans-serif; opacity: .7; }
.readout .s { margin-left: auto; font: 500 11px/1 ui-monospace, monospace;
  letter-spacing: .12em; text-transform: uppercase; opacity: .55; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { canvas { cursor: default; } }
`

class BookShelf extends HTMLElement {
  static observedAttributes = ['label', 'covers']

  constructor() {
    super()
    this.attachShadow({ mode: 'open' })
    this._books = null
    this._reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  set books(v) { this._books = Array.isArray(v) ? v : null; if (this.isConnected) this._boot() }
  get books() { return this._books || READING }

  connectedCallback() {
    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="stage"><canvas></canvas></div>
      <div class="readout">
        <span class="t">—</span><span class="a"></span><span class="s"></span>
      </div>
      <p class="sr" role="status" aria-live="polite"></p>`
    this._boot()
  }

  disconnectedCallback() {
    cancelAnimationFrame(this._raf)
    this._abort?.abort()
    this._ro?.disconnect()
    this._shelf?.dispose()
  }

  _boot() {
    const canvas = this.shadowRoot.querySelector('canvas')
    if (!canvas) return
    this._shelf?.dispose()
    this._abort?.abort()
    this._abort = new AbortController()
    const { signal } = this._abort
    cancelAnimationFrame(this._raf)
    this._ro?.disconnect()

    const t = this.shadowRoot.querySelector('.t')
    const a = this.shadowRoot.querySelector('.a')
    const s = this.shadowRoot.querySelector('.s')
    const sr = this.shadowRoot.querySelector('.sr')

    this._shelf = new Shelf(this, canvas, this.books, {
      reduced: this._reduced,
      covers: this.getAttribute('covers') === 'openlibrary',
      onFocus: (book) => {
        t.textContent = book.title
        a.textContent = book.author
        s.textContent = book.series || book.genre
      },
      onOpen: (book, i, state) => {
        const said = state === 'pulled' ? `${book.title} by ${book.author}, off the shelf. Press Enter again to open it.`
          : state === 'opened' ? `${book.title}, open.${book.note ? ' ' + book.note : ''}${book.link ? ' Link: ' + book.link : ''}`
          : `${book.title}, back on the shelf.`
        sr.textContent = said
        if (state !== 'shelved') { t.textContent = book.title; a.textContent = book.author }
        this.dispatchEvent(new CustomEvent('book-open', { detail: { book, index: i, state }, bubbles: true }))
      },
    })

    const stage = this.shadowRoot.querySelector('.stage')
    const host = this
    const layout = () => {
      const avail = host.getBoundingClientRect().width
      if (!avail) return
      const ar = this._shelf.naturalAspect()
      // The cap is on the WHOLE component, so the readout row underneath has to come
      // out of the budget — otherwise the element overflows the window by exactly
      // the height of the caption.
      const chrome = host.shadowRoot.querySelector('.readout')?.getBoundingClientRect().height || 0
      const cap = window.innerHeight * (parseFloat(host.getAttribute('max-vh')) || 0.74) - chrome
      // Fit the case to whichever runs out first — the column it sits in, or the
      // window itself — then give the box exactly those dimensions.
      // Full-bleed box, case centred inside it. Sizing the box to the case aspect
      // made the card hug the furniture, which left the component narrower than
      // the column it sits in.
      const h = Math.max(240, Math.min(avail / ar, cap))
      stage.style.height = `${Math.round(h)}px`
      stage.style.width = '100%'
      const r = stage.getBoundingClientRect()
      if (r.width) this._shelf.resize(r.width, r.height)
    }
    this._layout = layout
    layout()
    this._ro = new ResizeObserver(layout)
    this._ro.observe(this)
    window.addEventListener('resize', layout, { signal })

    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect()
      this._shelf.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    }, { signal })
    canvas.addEventListener('pointerleave', () => this._shelf.setPointer(-2, -2), { signal })
    canvas.addEventListener('click', () => {
      const s = this._shelf
      if (s.pulled >= 0) s.advance(s.pulled)
      else if (s.focus >= 0) s.advance(s.focus)
    }, { signal })

    this.tabIndex = 0
    this.setAttribute('role', 'listbox')
    this.setAttribute('aria-label', this.getAttribute('label') || 'Bookshelf')
    this.addEventListener('keydown', (e) => {
      const n = this.books.length
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        // First arrow press lands ON the first book. Treating "no focus" as index 0
        // and then stepping meant ArrowRight opened at index 1 and the first book
        // on every shelf was unreachable by keyboard.
        if (this._shelf.pulled >= 0) this._shelf.shelve()
        const cur = this._shelf.focus
        const step = e.key === 'ArrowRight' ? 1 : -1
        const next = cur < 0 ? (step > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, cur + step))
        this._shelf.setFocus(next)
        sr.textContent = `${this.books[next].title}, ${next + 1} of ${n}.`
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        const sh = this._shelf
        if (sh.pulled >= 0) sh.advance(sh.pulled)
        else if (sh.focus >= 0) sh.advance(sh.focus)
      } else if (e.key === 'Escape') { this._shelf.shelve() }
    }, { signal })

    let last = performance.now()
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      this._shelf.tick(dt)
      this._raf = requestAnimationFrame(loop)
    }
    this._raf = requestAnimationFrame(loop)
  }
}

if (!customElements.get('book-shelf')) customElements.define('book-shelf', BookShelf)
export { BookShelf, READING }
