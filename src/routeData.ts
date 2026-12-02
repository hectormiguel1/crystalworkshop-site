// Starlight route middleware (astro.config.mjs routeMiddleware). The sidebar
// links of a mod made for several games open its page with the game
// preselected (/mods/pain-your-way/#game-lr, from scripts/lib/modpage.mjs).
// Starlight adds the trailing slash of every link after the #fragment too;
// this takes it off again, in the sidebar and in the previous / next links.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

type Entry = { type: string; href?: string; entries?: Entry[] };
const fix = (href: string) => href.replace(/(#[^/#]+)\/$/, '$1');

function walk(entries: Entry[]) {
  for (const e of entries) {
    if (e.type === 'link' && e.href) e.href = fix(e.href);
    if (e.entries) walk(e.entries);
  }
}

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  walk(route.sidebar as Entry[]);
  if (route.pagination.prev) route.pagination.prev.href = fix(route.pagination.prev.href);
  if (route.pagination.next) route.pagination.next.href = fix(route.pagination.next.href);
});
