import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir, cpus, totalmem, release } from 'node:os';
import { join } from 'node:path';
import { ProjectStore } from '../src/lib/server/projects/store';
import { marker, beatSource, parseChapter, replaceBeat } from '../src/lib/codec/chapter';
import { toEditor, fromEditor } from '../src/lib/editor/model';
const base = await mkdtemp(join(tmpdir(), 'novel-bench-'));
const store = new ProjectStore(join(base, 'app'), join(base, 'books'));
const report: any = {
  runtime: Bun.version,
  platform: process.platform,
  os: release(),
  cpu: cpus()[0].model,
  memoryGB: Math.round(totalmem() / 2 ** 30),
  measuredAt: new Date().toISOString(),
  method:
    'Warm local backend/codec measurements; excludes browser rendering and debounce. Not a typing latency measurement.',
  sizes: [],
};
const p95 = (values: number[]) => values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
try {
  await store.init();
  for (const size of [50_000, 200_000]) {
    const p = await store.create('benchmark', 'size-' + size),
      pid = p.manifest.projectId,
      docId = p.manifest.chapters[0].chapterId;
    let doc = await store.read(pid, docId);
    const parsed = parseChapter(doc.raw),
      head = doc.raw.slice(0, parsed.beats[0].start);
    const paragraph = 'ฝนหยุดแล้ว มาลีอ่านจดหมายอย่างเงียบงัน ';
    const body =
      paragraph.repeat(Math.ceil(size / 100 / paragraph.length)).slice(0, size / 100) + '\n';
    const source =
      head + Array.from({ length: 100 }, (_, i) => beatSource('beat_perf_' + i, body)).join('\n');
    doc = await store.save(pid, docId, source, doc.hash);
    const opening: number[] = [],
      codec: number[] = [],
      saving: number[] = [];
    for (let i = 0; i < 12; i++) {
      let time = performance.now();
      doc = await store.read(pid, docId);
      opening.push(performance.now() - time);
      time = performance.now();
      const model = toEditor(doc.raw);
      if (fromEditor(model) !== doc.raw) throw new Error('Benchmark source changed');
      codec.push(performance.now() - time);
      time = performance.now();
      doc = await store.save(
        pid,
        docId,
        replaceBeat(doc.raw, 'beat_perf_0', body + 'แก้ครั้งที่ ' + i + '\n'),
        doc.hash,
      );
      saving.push(performance.now() - time);
    }
    report.sizes.push({
      bodyCharacters: size,
      actualCharacters: source.length,
      beats: 100,
      iterations: 12,
      readP95ms: p95(opening),
      editorCodecP95ms: p95(codec),
      saveP95ms: p95(saving),
    });
  }
} finally {
  await store.close();
  await rm(base, { recursive: true, force: true });
}
await mkdir('docs/verification', { recursive: true });
await writeFile('docs/verification/benchmark.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
