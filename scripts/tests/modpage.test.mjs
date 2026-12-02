import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocks, buildGame, buildPath, buildsOf, mergeBodies, modGroup, modPagesOf, pageSummary, publicName, shortSummary } from '../lib/modpage.mjs';

const mods = [
  { id: 'pain-your-way', title: 'XIII — Pain Your Way', games: ['xiii'], docs: 'mods/pain-your-way' },
  { id: 'pain-your-way-lr', title: 'LIGHTNING RETURNS — Pain Your Way', games: ['lr'], docs: 'mods/pain-your-way' },
  { id: 'pain-your-way-xiii2', title: 'XIII-2 — Pain Your Way', games: ['xiii2'], docs: 'mods/pain-your-way' },
  { id: 'crystal-clear', title: 'Crystal Clear', games: ['xiii'], docs: 'mods/crystal-clear' },
];

test('modGroup: a game suffix that matches the release game is dropped', () => {
  assert.equal(modGroup('pain-your-way-lr', ['lr']), 'pain-your-way');
  assert.equal(modGroup('accessorize-xiii2', ['xiii2']), 'accessorize');
  assert.equal(modGroup('pain-your-way', ['xiii']), 'pain-your-way');
  assert.equal(modGroup('crystal-clear', ['xiii']), 'crystal-clear');
  assert.equal(modGroup('foo-lr', ['xiii2']), 'foo-lr');
  assert.equal(buildGame(['xiii', 'lr']), 'lr');
});

test('pages, builds in game order, public names and addresses', () => {
  assert.deepEqual(modPagesOf(mods).map((p) => [p.docs, p.builds.map((b) => b.id)]), [
    ['mods/pain-your-way', ['pain-your-way', 'pain-your-way-xiii2', 'pain-your-way-lr']],
    ['mods/crystal-clear', ['crystal-clear']],
  ]);
  assert.deepEqual(buildsOf(mods, 'mods/pain-your-way').map((b) => b.id), ['pain-your-way', 'pain-your-way-xiii2', 'pain-your-way-lr']);
  assert.equal(publicName(mods[1]), 'Pain Your Way');
  assert.equal(publicName(mods[3]), 'Crystal Clear');
  assert.equal(buildPath(mods, mods[0]), '/mods/pain-your-way/');
  assert.equal(buildPath(mods, mods[1]), '/mods/pain-your-way/#game-lr');
  assert.equal(buildPath(mods, mods[3]), '/mods/crystal-clear/');
});

test('blocks keep <Steps> and asides whole', () => {
  assert.deepEqual(blocks('a\nb\n\n<Steps>\n\n1. x\n\n</Steps>\n\n:::note\n\nn\n\n:::\n\nc'), ['a\nb', '<Steps>\n\n1. x\n\n</Steps>', ':::note\n\nn\n\n:::', 'c']);
});

test('mergeBodies: shared text once, differences in ForGame blocks', () => {
  const xiii = 'Intro XIII.\n\nShared.\n\n## Settings\n\nSame line.\n\nOnly XIII.\n\n## Screenshots\n\n<ModShots id="a" />';
  const lr = 'Intro LR.\n\nShared.\n\n## Settings\n\nSame line.';
  assert.equal(
    mergeBodies([
      { game: 'xiii', body: xiii },
      { game: 'lr', body: lr },
    ]),
    [
      '<ForGame game="xiii">\n\nIntro XIII.\n\n</ForGame>',
      '<ForGame game="lr">\n\nIntro LR.\n\n</ForGame>',
      'Shared.\n\n## Settings\n\nSame line.',
      '<ForGame game="xiii">\n\nOnly XIII.\n\n## Screenshots\n\n<ModShots id="a" />\n\n</ForGame>',
    ].join('\n\n'),
  );
  assert.equal(mergeBodies([{ game: 'xiii', body: '  One game.\n' }]), 'One game.');
});

test('shortSummary: whole sentences, at most 200 characters, never a closing colon', () => {
  assert.equal(shortSummary('Choose what FINAL FANTASY XIII (Steam) gives you after battles and from treasure:'), 'Choose what FINAL FANTASY XIII (Steam) gives you after battles and from treasure.');
  assert.equal(shortSummary('Pain Your Way makes the enemies tougher. When a battle starts, each enemy is made stronger:'), 'Pain Your Way makes the enemies tougher.');
  assert.equal(shortSummary(`${'A'.repeat(150)}. ${'B'.repeat(60)}.`), `${'A'.repeat(150)}.`);
  assert.equal(shortSummary('One. Two.'), 'One. Two.');
});

test('pageSummary: one game keeps its summary; several games get a game-neutral first sentence', () => {
  assert.equal(pageSummary([{ summary: 'Only XIII. Two.' }]), 'Only XIII. Two.');
  assert.equal(pageSummary([{ summary: 'Pain Your Way makes the enemies in FINAL FANTASY XIII (Steam) tougher.' }, { summary: 'x' }]), 'Pain Your Way makes the enemies in the game tougher.');
  assert.equal(pageSummary([{ summary: 'Adds more accessory slots to FINAL FANTASY XIII: up to seven per character.' }, { summary: 'x' }]), 'Adds more accessory slots to the game.');
  assert.equal(pageSummary([{ summary: 'Shrinks the HUD of FINAL FANTASY XIII, around the centre. Menus stay.' }, { summary: 'x' }]), 'Shrinks the HUD of the game.');
  assert.equal(pageSummary([{ summary: 'Choose what LIGHTNING RETURNS: FINAL FANTASY XIII gives you.' }, { summary: 'x' }]), 'Choose what the game gives you.');
});
