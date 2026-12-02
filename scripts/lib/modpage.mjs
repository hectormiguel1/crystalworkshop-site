// One page per mod: the game builds of a mod (one release entry each, in
// src/data/releases.json) share one page. Pure functions shared by
// scripts/generate.mjs (page text), astro.config.mjs (sidebar, redirects) and
// the site's components (src/lib/data.ts), so every place groups the same way.

/** Game order on the site; the first game a mod has is its default game. */
export const GAME_ORDER = ['xiii', 'xiii2', 'lr'];

/** The game of one build: LR, else XIII-2, else XIII. */
export function buildGame(games = []) {
  return games.includes('lr') ? 'lr' : games.includes('xiii2') ? 'xiii2' : 'xiii';
}

/**
 * The page a build belongs to: its id without the game suffix
 * ("pain-your-way-lr" -> "pain-your-way"); XIII builds and ids without a
 * game suffix keep their id.
 */
export function modGroup(id, games = []) {
  const g = buildGame(games);
  return g !== 'xiii' && id.endsWith(`-${g}`) ? id.slice(0, -(g.length + 1)) : id;
}

/** Builds of the mod page `docs` ("mods/pain-your-way"), in game order. */
export function buildsOf(mods, docs) {
  return mods.filter((m) => m.docs === docs).sort((a, b) => GAME_ORDER.indexOf(buildGame(a.games)) - GAME_ORDER.indexOf(buildGame(b.games)));
}

/** Mod pages in release order of their first build: [{ docs, builds }]. */
export function modPagesOf(mods) {
  const out = [];
  for (const m of mods) if (!out.some((p) => p.docs === m.docs)) out.push({ docs: m.docs, builds: buildsOf(mods, m.docs) });
  return out;
}

/** Public name of a mod: its title without the game prefix ("XIII-2 — Accessorize" -> "Accessorize"). */
export const publicName = (m) => (m.title ?? m.name).replace(/^.*?—\s*/, '');

// ------------------------------------------------------------ summaries

const SENTENCE = /(?<=[.!?])\s+(?=[A-Z])/;

/**
 * Summary of a mod release (cards, page description): whole sentences of the
 * README's first paragraph, at most `max` characters (always the first
 * sentence). A sentence that ends in a colon introduces a list: it is left
 * out, or, as the only sentence, ends in a full stop instead.
 */
export function shortSummary(text, max = 200) {
  const out = [];
  for (const s of text.trim().split(SENTENCE)) {
    if (s.endsWith(':')) {
      if (!out.length) out.push(`${s.slice(0, -1)}.`);
      break;
    }
    if (out.length && [...out, s].join(' ').length > max) break;
    out.push(s);
  }
  return out.join(' ');
}

const GAME_NAME = /(?:LIGHTNING RETURNS: )?FINAL FANTASY XIII(?:-2)?(?: \(Steam\))?/g;

/**
 * Summary of a mod page (builds in game order): one build keeps its own
 * summary; a page shared by several games gets the default build's first
 * sentence up to its first comma or colon, with the game named "the game".
 */
export function pageSummary(builds) {
  const s = builds[0].summary ?? '';
  if (builds.length < 2) return s;
  const first = s.split(SENTENCE)[0].replace(GAME_NAME, 'the game').replace(/[,:].*$/, '').replace(/[.!?]$/, '');
  return `${first}.`;
}

/** Address of a build's page, with its game preselected unless it is the page's default game. */
export function buildPath(mods, m) {
  const first = buildsOf(mods, m.docs)[0];
  return first && first.id !== m.id ? `/${m.docs}/#game-${buildGame(m.games)}` : `/${m.docs}/`;
}

// ------------------------------------------------------------ page text

/** Markdown blocks: paragraphs, lists, tables; <Steps>, asides and code fences stay whole. */
export function blocks(text) {
  const out = [];
  let cur = [];
  let close = null;
  for (const line of text.split('\n')) {
    if (close) {
      cur.push(line);
      if (close.test(line)) close = null;
      continue;
    }
    if (!line.trim()) {
      if (cur.length) out.push(cur.join('\n'));
      cur = [];
      continue;
    }
    cur.push(line);
    if (/^<Steps>\s*$/.test(line)) close = /^<\/Steps>\s*$/;
    else if (/^:::\w/.test(line)) close = /^:::\s*$/;
    else if (/^```/.test(line)) close = /^```\s*$/;
  }
  if (cur.length) out.push(cur.join('\n'));
  return out;
}

/** Sections of a page body: [{ title, blocks }]; the text before the first "## " has the title ''. */
export function sections(body) {
  const out = [{ title: '', lines: [] }];
  for (const line of body.split('\n')) {
    const h = line.match(/^## (.+?)\s*$/);
    if (h) out.push({ title: h[1], lines: [] });
    else out[out.length - 1].lines.push(line);
  }
  return out.map((s) => ({ title: s.title, blocks: blocks(s.lines.join('\n')) }));
}

function lcs(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      out.push(a[i]);
      i++;
      j++;
    } else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/** Section titles of every build, in page order (a title missing from the first build goes after its predecessor). */
function titleOrder(all) {
  const order = [];
  for (const secs of all) {
    let at = -1;
    for (const s of secs) {
      const i = order.indexOf(s.title);
      if (i >= 0) at = i;
      else order.splice(++at, 0, s.title);
    }
  }
  return order;
}

/**
 * Merges the page bodies of a mod's builds ([{ game, body }], default game
 * first) into one body. Text every build has is written once; text that
 * differs is wrapped in <ForGame game="…">, which the game picker shows or
 * hides. A section only some builds have is wrapped with its heading.
 */
export function mergeBodies(list) {
  if (list.length === 1) return list[0].body.trim();
  const all = list.map((b) => sections(b.body));
  const everyone = list.map((b) => b.game).join(' ');
  const pieces = [];
  const put = (games, text) => {
    const g = games.join(' ');
    const last = pieces[pieces.length - 1];
    if (last && last.games === g) last.text.push(text);
    else pieces.push({ games: g, text: [text] });
  };
  for (const title of titleOrder(all)) {
    const have = list.map((b, i) => ({ game: b.game, sec: all[i].find((s) => s.title === title) })).filter((x) => x.sec);
    const games = have.map((x) => x.game);
    if (title) put(games, `## ${title}`);
    let common = have[0].sec.blocks;
    for (const x of have.slice(1)) common = lcs(common, x.sec.blocks);
    const pos = have.map(() => 0);
    for (let k = 0; k <= common.length; k++) {
      // The blocks of each build before the next shared block, grouped by identical text.
      const gaps = new Map();
      have.forEach((x, i) => {
        const end = k < common.length ? x.sec.blocks.indexOf(common[k], pos[i]) : x.sec.blocks.length;
        const text = x.sec.blocks.slice(pos[i], end).join('\n\n');
        pos[i] = end + 1;
        if (!text) return;
        if (!gaps.has(text)) gaps.set(text, []);
        gaps.get(text).push(x.game);
      });
      for (const [text, g] of gaps) put(g, text);
      if (k < common.length) put(games, common[k]);
    }
  }
  return pieces
    .map((p) => (p.games === everyone ? p.text.join('\n\n') : `<ForGame game="${p.games}">\n\n${p.text.join('\n\n')}\n\n</ForGame>`))
    .join('\n\n');
}
