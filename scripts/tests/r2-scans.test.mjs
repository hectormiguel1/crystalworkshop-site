import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { scannableAssets } from '../scans/collect.mjs';
import { limiter } from '../scans/http.mjs';
import { HA_LINUX, HA_WINDOWS, haEnvironment } from '../scans/hybridanalysis.mjs';
import { fileId, validateScans } from '../scans/model.mjs';
import {
  DEFAULT_R2_BASE,
  FALLBACK_MANIFESTS,
  downloadR2File,
  fetchR2Releases,
  listR2ManifestPaths,
  mergeReleases,
  normalizeBaseUrl,
  normalizeManifestPath,
  parseManifestList,
  parseR2Manifest,
} from '../scans/r2.mjs';
import { flaggedEntries, runScans, scanSummary } from '../scans/run.mjs';
import { virusTotal } from '../scans/virustotal.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const A = sha('a');
const B = sha('b');
const noSleep = async () => {};
const fast = () => limiter(0, { sleep: noSleep });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('normalizeBaseUrl and normalizeManifestPath reject unsafe URLs', () => {
  assert.equal(normalizeBaseUrl('https://releases.crystalworkshop.dev/'), DEFAULT_R2_BASE);
  assert.equal(normalizeBaseUrl('none'), null);
  assert.equal(normalizeBaseUrl('https://evil.test/?x=1'), null);
  assert.equal(normalizeBaseUrl('ftp://releases.crystalworkshop.dev'), null);

  assert.equal(normalizeManifestPath('channels/beta/pulsedepot.json', DEFAULT_R2_BASE), 'channels/beta/pulsedepot.json');
  assert.equal(
    normalizeManifestPath('https://releases.crystalworkshop.dev/channels/stable/loot-your-way.json', DEFAULT_R2_BASE),
    'channels/stable/loot-your-way.json',
  );
  assert.equal(normalizeManifestPath('releases/pulsedepot/0.3.0-beta/manifest.json', DEFAULT_R2_BASE), 'releases/pulsedepot/0.3.0-beta/manifest.json');
  assert.equal(
    normalizeManifestPath('https://releases.crystalworkshop.dev/releases/pulsedepot/0.3.1-beta/manifest.json', DEFAULT_R2_BASE),
    'releases/pulsedepot/0.3.1-beta/manifest.json',
  );
  for (const bad of [
    'channels/index.json',
    'channels/beta/index.json',
    'channels/beta/../secret.json',
    'https://other.example/channels/beta/pulsedepot.json',
    'releases/pulsedepot/0.3.0-beta/manifest.json?x=1',
    'releases/pulsedepot/0.3.0-beta/other.json',
    'releases/pulsedepot/manifest.json',
    'releases/pulsedepot/../crux/manifest.json',
    'releases/pulsedepot/0.3.0-beta/pulsedepot.zip',
    'https://other.example/releases/pulsedepot/0.3.0-beta/manifest.json',
    'channels/beta/pulsedepot.json?x=1',
    'channels/beta/pulsedepot.txt',
  ]) {
    assert.equal(normalizeManifestPath(bad, DEFAULT_R2_BASE), null, bad);
  }
});

test('parseManifestList handles JSON arrays, comma lists, null, and warns on bad items', () => {
  const warns = [];
  const w = (m) => warns.push(m);
  assert.deepEqual(parseManifestList('null', DEFAULT_R2_BASE, w), []);
  assert.deepEqual(parseManifestList('', DEFAULT_R2_BASE, w), []);
  assert.deepEqual(
    parseManifestList('["channels/beta/pulsedepot.json","https://evil.test/channels/beta/x.json"]', DEFAULT_R2_BASE, w),
    ['channels/beta/pulsedepot.json'],
  );
  assert.equal(warns.length, 1);
  assert.deepEqual(
    parseManifestList('channels/beta/b.json, channels/stable/a.json channels/beta/b.json', DEFAULT_R2_BASE, w),
    ['channels/beta/b.json', 'channels/stable/a.json'],
  );
});

test('listR2ManifestPaths reads channels/index.json, unions extras, and falls back on 404', async () => {
  const indexFetch = async (url) => {
    if (url === `${DEFAULT_R2_BASE}/channels/index.json`) {
      return json({ schemaVersion: 1, manifests: ['channels/beta/pulsedepot.json', 'channels/beta/index.json'] });
    }
    return json({}, 404);
  };
  const warns = [];
  const paths = await listR2ManifestPaths(indexFetch, {
    baseUrl: DEFAULT_R2_BASE,
    extraManifests: ['channels/stable/pulsedepot.json'],
    warn: (m) => warns.push(m),
  });
  assert.deepEqual(paths, ['channels/stable/pulsedepot.json', 'channels/beta/pulsedepot.json']);
  assert.equal(warns.length, 1);

  const missingWarns = [];
  const fallback = await listR2ManifestPaths(async () => json({}, 404), {
    baseUrl: DEFAULT_R2_BASE,
    extraManifests: ['channels/beta/loot-your-way.json'],
    warn: (m) => missingWarns.push(m),
  });
  for (const p of [...FALLBACK_MANIFESTS, 'channels/beta/loot-your-way.json']) assert.ok(fallback.includes(p), p);
  assert.match(missingWarns[0], /404/);
});

test('fetchR2Releases parses app and mod manifests, rejects foreign URLs, and dedupes tags', async () => {
  const pdManifest = {
    schemaVersion: 1,
    channel: 'beta',
    product: 'pulsedepot',
    version: '0.3.0-beta',
    tag: 'pulsedepot-v0.3.0-beta',
    sourceCommit: '0'.repeat(40),
    files: [
      { os: 'linux', arch: 'x86_64', format: 'appimage', name: 'pulsedepot-0.3.0-beta-linux-x86_64.AppImage', url: `${DEFAULT_R2_BASE}/releases/pulsedepot/0.3.0-beta/pulsedepot-0.3.0-beta-linux-x86_64.AppImage`, sizeBytes: 10, sha256: A },
      { os: 'windows', arch: 'x86_64', format: 'zip', name: 'pulsedepot-0.3.0-beta-windows-x86_64.zip', url: `${DEFAULT_R2_BASE}/releases/pulsedepot/0.3.0-beta/pulsedepot-0.3.0-beta-windows-x86_64.zip`, sizeBytes: 12, sha256: B },
      { os: 'windows', arch: 'x86_64', format: 'zip', name: 'evil.zip', url: 'https://evil.example/releases/pulsedepot/0.3.0-beta/evil.zip', sizeBytes: 12, sha256: B },
    ],
  };
  const modManifest = {
    schemaVersion: 1,
    channel: 'stable',
    product: 'loot-your-way',
    version: '0.3.0',
    tag: 'loot-your-way-v0.3.0',
    files: [{ format: 'cws', name: 'xiii-loot-your-way-0.3.0.cws', url: `${DEFAULT_R2_BASE}/releases/loot-your-way/0.3.0/xiii-loot-your-way-0.3.0.cws`, sizeBytes: 5, sha256: A }],
  };
  const routes = new Map([
    [`${DEFAULT_R2_BASE}/channels/index.json`, json({ schemaVersion: 1, manifests: ['channels/beta/pulsedepot.json', 'channels/stable/pulsedepot.json', 'channels/stable/loot-your-way.json'] })],
    [`${DEFAULT_R2_BASE}/channels/beta/pulsedepot.json`, json(pdManifest)],
    [`${DEFAULT_R2_BASE}/channels/stable/pulsedepot.json`, json({ ...pdManifest, channel: 'stable' })],
    [`${DEFAULT_R2_BASE}/channels/stable/loot-your-way.json`, json(modManifest)],
  ]);
  const warns = [];
  const rels = await fetchR2Releases(async (u) => routes.get(u) || json({}, 404), { baseUrl: DEFAULT_R2_BASE, warn: (m) => warns.push(m) });
  assert.deepEqual(rels.map((r) => r.tag), ['loot-your-way-v0.3.0', 'pulsedepot-v0.3.0-beta']);
  const pd = rels.find((r) => r.id === 'pulsedepot');
  assert.equal(pd.channel, 'stable');
  assert.deepEqual(scannableAssets(pd).map((a) => a.name), ['pulsedepot-0.3.0-beta-linux-x86_64.AppImage', 'pulsedepot-0.3.0-beta-windows-x86_64.zip']);
  assert.ok(warns.some((w) => w.includes('evil.zip')));
  assert.equal(parseR2Manifest({ schemaVersion: 2 }, DEFAULT_R2_BASE), null);
});

test('an exact releases/<product>/<version>/manifest.json is scanned next to the channel pointer, once per tag', async () => {
  const files = (v) => [{ os: 'windows', arch: 'x86_64', format: 'zip', name: `pulsedepot-${v}-windows-x86_64.zip`, url: `${DEFAULT_R2_BASE}/releases/pulsedepot/${v}/pulsedepot-${v}-windows-x86_64.zip`, sizeBytes: 12, sha256: B }];
  const manifest = (v) => ({ schemaVersion: 1, product: 'pulsedepot', version: v, tag: `pulsedepot-v${v}`, files: files(v) });
  const docs = {
    'channels/index.json': { schemaVersion: 1, manifests: ['channels/beta/pulsedepot.json'] },
    'channels/beta/pulsedepot.json': { ...manifest('0.3.1-beta'), channel: 'beta' },
    'releases/pulsedepot/0.3.0-beta/manifest.json': manifest('0.3.0-beta'),
    'releases/pulsedepot/0.3.1-beta/manifest.json': manifest('0.3.1-beta'),
  };
  const serve = async (u) => (docs[u.slice(DEFAULT_R2_BASE.length + 1)] ? json(docs[u.slice(DEFAULT_R2_BASE.length + 1)]) : json({}, 404));
  const warns = [];
  const rels = await fetchR2Releases(serve, {
    baseUrl: DEFAULT_R2_BASE,
    extraManifests: ['releases/pulsedepot/0.3.0-beta/manifest.json', 'releases/pulsedepot/0.3.1-beta/manifest.json', 'releases/../evil/manifest.json'],
    warn: (m) => warns.push(m),
  });
  assert.deepEqual(rels.map((r) => r.tag).sort(), ['pulsedepot-v0.3.0-beta', 'pulsedepot-v0.3.1-beta']);
  assert.equal(rels.find((r) => r.tag === 'pulsedepot-v0.3.1-beta').channel, 'beta');
  assert.equal(rels.find((r) => r.tag === 'pulsedepot-v0.3.0-beta').channel, null);
  assert.equal(warns.filter((w) => w.includes('invalid R2 manifest path')).length, 1);
  assert.deepEqual(await listR2ManifestPaths(serve, { baseUrl: DEFAULT_R2_BASE, extraManifests: ['releases/pulsedepot/0.3.0-beta/manifest.json'] }), [
    'channels/beta/pulsedepot.json',
    'releases/pulsedepot/0.3.0-beta/manifest.json',
  ]);
});

test('downloadR2File verifies SHA-256 fail-closed and sends no auth header', async () => {
  const seen = [];
  const okFetch = async (url, init) => {
    seen.push({ url, init });
    return new Response('a');
  };
  const buf = await downloadR2File(okFetch, { name: 'x.AppImage', url: `${DEFAULT_R2_BASE}/releases/p/1/x.AppImage`, digest: `sha256:${A}` });
  assert.equal(buf.toString(), 'a');
  assert.equal(seen[0].init.headers.authorization, undefined);
  await assert.rejects(downloadR2File(okFetch, { name: 'x.AppImage', url: `${DEFAULT_R2_BASE}/releases/p/1/x.AppImage`, digest: `sha256:${B}` }), /does not match/);
  await assert.rejects(downloadR2File(okFetch, { name: 'x.AppImage', url: `${DEFAULT_R2_BASE}/releases/p/1/x.AppImage` }), /missing manifest SHA-256/);
});

test('mergeReleases prefers R2 on matching tag and keeps distinct GitHub releases', () => {
  const merged = mergeReleases(
    [{ id: 'pulsedepot', version: '0.3.0-beta', tag: 'pulsedepot-v0.3.0-beta', source: 'r2', assets: [] }],
    [
      { id: 'pulsedepot', version: '0.3.0-beta', tag: 'pulsedepot-v0.3.0-beta', assets: [{ name: 'gh.zip' }] },
      { id: 'pulsedepot', version: '0.2.0-beta', tag: 'pulsedepot-v0.2.0-beta', assets: [] },
      { id: 'loot-your-way', version: '0.2.0', tag: 'loot-your-way-v0.2.0', assets: [] },
    ],
  );
  assert.deepEqual(merged.map((r) => [r.tag, r.source || 'gh']), [
    ['pulsedepot-v0.3.0-beta', 'r2'],
    ['pulsedepot-v0.2.0-beta', 'gh'],
    ['loot-your-way-v0.2.0', 'gh'],
  ]);
});

test('Hybrid Analysis routes AppImage to Linux sandbox', () => {
  assert.equal(haEnvironment('pulsedepot-0.3.0-beta-linux-x86_64.AppImage'), HA_LINUX);
  assert.equal(haEnvironment('pulsedepot'), HA_LINUX);
  assert.equal(haEnvironment('pulsedepot-0.3.0-beta-windows-x86_64.zip'), HA_WINDOWS);
});

test('incremental mode reuses fresh ok scans and scans new, stale, and errored files', async () => {
  const calls = [];
  const f = async (url) => {
    calls.push(url);
    if (url.endsWith('/behaviour_summary')) return json({ data: {} });
    return json({ data: { attributes: { last_analysis_date: 1760000000, last_analysis_stats: { malicious: 0, suspicious: 0, undetected: 50, harmless: 0, 'type-unsupported': 1 }, last_analysis_results: { E: { category: 'undetected' } } } } });
  };
  const t = (name, data) => ({ id: fileId(name), name, container: null, product: 'pulsedepot', version: '0.3.0-beta', release: 'pulsedepot-v0.3.0-beta', sha256: sha(data), size: data.length, read: () => Buffer.from(data) });
  const okScan = { status: 'ok', stats: { malicious: 0, suspicious: 0, undetected: 70, harmless: 0, 'type-unsupported': 2 }, flagged: [], scanned_at: '2026-12-01T00:00:00.000Z', url: `https://www.virustotal.com/gui/file/${A}` };
  const previous = {
    files: [
      { sha256: A, scans: { virustotal: okScan } },
      { sha256: B, scans: { virustotal: { ...okScan, stale: true, url: `https://www.virustotal.com/gui/file/${B}` } } },
    ],
  };
  const vt = virusTotal({ apiKey: 'K', fetch: f, limit: fast(), sleep: noSleep, api: 'https://vt' });
  const doc = await runScans({ targets: [t('cached.zip', 'a'), t('stale.zip', 'b'), t('new.AppImage', 'c')], scanners: [vt], previous, incremental: true, sleep: noSleep, now: () => new Date('2026-12-03T00:00:00Z') });
  assert.deepEqual(validateScans(doc), []);
  assert.ok(!calls.some((u) => u.includes(A)), 'fresh ok file is not re-queried');
  assert.ok(calls.some((u) => u.includes(B)), 'stale file is refreshed');
  assert.ok(calls.some((u) => u.includes(sha('c'))), 'new file is scanned');
  assert.equal(doc.files[0].scans.virustotal.stats.undetected, 70);
});

test('flaggedEntries and scanSummary separate non-heuristic and heuristic-only detections', () => {
  const doc = {
    schema: 1,
    generated: '2026-12-03T00:00:00.000Z',
    scanners: { virustotal: 'configured', kaspersky: 'configured' },
    files: [
      {
        id: 'pd-exe',
        name: 'pulsedepot.exe',
        container: 'pd.zip',
        product: 'pulsedepot',
        version: '0.3.0-beta',
        release: 'pulsedepot-v0.3.0-beta',
        sha256: A,
        size: 10,
        scanned_at: '2026-12-03T00:00:00.000Z',
        scans: {
          virustotal: { status: 'ok', stats: { malicious: 1, suspicious: 0, undetected: 69, harmless: 0, 'type-unsupported': 1 }, flagged: [{ engine: 'Microsoft', result: 'Trojan:Win32/Wacatac.C!ml', heuristic: true }], url: `https://www.virustotal.com/gui/file/${A}` },
          kaspersky: { status: 'ok', zone: 'Red', detections: [{ name: 'Trojan.Win32.Real' }], flagged: [{ engine: 'Kaspersky', result: 'Trojan.Win32.Real' }], url: `https://opentip.kaspersky.com/${A}/` },
        },
      },
    ],
  };
  const flagged = flaggedEntries(doc);
  assert.equal(flagged.length, 2);
  assert.equal(flagged.find((x) => x.scanner === 'virustotal').heuristicOnly, true);
  assert.equal(flagged.find((x) => x.scanner === 'kaspersky').heuristicOnly, false);
  const md = scanSummary(doc, { mode: 'incremental' });
  assert.match(md, /Virus scans \(incremental\)/);
  assert.match(md, /### Flagged \(non-heuristic\)/);
  assert.match(md, /### Flagged \(heuristic only\)/);
  assert.match(md, /pulsedepot\.exe.*inside `pd\.zip`/);
});
