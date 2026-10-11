'use strict';

// This benchmark creates its own bytes and manifests. It never uses an Eagle
// installation, a user library, or any external media as a test fixture.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { Library, assertSafePath } = require('../src/store.cjs');
const { Library: JSONLibrary } = require('../src/legacy-store.cjs');
const { SearchIndex } = require('../src/search-index.cjs');

const rounded = value => Math.round(value * 100) / 100;
function measured(operation) {
  const start = performance.now(), result = operation();
  return { result, ms: performance.now() - start };
}
function medianSearch(library, search, expectedIds, count = 9) {
  const durations = [];
  for (let attempt = 0; attempt < count; attempt++) {
    const sample = measured(() => library.queryPage({ search }, { limit: 200 }));
    assert.deepEqual(sample.result.items.map(item => item.id), expectedIds);
    assert.equal(sample.result.total, expectedIds.length);
    durations.push(sample.ms);
  }
  durations.sort((a, b) => a - b);
  return durations[Math.floor(durations.length / 2)];
}

test('10,000 owned records retain exact search results, page limits, cache reuse and atomic media batches', t => {
  const temporaryBase = path.resolve(__dirname, '../work/test-fixtures');
  fs.mkdirSync(temporaryBase, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(temporaryBase, 'eagle-replica-performance-'));
  const libraryRoot = path.join(temporary, 'owned-library'), opened = [];
  t.after(() => {
    for (const library of opened) library.close();
    const resolved = path.resolve(temporary);
    assert.ok(resolved.startsWith(`${temporaryBase}${path.sep}eagle-replica-performance-`));
    // Retain this independently generated library for the real Electron UI
    // verification. Its absolute path is recorded with the measurements below.
  });
  const open = () => { const library = new Library(libraryRoot); opened.push(library); return library; };
  const generating = performance.now();
  const initial = open(), folder = initial.createFolder({ name: 'Synthetic benchmark collection' });
  const source = path.join(temporary, 'self-generated.txt');
  const sourceBytes = Buffer.from('Independently generated benchmark bytes.\n');
  fs.writeFileSync(source, sourceBytes);
  const seed = initial.importFiles([source], { folderId: folder.id }).added[0];
  const ownSeed = initial.resolveItemFile(seed.id);
  // Ordinary imports deduplicate these equal bytes. Directly author a synthetic
  // fixture manifest to model a large library without importing external assets.
  const manifest = initial.exportState();
  manifest.items = Array.from({ length: 10000 }, (_, index) => {
    const id = index === 0 ? seed.id : crypto.randomUUID();
    const fileName = index === 0 ? seed.fileName : `${id}.txt`;
    if (index !== 0) fs.copyFileSync(ownSeed, path.join(initial.files, fileName), fs.constants.COPYFILE_EXCL);
    const timestamp = new Date(Date.UTC(2026, 0, 1) + index * 1000).toISOString();
    return {
      ...seed, id, fileName, name: `Asset ${String(index).padStart(5, '0')}`,
      originalName: `self-generated-${index}.txt`, addedAt: timestamp, modifiedAt: timestamp,
      tags: [`collection-${index % 100}`, `series-${index % 10}`],
      notes: `Independently authored fixture ${index}. Composition, color and typography study for collection ${index % 100}. ${index === 4321 ? 'benchmarkneedle violet palette' : 'ordinary reference'}`,
      rating: index % 6, width: 64 + index % 100, height: 64 + index % 80,
      folderIds: index % 3 === 0 ? [folder.id] : [],
    };
  });
  manifest.revision++;
  initial._commit(manifest, { recordHistory: false });
  const generatingMs = performance.now() - generating;
  initial.close();
  assert.equal(fs.readdirSync(initial.files).length, 10000);
  assert.deepEqual(fs.readFileSync(source), sourceBytes);

  const loading = measured(open), library = loading.result;
  const needleId = manifest.items[4321].id;
  const cold = measured(() => library.queryPage({ search: 'benchmarkneedle' }));
  assert.deepEqual(cold.result.items.map(item => item.id), [needleId]);
  assert.equal(library.getSearchIndexInfo().ready, true, library.getSearchIndexInfo().error);
  assert.equal(library.getSearchIndexInfo().rebuilds, 0);
  const warmMs = medianSearch(library, 'benchmarkneedle', [needleId]);
  assert.equal(library.getSearchIndexInfo().rebuilds, 0);

  const reference=Object.create(JSONLibrary.prototype);reference.state=library.exportState();reference.root=library.root;reference.files=library.files;reference.manifest=library.manifest;reference._assertWritable=()=>{};
  reference._searchIndex=new SearchIndex(library.root,{assertSafePath,DatabaseSync:null});
  const fallbackMs=medianSearch(reference,'benchmarkneedle',[needleId]);assert.equal(reference.getSearchIndexInfo().available,false);reference.close();

  const page = measured(() => library.queryPage({ sort: 'name', order: 'asc' }, { offset: 9400, limit: 200 }));
  assert.equal(page.result.items.length, 200);
  assert.equal(page.result.total, 10000);
  assert.equal(page.result.items[0].name, 'Asset 09400');
  const lookups = measured(() => {
    for (let index = 0; index < 100; index++) assert.equal(library.getItem(manifest.items[index * 97].id).id, manifest.items[index * 97].id);
  });

  const beforeRevision = library.queryPage({ search: 'benchmarkneedle' }).revision;
  const mediaBatch = measured(() => library.updateMediaMetadataBatch(manifest.items.slice(0, 100).map(item => ({ id: item.id, patch: { width: 1920, height: 1080, colors: ['#ff9900'], perceptualHash: '0123456789abcdef' } }))));
  assert.equal(mediaBatch.result.length, 100);
  const mediaRefresh = measured(() => library.queryPage({ search: 'benchmarkneedle' }));
  assert.equal(mediaRefresh.result.revision, beforeRevision + 1);
  assert.deepEqual(mediaRefresh.result.items.map(item => item.id), [needleId]);
  assert.equal(library.getSearchIndexInfo().refreshes, 1);
  const edit = measured(() => library.updateItems([needleId], { name: 'Changed benchmarkneedle', notes: 'aftereditneedle' }));
  const editRefresh = measured(() => library.queryPage({ search: 'aftereditneedle' }));
  assert.deepEqual(editRefresh.result.items.map(item => item.id), [needleId]);
  assert.equal(library.getSearchIndexInfo().refreshes, 2);
  assert.equal(library.queryPage({ search: 'violet palette' }).total, 0);
  assert.deepEqual(fs.readFileSync(library.resolveItemFile(needleId)), sourceBytes);

  library.close();
  const restarting = measured(open), restarted = restarting.result;
  const restartSearch = measured(() => restarted.queryPage({ search: 'aftereditneedle' }));
  assert.deepEqual(restartSearch.result.items.map(item => item.id), [needleId]);
  assert.equal(restarted.getSearchIndexInfo().rebuilds, 0);
  assert.equal(restarted.getSearchIndexInfo().refreshes, 0);
  assert.equal(restarted.getItem(manifest.items[0].id).width, 1920);
  assert.equal(restarted.getSearchIndexInfo().ready, true);
  assert.deepEqual(fs.readFileSync(source), sourceBytes);

  const metrics = {
    generatedAt: new Date().toISOString(), fixtureDirectory: temporary, libraryRoot,
    records: 10000, node: process.version, fixtureMs: rounded(generatingMs), manifestBytes: fs.statSync(restarted.manifest).size,
    loadMs: rounded(loading.ms), coldSearchMs: rounded(cold.ms), warmSearchMedianMs: rounded(warmMs), fallbackSearchMedianMs: rounded(fallbackMs),
    queryPage200Ms: rounded(page.ms), getItem100Ms: rounded(lookups.ms), mediaBatch100CommitMs: rounded(mediaBatch.ms), mediaRefreshMs: rounded(mediaRefresh.ms),
    editCommitMs: rounded(edit.ms), editRefreshMs: rounded(editRefresh.ms), restartLoadMs: rounded(restarting.ms), restartSearchMs: rounded(restartSearch.ms),
    rssMiB: rounded(process.memoryUsage().rss / 1024 / 1024), indexBytes: fs.statSync(restarted.manifest).size,
    knownSearches: { aftereditneedle: 1, benchmarkneedle: 1, 'collection-21': 100, 'series-1': 1000 },
  };
  const verification = path.resolve(__dirname, '../work/verification');
  fs.mkdirSync(verification, { recursive: true });
  fs.writeFileSync(path.join(verification, 'performance-results.json'), `${JSON.stringify(metrics, null, 2)}\n`);
  t.diagnostic(JSON.stringify(metrics));
});
