// The screenshots on the home page and the CrystalWorkshop overview: what each
// tab shows, its caption and its description for screen readers. `name` is the
// picture shown, `full` the larger picture the link opens (default: `name`).
// Files: src/assets/shots/<name>.webp (see src/lib/shots.ts).

export type App = 'pulsedepot' | 'crystalworkshop' | 'crux' | 'game';
export type Game = 'xiii' | 'xiii2' | 'lr';

export interface ShotProps {
  name: string;
  full?: string;
  alt: string;
  caption: string;
  app: App;
  game?: Game;
  eager?: boolean;
}

export interface TourTab {
  label: string;
  shot: ShotProps;
}

export interface Tour {
  /** Unique on the page: the radio group name and the tab ids. */
  id: string;
  /** Accessible name of the tab group. */
  label: string;
  /** Optional app name shown at the start of the tab bar. */
  title?: { text: string; app: App };
  /** At most 8 tabs (media.css has rules for 8). */
  tabs: TourTab[];
}

export interface Tile {
  title: string;
  /** Guide page, relative to the site base, with a trailing slash. */
  href: string;
  name: string;
  full: string;
  alt: string;
  caption: string;
  /** part: what is partial for that game (shown dashed, text in the tooltip). */
  games: { id: Game; part?: string }[];
}

export const heroTour: Tour = {
  id: 'home-pd',
  label: 'PulseDepot screens',
  title: { text: 'PulseDepot', app: 'pulsedepot' },
  tabs: [
    {
      label: 'Mod library',
      shot: {
        name: 'pulsedepot/library',
        alt: 'PulseDepot mod library for FINAL FANTASY XIII: five mods in load order with version, status and order arrows, and the selected package with its native-code notice.',
        caption: 'Enable, disable and order mods. Later mods win, and native code is always flagged.',
        app: 'pulsedepot',
        game: 'xiii',
        eager: true,
      },
    },
    {
      label: 'Load order',
      shot: {
        name: 'pulsedepot/order',
        alt: 'PulseDepot mod library with six mods: an example package in place five and Paradigm Tuning switched off.',
        caption: 'Move a mod up or down, or switch it off. Nothing changes until you review and apply.',
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'Updates',
      shot: {
        name: 'pulsedepot/update',
        alt: 'PulseDepot mod library with six installed mods; the example package is marked Update, from installed 1.0.0 to 1.1.0, with its changelog.',
        caption: 'A newer version of an installed mod is marked Update, with what changed since yours.',
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'Mod settings',
      shot: {
        name: 'pulsedepot/mod-settings',
        alt: "PulseDepot mod settings page for one mod, with the target save chosen and the mod's options ready to apply with the game closed.",
        caption: "A mod's gear opens its settings: pick a save, New games, or every save, then Apply settings.",
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'Presets',
      shot: {
        name: 'pulsedepot/presets',
        alt: 'PulseDepot presets for a mod: saved presets and presets shipped by the mod, with Import, Paste and Export.',
        caption: 'Save a favourite combination as a preset, import .preset files, or export one to share.',
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'Preferences',
      shot: {
        name: 'pulsedepot/preferences-advanced',
        full: 'pulsedepot/preferences-advanced-full',
        alt: 'PulseDepot Advanced preferences: JDK folder with Detect, largest package, Crux folder and game folders, each showing where its value comes from.',
        caption: 'Advanced preferences: JDK folder, largest package, Crux folder and game folders, each with its source.',
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'Crux settings',
      shot: {
        name: 'pulsedepot/crux-settings',
        full: 'pulsedepot/crux-settings-full',
        alt: "PulseDepot Crux settings for one game, including Log detail and Log the game engine's debug text.",
        caption: "Crux settings per game, including Log detail and the game engine's debug text.",
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'XIII-2',
      shot: {
        name: 'pulsedepot/xiii2',
        alt: 'PulseDepot with the XIII-2 tab open: three FINAL FANTASY XIII-2 mods in their own list.',
        caption: 'Each game has its own folder, mod list and launch options.',
        app: 'pulsedepot',
        game: 'xiii2',
      },
    },
  ],
};

export const cwTour: Tour = {
  id: 'home-cw',
  label: 'CrystalWorkshop editors',
  title: { text: 'CrystalWorkshop', app: 'crystalworkshop' },
  tabs: [
    {
      label: 'Models',
      shot: {
        name: 'crystalworkshop/model',
        full: 'crystalworkshop/model-full',
        alt: "CrystalWorkshop model viewer: Lightning's character model rendered with the game's own shaders, beside the list of its meshes with material, vertex and triangle counts.",
        caption: "Models render with the game's own shaders. Inspect meshes, materials, textures, skeleton and motions, and round-trip through glTF.",
        app: 'crystalworkshop',
        game: 'xiii',
      },
    },
    {
      label: 'Item sheet',
      shot: {
        name: 'crystalworkshop/sheet',
        full: 'crystalworkshop/sheet-full',
        alt: 'CrystalWorkshop item sheet of FINAL FANTASY XIII: a typed grid of records with name and help text labels, shop buy and sell prices, menu icon and item kind.',
        caption: 'Sheets: typed columns for every record, with a field inspector and documentation for each field.',
        app: 'crystalworkshop',
        game: 'xiii',
      },
    },
    {
      label: 'SQL, before and after',
      shot: {
        name: 'crystalworkshop/query',
        full: 'crystalworkshop/query-full',
        alt: "CrystalWorkshop query drawer: update item set buy_price = 600 where id = 'acc_000_000', applied to one row, buy_price 500 to 600.",
        caption: 'One SQL statement changes a price. Run it as a dry run first; the result lists the record, the field and the value before and after.',
        app: 'crystalworkshop',
        game: 'xiii',
      },
    },
  ],
};

export const reviewTour: Tour = {
  id: 'home-review',
  label: 'PulseDepot review',
  title: { text: 'PulseDepot', app: 'pulsedepot' },
  tabs: [
    {
      label: 'Review changes',
      shot: {
        name: 'pulsedepot/review',
        full: 'pulsedepot/review-full',
        alt: 'PulseDepot Review changes: 5 mod changes, 1 Crux setting, 1 installation update, a note that Apply installs Crux, and the list of mod operations.',
        caption: 'Mods, Crux settings and install steps share one review. Nothing is written before Apply.',
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'Conflicts',
      shot: {
        name: 'pulsedepot/conflict',
        full: 'pulsedepot/conflict-full',
        alt: 'PulseDepot Review changes with a Shared files section: in the item data table, it_potion from Example Price Tweaks overrides Example Package.',
        caption: 'Two mods change the same record: the one that loads last wins, and the review says so.',
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
  ],
};

export const ingameTour: Tour = {
  id: 'home-game',
  label: 'In game',
  title: { text: 'In game', app: 'game' },
  tabs: [
    {
      label: 'Paradigm Deck',
      shot: {
        name: 'ingame/paradigm-deck',
        full: 'ingame/paradigm-deck-full',
        alt: 'FINAL FANTASY XIII Paradigm Deck: Lightning and Snow, with the paradigms Aggression, Aggression-X and Aggression-W.',
        caption: 'Paradigm Tuning adds Cross (-X) and Wide (-W) versions of every paradigm.',
        app: 'game',
        game: 'xiii',
      },
    },
    {
      label: 'Mod Settings',
      shot: {
        name: 'ingame/pain-your-way-categories',
        full: 'ingame/pain-your-way-categories-full',
        alt: 'FINAL FANTASY XIII settings menu listing the Pain Your Way categories: General, Enemy stats, Party-average minimums and Battle rules.',
        caption: "Every mod's options in the game's own menu, kept for each save slot by Crux.",
        app: 'game',
        game: 'xiii',
      },
    },
  ],
};

const all: Tile['games'] = [{ id: 'xiii' }, { id: 'xiii2' }, { id: 'lr' }];

export const editorTiles: Tile[] = [
  {
    title: 'Sheets and SQL',
    href: 'crystalworkshop/db-edit/',
    name: 'crystalworkshop/tile-query',
    full: 'crystalworkshop/query-full',
    alt: 'Query drawer: an update of buy_price to 600, applied to one row, 500 to 600.',
    caption: 'Typed sheets, or SQL with a dry run first.',
    games: all,
  },
  {
    title: 'Text (ZTR)',
    href: 'crystalworkshop/ztr-text-edit/',
    name: 'crystalworkshop/tile-text',
    full: 'crystalworkshop/text-full',
    alt: 'Text list: system, book, game, mission and review files with their area and locales.',
    caption: 'Every locale side by side, with a tag palette.',
    games: all,
  },
  {
    title: 'VFX',
    href: 'crystalworkshop/vfx-edit/',
    name: 'crystalworkshop/tile-vfx',
    full: 'crystalworkshop/vfx-full',
    alt: 'Effect timeline with Unit 0 and Unit 1 over 60 frames, lifetime and loop fields, and the key editor.',
    caption: 'Effect tree, unit timeline, keys and playback.',
    games: [{ id: 'xiii' }, { id: 'xiii2', part: 'fields are read-only' }, { id: 'lr', part: 'fields are read-only' }],
  },
  {
    title: 'Crystarium',
    href: 'crystalworkshop/crystarium-edit/',
    name: 'crystalworkshop/tile-crystarium',
    full: 'crystalworkshop/crystarium-full',
    alt: "Crystarium editor: nodes and rings of Lightning's Crystarium drawn in 3D.",
    caption: 'Nodes, stages and roles in 3D, checked as you edit.',
    games: [{ id: 'xiii' }],
  },
  {
    title: 'Shard export',
    href: 'crystalworkshop/mod-export/',
    name: 'crystalworkshop/tile-export',
    full: 'crystalworkshop/export-full',
    alt: 'Build shard dialog at Package details: the version, author and game of the mod, an optional image and the output file.',
    caption: 'One portable .cws file with its details and changelog.',
    games: [{ id: 'xiii' }, { id: 'xiii2', part: 'export asks first' }, { id: 'lr', part: 'export asks first' }],
  },
];
