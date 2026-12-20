import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ATLAS_ROUTES,
  CLI_COMMANDS,
  EVIDENCE_FRAME_YAML,
  QUICKSTART_TABS,
} from '../src/content/i18n.ts';
import { AtlasStore } from '../../viewer/store.js';

const cwd = new URL('../../', import.meta.url);
const run = (...args) => execFileSync('python3', ['scripts/ux.py', ...args], { cwd, encoding: 'utf8' });
const minimalOntology = 'examples/minimal/.pm/ux-scene-graph.yaml';

test('site and minimal ontologies pass lint', () => {
  run('lint', 'site/.pm/ux-scene-graph.yaml');
  run('lint', minimalOntology);
});

test('evidence YAML validates cleanly against minimal ontology', t => {
  const dir = mkdtempSync(join(tmpdir(), 'site-evidence-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, 'evidence-frames.yaml');
  writeFileSync(file, EVIDENCE_FRAME_YAML);
  const result = JSON.parse(run('validate', file, '--ontology', minimalOntology, '--json'));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test('exported static Atlas demo assets exist', () => {
  for (const rel of [
    'site/public/demo/index.html',
    'site/public/demo/atlas-data.json',
    'site/public/demo/screens/f03-meta-panel.png',
    'site/public/demo/screens/f03-meta-panel-fixed.png',
  ]) {
    assert.ok(existsSync(new URL(rel, cwd)), `Missing ${rel}`);
  }
});

for (const tab of QUICKSTART_TABS) {
  if (tab.kind !== 'shell') continue;
  test(`${tab.id} shell syntax and CLI examples`, () => {
    execFileSync('sh', ['-n'], { input: tab.code.en });
    for (const line of tab.code.en.split('\n')) {
      if (!/^(ux-walkthrough |python3 scripts\/ux.py )/.test(line)) continue;
      const args = line.replace(/^(ux-walkthrough |python3 scripts\/ux.py )/, '').split(' ');
      if (args[0] === 'atlas') args.push('--help');
      const output = run(...args);
      if (args[0] === 'brief') {
        assert.match(output, /gallery_home|Gallery Home/);
      }
    }
  });
}

test('CLI index uses accepted commands', () => {
  for (const { cmd } of CLI_COMMANDS) {
    const args = cmd.split(' ').slice(2);
    if (args[0] !== 'atlas') run(...args);
  }
});

const atlasData = JSON.parse(readFileSync(new URL('site/public/demo/atlas-data.json', cwd), 'utf8'));
for (const [id, hash] of Object.entries(ATLAS_ROUTES)) {
  test(`viewer resolves ${id}`, () => {
    const store = new AtlasStore(atlasData);
    store.applyHash(hash);
    assert.equal(store.mode, id === 'diff' ? 'audit' : id);
  });
}
