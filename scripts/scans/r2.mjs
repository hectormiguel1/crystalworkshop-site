// Reads published release manifests from Cloudflare R2 (public HTTPS, no
// credentials): discovers channel pointers from channels/index.json (falling
// back to the default app channels while index.json is 404), merges any
// manifest paths passed by a dispatch payload (channel pointers, or one exact
// release's releases/<product>/<version>/manifest.json), verifies every URL
// stays on the configured R2 origin, and checks every downloaded file's SHA-256.
import { sha256 } from './collect.mjs';

export const DEFAULT_R2_BASE = 'https://releases.crystalworkshop.dev';
export const FALLBACK_MANIFESTS = [
  'channels/stable/crystalworkshop.json',
  'channels/stable/pulsedepot.json',
  'channels/beta/crystalworkshop.json',
  'channels/beta/pulsedepot.json',
];

const SHA = /^[0-9a-f]{64}$/;
const CHANNEL_PATH = /^channels\/[a-z0-9_-]+\/[a-z0-9][a-z0-9._-]*\.json$/i;
const RELEASE_PATH = /^releases\/[a-z0-9][a-z0-9_-]*\/[a-z0-9][a-z0-9._+-]*\/manifest\.json$/i;
const SAFE_NAME = /^[^/\\]+$/;

/** Validates and normalizes an R2 public base URL, or returns null. */
export function normalizeBaseUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === 'none' || trimmed === 'off') return null;
  if (/[?#\\]|\s/.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !u.hostname || u.username || u.password) return null;
    return trimmed;
  } catch {
    return null;
  }
}

/**
 * Validates one manifest path or full URL against `baseUrl`. Accepts
 * relative `channels/<channel>/<product>.json` or
 * `releases/<product>/<version>/manifest.json`, or a full URL of either under
 * `${baseUrl}/`. Rejects traversal, query/hash, index.json, and any other
 * origin. Returns the canonical relative path, or null.
 */
export function normalizeManifestPath(raw, baseUrl) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.includes('..') || /[?#\\]/.test(s)) return null;
  let rel = s;
  if (/^https?:\/\//i.test(s)) {
    const base = normalizeBaseUrl(baseUrl);
    if (!base) return null;
    try {
      const target = new URL(s);
      const root = new URL(`${base}/`);
      if (target.origin !== root.origin) return null;
      if (!target.pathname.startsWith(root.pathname)) return null;
      rel = target.pathname.slice(root.pathname.length);
    } catch {
      return null;
    }
  }
  rel = rel.replace(/^\/+/, '');
  if (!CHANNEL_PATH.test(rel) && !RELEASE_PATH.test(rel)) return null;
  if (rel.toLowerCase().endsWith('/index.json')) return null;
  return rel;
}

/** Parses R2_MANIFESTS (JSON array string, or comma/whitespace-separated list). */
export function parseManifestList(raw, baseUrl, warn = () => {}) {
  if (raw == null) return [];
  let items;
  if (Array.isArray(raw)) {
    items = raw;
  } else {
    const trimmed = String(raw).trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        items = Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        warn(`R2_MANIFESTS is not valid JSON: ${e.message}`);
        return [];
      }
    } else {
      items = trimmed.split(/[\s,]+/).filter(Boolean);
    }
  }
  const out = new Set();
  for (const item of items) {
    const rel = normalizeManifestPath(item, baseUrl);
    if (rel) out.add(rel);
    else warn(`ignoring invalid R2 manifest path: ${String(item).slice(0, 120)}`);
  }
  return [...out].sort();
}

/** Orders stable channel manifests before beta, then other channels, then exact releases, lexicographically. */
function sortManifestPaths(paths) {
  const rank = (p) => (p.startsWith('channels/stable/') ? 0 : p.startsWith('channels/beta/') ? 1 : p.startsWith('channels/') ? 2 : 3);
  return [...paths].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** Lists manifest relative paths from R2 channels/index.json plus `extraManifests`. */
export async function listR2ManifestPaths(fetchImpl, { baseUrl, extraManifests = [], warn = () => {} }) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return [];
  const extra = parseManifestList(extraManifests, base, warn);
  const paths = new Set(extra);
  try {
    const res = await fetchImpl(`${base}/channels/index.json`, { cache: 'no-cache', redirect: 'error' });
    if (res.status === 404) {
      warn('R2 channels/index.json not found (HTTP 404); probing default app channels');
      for (const p of FALLBACK_MANIFESTS) paths.add(p);
    } else if (!res.ok) {
      warn(`R2 channels/index.json: HTTP ${res.status}`);
      if (!paths.size) for (const p of FALLBACK_MANIFESTS) paths.add(p);
    } else {
      const j = await res.json();
      if (j?.schemaVersion !== 1 || !Array.isArray(j.manifests)) {
        warn('R2 channels/index.json: unexpected schema');
        if (!paths.size) for (const p of FALLBACK_MANIFESTS) paths.add(p);
      } else {
        for (const m of j.manifests) {
          const rel = normalizeManifestPath(m, base);
          if (rel) paths.add(rel);
          else warn(`R2 channels/index.json: ignoring invalid entry ${String(m).slice(0, 120)}`);
        }
      }
    }
  } catch (e) {
    warn(`R2 channels/index.json: ${e.message}`);
    if (!paths.size) for (const p of FALLBACK_MANIFESTS) paths.add(p);
  }
  return sortManifestPaths(paths);
}

function releaseUrl(raw, base) {
  if (!base || typeof raw !== 'string' || /[?#\\]|%2f|%5c/i.test(raw)) return null;
  try {
    const target = new URL(raw);
    const root = new URL(`${base}/`);
    if (target.origin !== root.origin || target.username || target.password ||
        !target.pathname.startsWith(`${root.pathname}releases/`)) return null;
    return target.href;
  } catch {
    return null;
  }
}

/** Validates one R2 channel manifest JSON into a release object, or null. */
export function parseR2Manifest(doc, baseUrl, { warn = () => {}, path = '' } = {}) {
  const where = path || 'manifest';
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return null;
  if (!doc || typeof doc !== 'object' || doc.schemaVersion !== 1) {
    warn(`R2 ${where}: unsupported schemaVersion`);
    return null;
  }
  const product = typeof doc.product === 'string' ? doc.product.trim() : '';
  const version = typeof doc.version === 'string' ? doc.version.trim() : '';
  if (!product || !version || !Array.isArray(doc.files)) {
    warn(`R2 ${where}: missing product, version, or files`);
    return null;
  }
  const tag = typeof doc.tag === 'string' && doc.tag.trim() ? doc.tag.trim() : `${product}-v${version}`;
  const channel = path.startsWith('channels/') ? path.split('/')[1] : typeof doc.channel === 'string' ? doc.channel : null;
  const assets = [];
  for (const f of doc.files) {
    const name = typeof f?.name === 'string' ? f.name.trim() : '';
    const hash = typeof f?.sha256 === 'string' ? f.sha256.trim().toLowerCase() : '';
    const urlStr = typeof f?.url === 'string' ? f.url.trim() : '';
    if (!name || !SAFE_NAME.test(name) || !SHA.test(hash) || !urlStr) {
      warn(`R2 ${where}: skipping invalid file entry ${name || '(unnamed)'}`);
      continue;
    }
    const url = releaseUrl(urlStr, base);
    if (!url) {
      warn(`R2 ${where}: refusing file url outside R2 releases prefix for ${name}`);
      continue;
    }
    assets.push({
      name,
      url,
      digest: `sha256:${hash}`,
      size: Number.isInteger(f.sizeBytes) && f.sizeBytes >= 0 ? f.sizeBytes : null,
      state: 'uploaded',
      source: 'r2',
      channel,
    });
  }
  return {
    id: product,
    version,
    tag,
    source: 'r2',
    channel,
    assets,
  };
}

/**
 * Fetches all discoverable R2 channel manifests, deduplicated by release tag.
 * A release that is on both channels counts as stable.
 */
export async function fetchR2Releases(fetchImpl, { baseUrl, extraManifests = [], warn = () => {} }) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return [];
  const paths = await listR2ManifestPaths(fetchImpl, { baseUrl: base, extraManifests, warn });
  const byTag = new Map();
  for (const relPath of paths) {
    try {
      const res = await fetchImpl(`${base}/${relPath}`, { cache: 'no-cache', redirect: 'error' });
      if (res.status === 404) continue;
      if (!res.ok) {
        warn(`R2 ${relPath}: HTTP ${res.status}`);
        continue;
      }
      const rel = parseR2Manifest(await res.json(), base, { warn, path: relPath });
      if (rel && (!byTag.has(rel.tag) || (rel.channel === 'stable' && byTag.get(rel.tag).channel !== 'stable'))) byTag.set(rel.tag, rel);
    } catch (e) {
      warn(`R2 ${relPath}: ${e.message}`);
    }
  }
  return [...byTag.values()];
}

/** Downloads one file from R2 and verifies its manifest SHA-256 (fail closed). */
export async function downloadR2File(fetchImpl, asset, { baseUrl = DEFAULT_R2_BASE } = {}) {
  const digest = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest || '')?.[1];
  if (!digest) throw new Error(`${asset?.name || 'file'}: missing manifest SHA-256`);
  const url = releaseUrl(asset.url, normalizeBaseUrl(baseUrl));
  if (!url) throw new Error(`${asset.name}: file URL outside R2 releases prefix`);
  const res = await fetchImpl(url, { headers: { accept: 'application/octet-stream' }, redirect: 'error' });
  if (!res.ok) throw new Error(`${asset.name}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha256(bytes) !== digest) throw new Error(`${asset.name}: download does not match the manifest SHA-256`);
  return bytes;
}

/** Combines R2 releases with GitHub releases, deduplicating by tag (R2 wins). */
export function mergeReleases(r2Releases = [], ghReleases = []) {
  const seen = new Set();
  const out = [];
  for (const rel of r2Releases) {
    if (!rel?.tag || seen.has(rel.tag)) continue;
    seen.add(rel.tag);
    out.push(rel);
  }
  for (const rel of ghReleases) {
    const tag = rel?.tag_name ?? rel?.tag;
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(rel);
  }
  return out;
}
