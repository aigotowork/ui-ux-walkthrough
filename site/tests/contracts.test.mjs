import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ATTRIBUTION_CASES, CLI_COMMANDS, QUICKSTART_TABS, routes } from '../src/content/i18n.ts';
import { AtlasStore } from '../../viewer/store.js';

const cwd = new URL('../../', import.meta.url);
const run = (...args) => execFileSync('python3', ['scripts/ux.py', ...args], {cwd, encoding:'utf8'});
const ontology = 'site/examples/ux-scene-graph.yaml';
test('site and demo ontologies', () => {
  run('lint', 'site/.pm/ux-scene-graph.yaml');
  run('lint', ontology);
});
for (const {scope, yaml} of ATTRIBUTION_CASES) {
  test(`validate complete ${scope} clipboard document`, t => {
    const dir = mkdtempSync(join(tmpdir(), 'site-example-'));
    t.after(() => rmSync(dir, {recursive:true}));
    const file = join(dir, `${scope}-frames.yaml`);
    writeFileSync(file, yaml);
    const result = JSON.parse(run('validate', file, '--ontology', ontology, '--json'));
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
  });
}
for (const {id, code} of QUICKSTART_TABS) {
  test(`${id} shell syntax and CLI examples`, () => {
    execFileSync('sh', ['-n'], {input:code});
    for (const line of code.split('\n')) {
      if (!/^(ux-walkthrough |python3 scripts\/ux.py )/.test(line)) continue;
      const args = line.replace(/^(ux-walkthrough |python3 scripts\/ux.py )/, '').split(' ');
      if (args[0] === 'atlas') args.push('--help');
      const output = run(...args);
      if (args[0] === 'brief') {
        assert.match(output, /gallery_home|Gallery Home/);
        assert.match(output, /examples\/minimal\/\.pm\/experiments\//);
      }
    }
  });
}
test('CLI index uses accepted commands', () => {
  for (const {cmd} of CLI_COMMANDS) {
    const args = cmd.split(' ').slice(2);
    if (args[0] !== 'atlas') run(...args);
  }
});
for (const [id, hash] of Object.entries(routes)) {
  test(`viewer resolves ${id}`, () => {
    const state = {};
    AtlasStore.prototype.applyHash.call(state, hash);
    assert.equal(state.mode, ({ issues: 'journeys', diff: 'audit' })[id] ?? id);
    if (id === 'issues') assert.equal(state.journeysSubTab, 'issues');
    if (id === 'diff') assert.equal(state.auditSubTab, 'diff');
  });
}
