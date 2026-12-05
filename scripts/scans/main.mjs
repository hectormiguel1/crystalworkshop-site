#!/usr/bin/env node
// Virus scans of the published downloads (R2 manifests and GitHub releases),
// run by the public repository's scans workflow:
//   R2_BASE_URL=https://releases.crystalworkshop.dev \
//   GITHUB_TOKEN=… GITHUB_REPOSITORY=OWNER/REPO VT_API_KEY=… METADEFENDER_API_KEY=… \
//   KASPERSKY_OPENTIP_KEY=… HYBRID_ANALYSIS_KEY=… TRIAGE_API_KEY=… \
//     node scripts/scans/main.mjs public/api/scans.json
//
// Pass --dry-run (or SCAN_DRY_RUN=1) to collect and SHA-256 verify all targets
// without calling any scanner API or writing the output file.
// A missing API key skips that service ("not configured"). Normal runs always
// exit 0: on failure they keep the existing file and print a warning.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { APPS, downloadAsset, latestReleases, listReleases, scannableAssets, targetsOf } from './collect.mjs';
import { hybridAnalysis } from './hybridanalysis.mjs';
import { kaspersky } from './kaspersky.mjs';
import { metaDefender } from './metadefender.mjs';
import { SCANNERS, SCHEMA, validateScans } from './model.mjs';
import { downloadR2File, fetchR2Releases, mergeReleases, normalizeBaseUrl, parseManifestList } from './r2.mjs';
import { flaggedEntries, runScans, scanSummary } from './run.mjs';
import { triage } from './triage.mjs';
import { virusTotal } from './virustotal.mjs';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run') || process.env.SCAN_DRY_RUN === '1';
const outArg = args.find((a) => !a.startsWith('--'));
const out = path.resolve(outArg || 'public/api/scans.json');
const repo = process.env.GITHUB_REPOSITORY;
const hasRepo = Boolean(repo && /^[\w.-]+\/[\w.-]+$/.test(repo));
const token = process.env.GITHUB_TOKEN;
const api = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const r2Base = normalizeBaseUrl(process.env.R2_BASE_URL || process.env.R2_PUBLIC_URL || '');
const mode = process.env.SCAN_MODE === 'incremental' ? 'incremental' : 'full';
const log = (m) => console.log(m);
const warn = (m) => console.log(`::warning::${m}`);

function readPrevious() {
  try {
    return existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null;
  } catch {
    return null;
  }
}

async function main() {
  if (!r2Base && !hasRepo) {
    warn('neither R2_BASE_URL nor GITHUB_REPOSITORY is set: nothing scanned');
    return;
  }

  let r2Releases = [];
  if (r2Base) {
    const extraManifests = parseManifestList(process.env.R2_MANIFESTS, r2Base, warn);
    r2Releases = await fetchR2Releases(fetch, { baseUrl: r2Base, extraManifests, warn });
    log(`R2 (${r2Base}): ${r2Releases.length} release(s)`);
  }

  let ghReleases = [];
  if (hasRepo) {
    try {
      ghReleases = latestReleases(await listReleases(fetch, { repo, token, api }));
      log(`GitHub (${repo}): ${ghReleases.length} latest release(s)`);
    } catch (e) {
      warn(`GitHub releases: ${e.message}`);
    }
  }

  const releases = mergeReleases(r2Releases, ghReleases);
  const rank = (id) => (APPS.includes(id) ? APPS.indexOf(id) : APPS.length);
  releases.sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id) || b.version.localeCompare(a.version));

  const targets = [];
  const seenIds = new Set();
  for (const rel of releases) {
    for (const asset of scannableAssets(rel)) {
      try {
        const bytes = asset.source === 'r2' ? await downloadR2File(fetch, asset, { baseUrl: r2Base }) : await downloadAsset(fetch, asset, { token });
        const found = targetsOf(rel, asset.name, bytes);
        let added = 0;
        for (const t of found) {
          if (seenIds.has(t.id)) continue;
          seenIds.add(t.id);
          targets.push(t);
          added++;
        }
        log(`${rel.tag} [${rel.source || 'github'}]: ${asset.name} (${Math.max(0, added - 1)} files inside)`);
      } catch (e) {
        warn(`${rel.tag}: ${e.message}`);
      }
    }
  }

  if (!targets.length) {
    warn('no release files found: scans file left as it was');
    return;
  }

  if (dryRun) {
    const stamp = new Date().toISOString();
    const preview = {
      schema: SCHEMA,
      generated: stamp,
      scanners: Object.fromEntries(SCANNERS.map((s) => [s, 'not configured'])),
      files: targets.map(({ read, ...t }) => ({
        ...t,
        scanned_at: stamp,
        scans: Object.fromEntries(SCANNERS.map((s) => [s, { status: 'not configured' }])),
      })),
    };
    const problems = validateScans(preview);
    const unique = new Set(targets.map((t) => t.sha256)).size;
    for (const t of targets) {
      log(`  ${t.product} ${t.version} | ${t.name}${t.container ? ` (in ${t.container})` : ''} | ${t.size} B | ${t.sha256.slice(0, 12)}`);
    }
    if (problems.length) {
      console.error(`dry-run schema error: ${problems.slice(0, 5).join('; ')}`);
      process.exitCode = 1;
      return;
    }
    log(`dry-run: ${targets.length} targets (${unique} unique SHA-256) validated, nothing uploaded or written`);
    return;
  }

  const env = process.env;
  const scanners = [
    virusTotal({ apiKey: env.VT_API_KEY }),
    metaDefender({ apiKey: env.METADEFENDER_API_KEY }),
    kaspersky({ apiKey: env.KASPERSKY_OPENTIP_KEY }),
    hybridAnalysis({ apiKey: env.HYBRID_ANALYSIS_KEY }),
    triage({ apiKey: env.TRIAGE_API_KEY }),
  ];
  for (const s of scanners) if (!s.configured) console.log(`::notice::${s.name}: no API key secret, skipped (recorded as "not configured")`);

  const doc = await runScans({ targets, scanners, previous: readPrevious(), incremental: mode === 'incremental', log });
  const problems = validateScans(doc);
  if (problems.length) {
    warn(`scan results do not match the schema, not written: ${problems.slice(0, 5).join('; ')}`);
    return;
  }
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  const count = (st) => doc.files.reduce((n, f) => n + Object.values(f.scans).filter((s) => s.status === st).length, 0);
  log(`scans (${mode}): ${doc.files.length} files, ${count('ok')} results, ${count('pending')} pending, ${count('error')} errors -> ${out}`);
  for (const f of flaggedEntries(doc)) {
    warn(`${f.file} (${f.product} ${f.version}) flagged by ${f.scannerName}: ${f.verdict}${f.heuristicOnly ? ' (heuristic only)' : ''}`);
  }
  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${scanSummary(doc, { mode })}\n`);
  }
}

main().catch((e) => warn(`scans failed: ${e.message}`));
