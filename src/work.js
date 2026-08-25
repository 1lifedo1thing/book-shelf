/* Work as books.
 *
 * The author slot carries the STACK, not a person. A shelf of things you made is
 * only interesting if it says what they were made OF — and naming the tools is
 * the difference between "look what I built" and something another builder can
 * actually judge.
 *
 * `link` is present only where the deployment was verified reachable. A dead link
 * on a shelf of your own work is worse than no link.
 *
 * Deliberately absent: client work. Addition.ml is under NDA, and IRON Financial
 * is not mine to publish. This shelf is only the work that is mine to show.
 */
export const WORK = [
  {
    title: 'Swatch Rack', author: 'Three.js · Web Component · OKLCH', year: 2026,
    genre: 'work', series: 'Tools',
    link: 'https://swatch-rack.vercel.app/',
    note: 'A rack of paper colour cards you browse. Palette suggestions matched in OKLCH against a real catalog, so every suggestion is a card that exists.',
  },
  {
    title: 'Book Shelf', author: 'Three.js · Web Component · Canvas', year: 2026,
    genre: 'work', series: 'Tools',
    note: 'This shelf. Every binding generated from title and author alone — no cover art, nothing to upload.',
  },
  {
    title: 'Room Appraiser', author: 'Gemini · Vision · Vercel', year: 2026,
    genre: 'work', series: 'Tools',
    link: 'https://room-appraiser.vercel.app',
    note: 'Photograph a room, get an itemised appraisal. Identification and pricing from a single pass.',
  },
  {
    title: 'Studio Quest', author: 'Web · Game Loop', year: 2026,
    genre: 'work', series: 'Tools',
    link: 'https://studio-quest.vercel.app',
    note: 'A portfolio that behaves like a game rather than a page.',
  },
  {
    title: 'Girl with a Pearl Earring, in 360', author: 'Three.js · Photogrammetry', year: 2026,
    genre: 'work', series: 'Paintings in 3D',
    link: 'https://vermeer-pearl-360-live.vercel.app',
    note: 'A painting rebuilt as a turnable object. Vermeer never painted the back of her head; something had to.',
  },
  {
    title: 'The Great Wave, in Depth', author: 'Three.js · Parallax', year: 2026,
    genre: 'work', series: 'Paintings in 3D',
    note: 'Hokusai separated into planes and given depth, without losing the print.',
  },
  {
    title: 'American Gothic, in 3D', author: 'Meshy · Blender · Three.js', year: 2026,
    genre: 'work', series: 'Paintings in 3D',
    note: 'Two people, a pitchfork, and a house that had to be invented from one elevation.',
  },
  {
    title: 'Cling Season', author: 'Canvas · Agent Loop · Critic Agents', year: 2026,
    genre: 'work', series: 'Machines',
    note: 'A horde-survival game whose art is produced by builder agents and judged by critic agents, unattended. The loop is the artefact.',
  },
  {
    title: 'Agent Studio', author: 'Python · JSON Ledger · Syncthing', year: 2026,
    genre: 'work', series: 'Machines',
    note: 'One job ledger four agents share, so work started in one place is visible and accountable everywhere.',
  },
  {
    title: 'One Mind', author: 'Shared Memory · CLI', year: 2026,
    genre: 'work', series: 'Machines',
    note: 'A single memory store every agent in the fleet reads and writes, so nothing has to be re-explained.',
  },
  {
    title: 'Monodoro', author: 'React Native · Expo · iOS', year: 2026,
    genre: 'work', series: 'Shipped',
    note: 'A focus timer with a creature that lives or dies by whether you finish the session.',
  },
  {
    title: 'Orbital View', author: 'Google 3D Tiles · Three.js', year: 2026,
    genre: 'work', series: 'Shipped',
    note: 'Zoom from orbit to a street corner in one continuous move.',
  },
  {
    title: 'The Pull', author: 'Scroll Film · GSAP · Lenis', year: 2026,
    genre: 'work', series: 'Films',
    note: 'A page that is one continuous cinematic shot, played by scrolling.',
  },
  {
    title: 'Listing Walk-in', author: 'Gemini Omni · 4K', year: 2026,
    genre: 'work', series: 'Films',
    note: 'A single listing photograph opened into a walk-through.',
  },
]
