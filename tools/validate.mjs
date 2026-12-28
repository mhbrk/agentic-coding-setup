// Checks the data files before the site is published. No dependencies: node tools/validate.mjs
import { readFileSync, existsSync } from 'node:fs';

const dir = new URL('../site/data/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));

const LEVELS = ['start', 'next', 'advanced'];
const RUNS_ON = ['local', 'vendor-cloud', 'own-server', 'varies'];
const DETAILS = ['vendorTerm', 'needs', 'reach', 'carriesOver', 'comesBack', 'cost'];
const errors = [];
const isUrl = (v) => typeof v === 'string' && /^https:\/\/\S+$/.test(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

for (const entry of read('tools.json').tools) {
  const at = (where, msg) => errors.push(`${entry.file}: ${where}: ${msg}`);
  if (!existsSync(new URL(entry.file, dir))) { at('file', 'not found'); continue; }
  if (!existsSync(new URL(`../${entry.page}index.html`, dir))) at('page', `${entry.page}index.html not found`);
  const tool = read(entry.file);
  if (tool.id !== entry.id) at('id', `expected "${entry.id}"`);
  for (const key of ['name', 'vendor', 'vendorCloud', 'summary']) if (!isText(tool[key])) at(key, 'missing');
  if (!isUrl(tool.docs)) at('docs', 'must be an https URL');
  if (!isDate(tool.checked)) at('checked', 'must be YYYY-MM-DD');

  const ids = new Set();
  for (const group of tool.groups ?? []) {
    if (!isText(group.name) || !isText(group.note)) at(group.id, 'group needs name and note');
    for (const o of group.options ?? []) {
      const where = o.id ?? `${group.id}/?`;
      if (!/^[a-z0-9-]+$/.test(o.id ?? '')) at(where, 'id must be lowercase letters, digits and dashes');
      if (ids.has(o.id)) at(where, 'duplicate id');
      ids.add(o.id);
      if (!isText(o.name)) at(where, 'name missing');
      if (!LEVELS.includes(o.level)) at(where, `level must be one of ${LEVELS.join(', ')}`);
      if (!RUNS_ON.includes(o.runsOn)) at(where, `runsOn must be one of ${RUNS_ON.join(', ')}`);
      if (!isText(o.useWhen)) at(where, 'useWhen missing');
      if (!isUrl(o.source)) at(where, 'source must be an https URL');
      if (!isDate(o.checked)) at(where, 'checked must be YYYY-MM-DD');
      for (const url of o.sources ?? []) if (!isUrl(url)) at(where, `bad extra source ${url}`);
      for (const [key, value] of Object.entries(o.details ?? {})) {
        if (!DETAILS.includes(key)) at(where, `unknown details field "${key}"`);
        if (!isText(value)) at(where, `details.${key} is empty: leave the field out instead`);
      }
      for (const note of o.unverified ?? []) if (!isText(note)) at(where, 'empty unverified note');
    }
  }
  if (!ids.size) at('groups', 'no options');
  for (const s of tool.startingPoints ?? []) {
    if (!ids.has(s.option)) at('startingPoints', `unknown option "${s.option}"`);
    if (!isText(s.situation) || !isText(s.why)) at('startingPoints', 'needs situation and why');
  }
  for (const h of tool.habits ?? []) if (!isText(h.title) || !isText(h.text) || !isUrl(h.source)) at('habits', 'needs title, text and source');
  if (tool.safety) {
    if (!isDate(tool.safety.checked)) at('safety', 'checked must be YYYY-MM-DD');
    for (const o of tool.safety.options ?? []) if (!isText(o.name) || !isText(o.text) || !isUrl(o.source)) at('safety', 'each option needs name, text and source');
  }
}

// The "Running several agents" page: terminals that host agents, with their own lighter set of fields.
{
  const TERMINAL_DETAILS = ['platforms', 'cost', 'agents', 'status', 'keeps', 'remote', 'control', 'also'];
  const at = (where, msg) => errors.push(`terminals.json: ${where}: ${msg}`);
  const page = read('terminals.json');
  if (!existsSync(new URL('../terminals/index.html', dir))) at('page', 'terminals/index.html not found');
  for (const key of ['title', 'summary']) if (!isText(page[key])) at(key, 'missing');
  if (!isDate(page.checked)) at('checked', 'must be YYYY-MM-DD');
  for (const key of ['intro', 'notes']) for (const line of page[key] ?? []) if (!isText(line)) at(key, 'empty line');
  for (const pair of page.words ?? []) if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(isText)) at('words', 'each entry is [word, meaning]');
  const ids = new Set();
  for (const t of page.tools ?? []) {
    const where = t.id ?? '?';
    if (!/^[a-z0-9-]+$/.test(t.id ?? '')) at(where, 'id must be lowercase letters, digits and dashes');
    if (ids.has(t.id)) at(where, 'duplicate id');
    ids.add(t.id);
    for (const key of ['name', 'maker', 'what']) if (!isText(t[key])) at(where, `${key} missing`);
    if (!isUrl(t.source)) at(where, 'source must be an https URL');
    if (!isDate(t.checked)) at(where, 'checked must be YYYY-MM-DD');
    for (const url of t.sources ?? []) if (!isUrl(url)) at(where, `bad extra source ${url}`);
    for (const [key, value] of Object.entries(t.details ?? {})) {
      if (!TERMINAL_DETAILS.includes(key)) at(where, `unknown details field "${key}"`);
      if (!isText(value)) at(where, `details.${key} is empty: leave the field out instead`);
    }
    for (const note of t.unverified ?? []) if (!isText(note)) at(where, 'empty unverified note');
  }
  if (!ids.size) at('tools', 'no terminals');
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Data files are valid.');
