// @ts-check
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { buildPath, publicName } from './scripts/lib/modpage.mjs';

const config = JSON.parse(readFileSync(new URL('./site.config.json', import.meta.url), 'utf8'));
const releases = JSON.parse(readFileSync(new URL('./src/data/releases.json', import.meta.url), 'utf8'));
const placeholder = (v) => !v || /^\{\{.*\}\}$/.test(v);

// SITE_URL / BASE_PATH come from the Pages workflow (actions/configure-pages).
const site = process.env.SITE_URL || (placeholder(config.siteUrl) ? undefined : config.siteUrl);
const base = process.env.BASE_PATH || '/';
// Inside the private repository the build goes to ../dist/site; elsewhere ./dist.
const outDir = process.env.SITE_OUT_DIR || (existsSync(new URL('../xtask', import.meta.url)) ? '../dist/site' : './dist');

const group = (label, items, extra = {}) => ({ label, items, ...extra });
// Redirect targets are written as-is into the meta refresh, so they carry the base.
const to = (path) => `${base.replace(/\/$/, '')}${path}`;

// Earlier mod addresses and the release each one is now.
const RENAMED = {
  'drop-changes': 'loot-your-way',
  'drop-changes-xiii2': 'loot-your-way-xiii2',
  'drop-changes-lr': 'loot-your-way-lr',
  'hard-mode': 'pain-your-way',
  'hard-mode-xiii2': 'pain-your-way-xiii2',
  'hard-mode-lr': 'pain-your-way-lr',
  'xiii2-ui-scale': 'honey-i-shrunk-the-hud-xiii2',
  'xiii-ui-scale': 'honey-i-shrunk-the-hud',
  'ui-sharp': 'crystal-clear',
  'photo-mode': 'strike-a-pose',
  'accessory-expansion-xiii2': 'accessorize-xiii2',
};
const release = (id) => releases.mods.find((m) => m.id === id) ?? { id, docs: `mods/${id}`, games: [] };

// A screenshot written as "![alt](image)" alone in its paragraph gets its alt text as a caption bar
// (the same look as "![alt](image)" + "_caption_"); screenshots that already have a caption are left alone.
const captionFromAlt = () => (tree) => {
  const walk = (node) => {
    for (const child of node.children ?? []) walk(child);
    if (node.type !== 'element' || node.tagName !== 'p') return;
    const parts = node.children.filter((c) => c.type !== 'text' || c.value.trim());
    const alt = parts.length === 1 && parts[0].type === 'element' && parts[0].tagName === 'img' ? parts[0].properties?.alt : '';
    if (alt) node.children.push({ type: 'element', tagName: 'em', properties: {}, children: [{ type: 'text', value: String(alt) }] });
  };
  walk(tree);
};

export default defineConfig({
  site,
  markdown: { rehypePlugins: [captionFromAlt] },
  base,
  outDir,
  trailingSlash: 'always',
  telemetry: false,
  // Old addresses: the earlier mod names, and the per-game pages of a mod, which now share one
  // page per mod with the game preselected (#game-lr). Targets come from releases.json.
  redirects: {
    ...Object.fromEntries(Object.entries(RENAMED).map(([old, id]) => [`/mods/${old}/`, to(buildPath(releases.mods, release(id)))])),
    ...Object.fromEntries(releases.mods.filter((m) => m.docs !== `mods/${m.id}`).map((m) => [`/mods/${m.id}/`, to(buildPath(releases.mods, m))])),
  },
  integrations: [
    starlight({
      title: 'CrystalWorkshop',
      description: config.tagline,
      logo: { src: './src/assets/brand/crystalworkshop.png', alt: 'CrystalWorkshop' },
      favicon: '/favicon.ico',
      head: [
        { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: `${base.replace(/\/$/, '')}/favicon-32.png` } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${base.replace(/\/$/, '')}/apple-touch-icon.png` } },
        { tag: 'meta', attrs: { name: 'theme-color', content: '#151A25' } },
      ],
      customCss: [
        '@fontsource-variable/inter/index.css',
        '@fontsource/jetbrains-mono/400.css',
        '@fontsource/jetbrains-mono/700.css',
        './src/styles/theme.css',
        './src/styles/components.css',
        './src/styles/nav.css',
        './src/styles/media.css',
        './src/styles/home.css',
        './src/styles/pages.css',
        './src/styles/downloads.css',
        './src/styles/games.css',
      ],
      components: {
        Head: './src/components/overrides/Head.astro',
        Footer: './src/components/overrides/Footer.astro',
        PageTitle: './src/components/overrides/PageTitle.astro',
        SocialIcons: './src/components/overrides/SocialIcons.astro',
      },
      lastUpdated: false,
      credits: false,
      pagination: true,
      // Sidebar links with a #game fragment (src/routeData.ts).
      routeMiddleware: './src/routeData.ts',
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      sidebar: [
        group('Start here', [
          { label: 'Home', link: '/' },
          { label: 'Downloads', link: '/downloads/' },
          { label: 'Compatibility', link: '/compatibility/' },
          { label: 'Security and virus scans', link: '/security/' },
          { label: 'Changelog', link: '/changelog/' },
          { label: 'Roadmap', link: '/roadmap/' },
        ]),
        group('PulseDepot', [
          { label: 'Overview', link: '/pulsedepot/', badge: { text: 'Beta', variant: 'tip' } },
          { label: 'Install', link: '/pulsedepot/install/' },
          { label: '1. First setup', link: '/pulsedepot/first-setup/' },
          { label: '2. Install shard mods (.cws)', link: '/pulsedepot/install-shards/' },
          { label: '3. Install Nova Chrysalia mods (.ncmp)', link: '/pulsedepot/install-ncmp/' },
          { label: '4. Order, enable and resolve conflicts', link: '/pulsedepot/order-and-conflicts/' },
          { label: '5. Review and apply', link: '/pulsedepot/review-and-apply/' },
          { label: '6. Launch the game', link: '/pulsedepot/launch/' },
          { label: '7. Mod settings and presets', link: '/pulsedepot/mod-settings-and-presets/' },
          { label: '8. Update and remove mods', link: '/pulsedepot/update-and-remove/' },
          { label: '9. Uninstall', link: '/pulsedepot/uninstall/' },
          { label: 'Other tools', link: '/pulsedepot/other-tools/' },
          { label: 'Troubleshooting', link: '/pulsedepot/troubleshooting/' },
          { label: 'FAQ', link: '/pulsedepot/faq/' },
          { label: 'Complete guide (one page)', link: '/pulsedepot/reference/' },
        ], { collapsed: true }),
        group('CrystalWorkshop', [
          { label: 'Overview', link: '/crystalworkshop/', badge: { text: 'Alpha', variant: 'caution' } },
          { label: 'Feature status', link: '/crystalworkshop/feature-status/' },
          group('Getting started', [
            { label: 'Install', link: '/crystalworkshop/installing/' },
            { label: 'First run and game setup', link: '/crystalworkshop/first-run/' },
          ]),
          group('Build your first mod', [
            { label: 'The plan', link: '/crystalworkshop/first-mod/' },
            { label: '1. Create your project', link: '/crystalworkshop/first-mod/create-project/' },
            { label: '2. Make an edit', link: '/crystalworkshop/first-mod/make-an-edit/' },
            { label: '3. Review your changes', link: '/crystalworkshop/first-mod/review-changes/' },
            { label: '4. Export a .cws shard', link: '/crystalworkshop/first-mod/export-shard/' },
            { label: '5. Install and test it', link: '/crystalworkshop/first-mod/install-and-test/' },
          ]),
          group('Editing guides', [
            { label: 'Sheets and SQL (DB)', link: '/crystalworkshop/db-edit/' },
            { label: 'Text (ZTR)', link: '/crystalworkshop/ztr-text-edit/' },
            { label: 'Crystarium', link: '/crystalworkshop/crystarium-edit/' },
            { label: 'Models', link: '/crystalworkshop/model-edit/' },
            { label: 'VFX', link: '/crystalworkshop/vfx-edit/' },
            { label: 'Scenes (LYB)', link: '/crystalworkshop/scene-edit/' },
            { label: 'Scripts, actions and sound', link: '/crystalworkshop/scripts-actions-and-sound/' },
          ]),
          group('Share and automate', [
            { label: 'Mod export reference', link: '/crystalworkshop/mod-export/' },
            { label: 'AI clients (MCP)', link: '/crystalworkshop/mcp/' },
            { label: 'Native extensions (SDK)', link: '/sdk/' },
          ]),
          group('Reference', [
            { label: 'FAQ and troubleshooting', link: '/crystalworkshop/faq/' },
            { label: 'Glossary', link: '/crystalworkshop/glossary/' },
          ]),
        ], { collapsed: true }),
        group('Crux', [
          { label: 'What Crux is', link: '/crux/' },
          { label: 'Standalone or NovaFix addon', link: '/crux/hosts/' },
          { label: 'Mod Settings menu', link: '/mods/mod-settings/' },
          { label: 'Logs', link: '/crux/logs/' },
          { label: 'Uninstall', link: '/crux/uninstall/' },
          { label: 'FAQ', link: '/crux/faq/' },
        ], { collapsed: true }),
        group('Extension SDK', [
          { label: 'Overview', link: '/sdk/', badge: { text: 'Developers', variant: 'note' } },
          { label: '1. Set up a project', link: '/sdk/setup/' },
          { label: '2. Units and exports', link: '/sdk/units/' },
          { label: '3. Sites and hooks', link: '/sdk/sites-and-hooks/' },
          { label: '4. In-game settings', link: '/sdk/settings/' },
          { label: '5. Storage and per-save state', link: '/sdk/per-save/' },
          { label: '6. Logging', link: '/sdk/logging/' },
          { label: '7. Package a shard', link: '/sdk/packaging/' },
          { label: '8. Testing', link: '/sdk/testing/' },
          { label: '9. Main-menu entries', link: '/sdk/menus/' },
          { label: 'Walkthrough: hello-unit', link: '/sdk/hello-unit/' },
          { label: 'API reference', link: '/sdk/reference/' },
          { label: 'Source on GitHub', link: 'https://github.com/hectormiguel1/workshop-extension-sdk', attrs: { target: '_blank', rel: 'noopener' } },
        ], { collapsed: true }),
        // Mods by game: the group of the current page opens by itself. A mod made for several
        // games has one page; its entry under each game opens that page with the game chosen.
        group('Mods', [
          { label: 'All mods', link: '/mods/' },
          ...Object.values(releases.games).map((g) => {
            const mods = releases.mods.filter((m) => m.games.includes(g.id));
            const name = { xiii: 'FINAL FANTASY XIII', xiii2: 'FINAL FANTASY XIII-2', lr: 'LIGHTNING RETURNS' }[g.id] || g.name;
            return group(`${name} (${mods.length})`, mods.map((m) => ({ label: publicName(m), link: buildPath(releases.mods, m) })), { collapsed: true });
          }),
        ], { collapsed: false }),
        group('Legal', [
          { label: 'Licence', link: '/legal/' },
          { label: 'Mod permissions', link: '/legal/mod-permissions/' },
          { label: 'Third-party notices', link: '/legal/third-party/' },
          { label: 'Trademarks', link: '/legal/trademarks/' },
        ], { collapsed: true }),
      ],
    }),
  ],
});
