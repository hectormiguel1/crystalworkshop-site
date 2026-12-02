// Screenshot galleries and tours of the inner pages: "From an edit to a shard"
// on the CrystalWorkshop overview (CwFlow.astro) and the PulseDepot tour on its
// overview (PdTour.astro). Pictures: src/assets/shots/<name>.webp (see
// src/lib/shots.ts); replace a file with one of the same name to change a picture.
import type { ImageMetadata } from 'astro';
import { heroTour, reviewTour, type App, type Game, type Tour } from './tours';

/** One picture of a Gallery (components/Gallery.astro). */
export interface GalleryItem {
  /** The picture on the stage. */
  src: ImageMetadata;
  /** URL the picture links to (default: the stage picture). */
  full?: string;
  /** URL of the thumbnail in the numbered strip (default: the stage picture). */
  thumb?: string;
  /** Short name in the numbered strip. */
  label: string;
  alt: string;
  caption: string;
}

export interface FlowStep {
  label: string;
  /** Picture name, e.g. "crystalworkshop/flow-query". */
  name: string;
  alt: string;
  caption: string;
}

export interface Flow {
  /** Unique on the page: the radio group name and the input ids. */
  id: string;
  /** Accessible name of the gallery. */
  label: string;
  app: App;
  game?: Game;
  steps: FlowStep[];
}

export const cwFlow: Flow = {
  id: 'cw-flow',
  label: 'From an edit to a shard',
  app: 'crystalworkshop',
  game: 'xiii',
  steps: [
    {
      label: 'Query',
      name: 'crystalworkshop/flow-query',
      alt: 'CrystalWorkshop query drawer: select * from item limit 20 as a dry run, listing 20 of 455 item records with name, help text, buy and sell price, menu icon and category.',
      caption: 'Open the data you want to change: a typed sheet, or a SQL query over the tables of the game.',
    },
    {
      label: 'Apply the edit',
      name: 'crystalworkshop/flow-apply',
      alt: "Query drawer after update item set buy_price = 600 where id = 'acc_000_000': applied to 1 row, buy_price 500 to 600.",
      caption: 'Apply the change. The result lists the record, the field and the value before and after.',
    },
    {
      label: 'Review changes',
      name: 'crystalworkshop/flow-changes',
      alt: 'Changes page: one changed file, db/resident/item.wdb, with the archive it is based on, where it is written and its size, and an Export this change button.',
      caption: 'Every changed file waits on the Changes page until you export it.',
    },
    {
      label: 'Export a shard',
      name: 'crystalworkshop/flow-export',
      alt: 'Build shard dialog at Package details: the changelog entry of this version, version 1.0.0, author CrystalWorkshop, game FINAL FANTASY XIII, an optional image and the output file.',
      caption: 'Describe the change, set the version, author and game, then export one .cws shard that players add in PulseDepot.',
    },
  ],
};

export const pdTour: Tour = {
  id: 'doc-pd',
  label: 'PulseDepot screens',
  title: { text: 'PulseDepot', app: 'pulsedepot' },
  tabs: [
    { label: 'Mod library', shot: heroTour.tabs[0].shot },
    { label: 'Load order', shot: heroTour.tabs[1].shot },
    { label: 'Review', shot: reviewTour.tabs[0].shot },
    { label: 'Conflicts', shot: reviewTour.tabs[1].shot },
    { label: 'Updates', shot: heroTour.tabs[2].shot },
    {
      label: 'Crux settings',
      shot: {
        name: 'pulsedepot/crux',
        alt: 'PulseDepot Crux settings for FINAL FANTASY XIII: Show Crux console and Raised script capacity switched on and Log output set to Console only, each marked Edited, beside the installed Crux version and how the changes are saved to Crux.ini.',
        caption: "Change Crux's own settings for each game. Edits wait for Review and Apply, and the game needs a restart afterwards.",
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
    {
      label: 'Launcher',
      shot: {
        name: 'pulsedepot/launcher',
        alt: 'PulseDepot Game launcher for FINAL FANTASY XIII: the Steam executable, the Proton launch-option lines to copy for each Crux build, and launch options for resolution, shadows, MSAA, full screen, Japanese voices and swapped buttons.',
        caption: 'Start the game through Steam. On Linux, copy the one launch-option line your Crux build needs.',
        app: 'pulsedepot',
        game: 'xiii',
      },
    },
  ],
};
