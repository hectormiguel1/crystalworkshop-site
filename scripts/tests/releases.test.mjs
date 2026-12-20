import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { modGroup } from '../lib/modpage.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
const releases = read('src/data/releases.json');
const changelog = read('src/data/changelog.json');
const config = read('site.config.json');
const SHA = /^[0-9a-f]{64}$/;

test('R2 downloads: every platform url is on the R2 origin, in the bundle version folder, and names its file', () => {
  assert.equal(config.r2PublicUrl, 'https://releases.crystalworkshop.dev');
  for (const p of releases.products.filter((p) => p.platforms.windows.url || p.platforms.linux.url)) {
    const bundle = p.bundledWith ? releases.products.find((b) => b.id === p.bundledWith) : p;
    for (const os of ['windows', 'linux']) {
      const pf = p.platforms[os];
      for (const f of [pf, ...(pf.alternates || [])]) {
        assert.equal(f.url, `${config.r2PublicUrl}/releases/${bundle.id}/${bundle.version}/${encodeURIComponent(f.file)}`, f.file);
        assert.match(f.sha256, SHA, f.file);
        assert.ok(Number.isInteger(f.bytes) && f.bytes > 0, f.file);
      }
    }
  }
});

test('PulseDepot 0.3.1-beta ships the verified R2 files, with the Linux AppImage next to the zip', () => {
  const pd = releases.products.find((p) => p.id === 'pulsedepot');
  assert.equal(pd.version, '0.3.1-beta');
  assert.equal(pd.tag, 'pulsedepot-v0.3.1-beta');
  assert.equal(pd.platforms.windows.sha256, 'e38c01015697c1925e1102cd7cfb78af974fe0f966d88b9323660a630f97289d');
  assert.equal(pd.platforms.linux.sha256, '1f6a035e23905c55e03a88277050c1d47fc6b730f76904c0ea968c1db242756a');
  assert.equal(pd.platforms.windows.alternates, undefined);
  assert.deepEqual(pd.platforms.linux.alternates.map((a) => [a.file, a.label, a.bytes, a.sha256]), [
    ['pulsedepot-0.3.1-beta-linux-x86_64.AppImage', 'AppImage', 18749944, '8217173e7400e877b95f257467d6d4527d175fdcf3248b9b60a4979accf82698'],
  ]);
  assert.ok(!pd.knownIssues.some((s) => /AppImage/i.test(s)));
  const crux = releases.products.find((p) => p.id === 'crux');
  assert.equal(crux.version, '0.2.6-beta');
  assert.equal(crux.tag, pd.tag);
  assert.deepEqual(crux.platforms.windows.sha256, pd.platforms.windows.sha256);
  assert.deepEqual(crux.builds.map((b) => [b.file, b.sha256]), [
    ['Crux.dll', '9346be3f7e35d35ad2bf9174892b0bbb5ac6fbd237817a00137988d47a9097ee'],
    ['version.dll', 'e691507dc5219c12c76798b899e33c1873b1fa79a234c42af59c536276927055'],
  ]);
});

test('CrystalWorkshop 0.2.2-alpha ships the verified R2 files, with the Linux AppImage next to the zip', () => {
  const cw = releases.products.find((p) => p.id === 'crystalworkshop');
  assert.equal(cw.version, '0.2.2-alpha');
  assert.equal(cw.tag, 'crystalworkshop-v0.2.2-alpha');
  assert.equal(cw.platforms.windows.sha256, '68be5c4561a59932a024be2b8e0c82f02828a6a1fd76ac5488156b1597689b2d');
  assert.equal(cw.platforms.linux.sha256, 'de13d3b7b7bf54fdc278ec8da7c9da6bc09767156a00a8a4a2c8e880459b0282');
  assert.equal(cw.platforms.windows.alternates, undefined);
  assert.deepEqual(cw.platforms.linux.alternates.map((a) => [a.file, a.label, a.bytes, a.sha256]), [
    ['crystalworkshop-0.2.2-alpha-linux-x86_64.AppImage', 'AppImage', 69483000, '428423d9641dbfcdd0e3d3bd912a5ee7d54abf1f8acfbfc6b2fd2a27844916f4'],
  ]);
  assert.ok(!cw.knownIssues.some((s) => /AppImage/i.test(s)));
});

test('mod downloads with an R2 url: it sits in the mod’s version folder (shared by all its games) and names its file; a mod has it for both systems or neither', () => {
  for (const i of releases.mods.filter((m) => m.platforms.windows.url || m.platforms.linux.url)) {
    for (const os of ['windows', 'linux']) {
      const pf = i.platforms[os];
      assert.equal(pf.url, `${config.r2PublicUrl}/releases/${modGroup(i.id, i.games)}/${i.version}/${encodeURIComponent(pf.file)}`, pf.file);
      assert.match(pf.sha256, SHA, pf.file);
      assert.ok(Number.isInteger(pf.bytes) && pf.bytes > 0, pf.file);
    }
  }
});

test('the changelog lists every CrystalWorkshop, PulseDepot and Crux release since 0.2.0, newest first', () => {
  const versions = (id) => changelog.filter((e) => e.product === id).map((e) => e.version);
  assert.deepEqual(versions('crystalworkshop'), ['0.2.2-alpha', '0.2.1-alpha', '0.2.0-alpha', '0.1.0-alpha']);
  assert.deepEqual(versions('pulsedepot'), ['0.3.1-beta', '0.3.0-beta', '0.2.1-beta', '0.2.0-beta', '0.1.0-beta']);
  assert.deepEqual(versions('crux'), ['0.2.6-beta', '0.2.5-beta', '0.2.2-beta', '0.2.1-beta', '0.2.0-beta']);
  assert.equal(new Set(changelog.map((e) => e.id)).size, changelog.length);
  for (const e of changelog.filter((e) => ['crystalworkshop', 'pulsedepot', 'crux'].includes(e.product))) assert.ok(e.items.length > 0, e.id);
});

test('each app card changelog matches the changelog page entries', () => {
  for (const p of releases.products.filter((p) => ['crystalworkshop', 'pulsedepot', 'crux'].includes(p.id))) {
    for (const c of p.changelog.filter((c) => c.items)) {
      const e = changelog.find((x) => x.id === `${p.id}-${c.version}`);
      assert.ok(e, `${p.id} ${c.version}`);
      assert.deepEqual(e.items, c.items, `${p.id} ${c.version}`);
    }
  }
});
