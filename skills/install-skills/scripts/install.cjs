#!/usr/bin/env node
// Pick skills from the library (its own skills + external-skills.json) and
// install them into a repository with the `skills` CLI. Humans and agents get
// the same numbered list and the same selection format.
//
//   node install.cjs [repo-path]                      interactive picker
//   node install.cjs --list                           print the numbered list
//   node install.cjs --pick "1 3 5-7 superpowers" [--global] [repo-path]
//   node install.cjs --pick all                       everything (packs whole)
//   add --dry-run to print the commands only; --self-test checks the logic
//
//   node <(curl -fsSL https://raw.githubusercontent.com/FurkanEdizkan/My-Skills/main/skills/install-skills/scripts/install.cjs)
//
// Node 18+, no dependencies (Node is needed for `npx skills` anyway).
// SKILLS_LIBRARY=owner/repo points it at another library with the same layout.
'use strict';
const { spawnSync } = require('node:child_process');
const readline = require('node:readline');

const LIBRARY = process.env.SKILLS_LIBRARY || 'FurkanEdizkan/My-Skills';
const RAW = `https://raw.githubusercontent.com/${LIBRARY}/main/`;
const API = `https://api.github.com/repos/${LIBRARY}/contents/skills`;
const AGENT = ['-a', 'claude-code'];

const isPack = (e) => Array.isArray(e.skills) && e.skills.length === 1 && e.skills[0] === '*';
const byCategory = (a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0);
const quote = (a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`);

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

async function loadCatalog() {
  const own = (await getJson(API))
    .filter((d) => d.type === 'dir')
    .map((d) => ({ name: d.name, category: 'my-skills', source: LIBRARY }));
  const external = (await getJson(RAW + 'external-skills.json')).skills;
  return own.concat([...external].sort(byCategory));
}

function formatList(catalog) {
  const out = [];
  let category;
  catalog.forEach((e, i) => {
    if (e.category !== category) out.push(`\n[${(category = e.category)}]`);
    const tag = isPack(e) ? ' (pack)' : e.source ? '' : ' (link only)';
    const d = e.description || '';
    out.push(`${String(i + 1).padStart(3)}. ${e.name}${tag}  ${d.length > 70 ? d.slice(0, 70) + '…' : d}`);
  });
  return out.join('\n');
}

// "1 3,5-7 superpowers" or "all" -> sorted zero-based indices.
function parseSelection(text, catalog) {
  const picked = new Set();
  for (const tok of text.trim().split(/[\s,]+/).filter(Boolean)) {
    if (tok === 'all') {
      catalog.forEach((_, i) => picked.add(i));
      continue;
    }
    const m = tok.match(/^(\d+)(?:-(\d+))?$/);
    if (m) {
      const lo = Number(m[1]);
      const hi = Number(m[2] || m[1]);
      if (!(lo >= 1 && lo <= hi && hi <= catalog.length)) throw new Error(`out of range 1-${catalog.length}: ${tok}`);
      for (let i = lo; i <= hi; i++) picked.add(i - 1);
      continue;
    }
    const i = catalog.findIndex((e) => e.name === tok);
    if (i < 0) throw new Error(`unknown skill: ${tok}`);
    picked.add(i);
  }
  return [...picked].sort((a, b) => a - b);
}

// One `npx skills add` per source; packs named in pickPacks open the CLI's own menu.
function buildCommands(chosen, pickPacks, scope) {
  const named = new Map();
  const menus = [];
  for (const e of chosen) {
    const flags = e.full_depth ? ['--full-depth'] : [];
    if (isPack(e) && pickPacks.has(e.name)) {
      menus.push(['npx', 'skills', 'add', e.source, ...flags, ...AGENT, ...scope]);
      continue;
    }
    const key = JSON.stringify([e.source, flags]);
    if (!named.has(key)) named.set(key, new Set());
    for (const n of e.skills || [e.name]) named.get(key).add(n);
  }
  const cmds = [...named].map(([key, names]) => {
    const [source, flags] = JSON.parse(key);
    const list = names.has('*') ? ['*'] : [...names].sort();
    return ['npx', 'skills', 'add', source, ...flags, ...list.flatMap((n) => ['--skill', n]), ...AGENT, '-y', ...scope];
  });
  return cmds.concat(menus);
}

function install(chosen, scope, pickPacks, dryRun, target) {
  const failed = [];
  for (const cmd of buildCommands(chosen.filter((e) => e.source), pickPacks, scope)) {
    console.log('\n$ ' + cmd.map(quote).join(' '));
    if (dryRun) continue;
    const res = spawnSync(cmd[0], cmd.slice(1), { stdio: 'inherit', cwd: target, shell: process.platform === 'win32' });
    if (res.status !== 0) failed.push(cmd[3]);
  }
  for (const e of chosen) {
    if (!e.source) console.log(`\n${e.name} is link-only: ${e.url}\n  ${e.notes || ''}`);
    else if (e.notes) console.log(`\n${e.name} needs: ${e.notes}`);
  }
  if (failed.length) console.log(`\nFailed sources: ${failed.join(', ')}`);
  console.log(`\nKeep them current with: npx skills update${scope.length ? ' -g' : ''}`);
  return failed.length ? 1 : 0;
}

async function interactive(catalog, target, dryRun) {
  const rl = readline.createInterface({ input: process.stdin });
  const lines = rl[Symbol.asyncIterator](); // buffers lines, so piped answers aren't lost
  const ask = async (q) => {
    process.stdout.write(q);
    const r = await lines.next();
    return r.done ? '' : r.value.trim();
  };
  let chosen;
  let scope;
  const pickPacks = new Set();
  try {
    console.log(formatList(catalog));
    for (;;) {
      try {
        const answer = await ask('\nPick numbers, ranges, names or "all" (e.g. 1 3 5-7; empty = quit): ');
        chosen = parseSelection(answer, catalog).map((i) => catalog[i]);
        break;
      } catch (err) {
        console.log(err.message);
      }
    }
    if (!chosen.length) return 0;
    scope = (await ask('Scope: [p]roject (default) or [g]lobal? ')).toLowerCase().startsWith('g') ? ['-g'] : [];
    for (const e of chosen) {
      if (e.source && isPack(e) && (await ask(`Install the whole '${e.name}' pack? [Y/n] `)).toLowerCase().startsWith('n')) {
        pickPacks.add(e.name);
      }
    }
  } finally {
    rl.close(); // release stdin before `npx skills` may need it for its own menu
  }
  return install(chosen, scope, pickPacks, dryRun, target);
}

async function main(args) {
  if (args.includes('--self-test')) return selfTest();
  const pickAt = args.indexOf('--pick');
  const positional = args.filter((a, i) => !a.startsWith('-') && !(pickAt >= 0 && i === pickAt + 1));
  const target = positional[0] || '.';
  const dryRun = args.includes('--dry-run');

  const catalog = await loadCatalog();
  if (args.includes('--list')) {
    console.log(formatList(catalog));
    return 0;
  }
  if (pickAt >= 0) {
    const chosen = parseSelection(args[pickAt + 1] || '', catalog).map((i) => catalog[i]);
    if (!chosen.length) throw new Error('--pick needs numbers, ranges, names or "all"');
    return install(chosen, args.includes('--global') ? ['-g'] : [], new Set(), dryRun, target);
  }
  return interactive(catalog, target, dryRun);
}

function selfTest() {
  const assert = require('node:assert/strict');
  const cat = [
    { name: 'a', source: 'o/r' },
    { name: 'set', source: 'o/r', skills: ['c', 'b'] },
    { name: 'p', source: 'x/p', skills: ['*'], full_depth: true },
    { name: 'q', source: 'x/q', skills: ['*'] },
    { name: 'l', source: null },
  ];
  assert.deepEqual(parseSelection('1 3,4-5', cat), [0, 2, 3, 4]);
  assert.deepEqual(parseSelection('set q 1', cat), [0, 1, 3]);
  assert.deepEqual(parseSelection('all', cat), [0, 1, 2, 3, 4]);
  assert.deepEqual(parseSelection('  ', cat), []);
  for (const bad of ['6', '0', '3-2', 'nope']) assert.throws(() => parseSelection(bad, cat));
  assert.deepEqual(buildCommands(cat.slice(0, 4), new Set(['q']), ['-g']), [
    ['npx', 'skills', 'add', 'o/r', '--skill', 'a', '--skill', 'b', '--skill', 'c', ...AGENT, '-y', '-g'],
    ['npx', 'skills', 'add', 'x/p', '--full-depth', '--skill', '*', ...AGENT, '-y', '-g'],
    ['npx', 'skills', 'add', 'x/q', ...AGENT, '-g'],
  ]);
  assert.equal(quote('*'), "'*'");
  assert.equal(quote('o/r'), 'o/r');
  console.log('self-test ok');
  return 0;
}

// `node file.cjs args` -> argv[2..]; `node -e "$(curl …)" args` -> argv[1..]
main(process.argv.slice(require.main === module ? 2 : 1)).then(
  (code) => { process.exitCode = code; },
  (err) => { console.error(err.message); process.exitCode = 1; },
);
