import { parse as parseYaml } from 'yaml';

export type Marker = {
  kind: string;
  id: string;
  data: Record<string, unknown>;
  start: number;
  end: number;
  line: number;
};
export type Beat = {
  id: string;
  sceneId: string;
  body: string;
  start: number;
  bodyStart: number;
  bodyEnd: number;
  end: number;
};
export type Chapter = {
  raw: string;
  beats: Beat[];
  markers: Marker[];
  diagnostics: string[];
  title: string;
  metadata: Record<string, unknown>;
  contentStart: number;
};
const owned = new Set([
  'scene',
  'beat',
  'beat:start',
  'beat:end',
  'plot:start',
  'plot:end',
  'plot-ref',
  'section:start',
  'section:end',
]);

export function parseChapter(raw: string): Chapter {
  const diagnostics: string[] = [],
    markers: Marker[] = [],
    beats: Beat[] = [];
  let metadata: Record<string, unknown> = {},
    contentStart = 0;
  const fm = raw.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (fm) {
    contentStart = fm[0].length;
    try {
      const value = parseYaml(fm[1], { maxAliasCount: 0 });
      if (value && typeof value === 'object' && !Array.isArray(value)) metadata = value;
      else diagnostics.push('Frontmatter ต้องเป็น object');
    } catch {
      diagnostics.push('YAML frontmatter ไม่ถูกต้อง');
    }
  }
  let offset = 0,
    fence = '',
    fenceLength = 0,
    line = 0,
    sceneId = '';
  let opened: { id: string; sceneId: string; start: number; bodyStart: number } | null = null;
  const seen = new Set<string>();
  const anchors = new Set<string>();
  const pairs: { kind: string; id: string }[] = [];
  for (const match of raw.matchAll(/[^\n]*(?:\n|$)/g)) {
    const full = match[0];
    if (!full) continue;
    const start = offset;
    offset += full.length;
    line++;
    if (start < contentStart) continue;
    const text = full.replace(/\r?\n$/, '');
    const f = text.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (f) {
      if (!fence) {
        fence = f[1][0];
        fenceLength = f[1].length;
      } else if (f[1][0] === fence && f[1].length >= fenceLength && !f[2].trim()) fence = '';
      continue;
    }
    if (fence) continue;
    const m = text.match(/^<!-- novel:([a-z:-]+) (\{.*\}) -->$/);
    if (!m) {
      if (text.startsWith('<!-- novel:')) diagnostics.push(`บรรทัด ${line}: marker ไม่ถูกต้อง`);
      continue;
    }
    if (!owned.has(m[1])) {
      diagnostics.push(`บรรทัด ${line}: ไม่รองรับ marker ${m[1]}`);
      continue;
    }
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(m[2]);
    } catch {
      diagnostics.push(`บรรทัด ${line}: JSON ไม่ถูกต้อง`);
      continue;
    }
    if (typeof data.id !== 'string' || !/^[a-zA-Z0-9_-]{1,160}$/.test(data.id)) {
      diagnostics.push(`บรรทัด ${line}: ID ไม่ถูกต้อง`);
      continue;
    }
    const marker = { kind: m[1], id: data.id, data, start, end: offset, line };
    markers.push(marker);
    if (['scene', 'beat', 'plot:start', 'section:start'].includes(marker.kind)) {
      const key = marker.kind.replace(':start', '') + ':' + marker.id;
      if (anchors.has(key)) diagnostics.push(`ID ซ้ำ: ${marker.id}`);
      anchors.add(key);
    }
    if (marker.kind === 'plot:start' || marker.kind === 'section:start') {
      if (pairs.length) diagnostics.push('Plot/Section ซ้อนกัน');
      pairs.push({ kind: marker.kind.split(':')[0], id: marker.id });
    }
    if (marker.kind === 'plot:end' || marker.kind === 'section:end') {
      const open = pairs.pop();
      if (!open || open.id !== marker.id || open.kind !== marker.kind.split(':')[0])
        diagnostics.push(`Marker ปิดไม่ตรงกัน: ${marker.id}`);
    }
    if (pairs.length && ['scene', 'beat', 'beat:start', 'beat:end'].includes(marker.kind))
      diagnostics.push('Section/Plot ข้ามขอบเขต Scene/Beat');
    if (marker.kind === 'scene') {
      if (opened) diagnostics.push('Scene ซ้อนอยู่ใน Beat');
      sceneId = marker.id;
    }
    if (marker.kind === 'beat:start') {
      if (opened) diagnostics.push(`Beat ${marker.id} ซ้อนกัน`);
      if (seen.has(marker.id)) diagnostics.push(`Beat ID ซ้ำ: ${marker.id}`);
      if (!sceneId) diagnostics.push(`Beat ${marker.id} ไม่มี Scene`);
      seen.add(marker.id);
      opened = { id: marker.id, sceneId, start, bodyStart: offset };
    }
    if (marker.kind === 'beat:end') {
      if (!opened || opened.id !== marker.id) diagnostics.push(`Beat ปิดไม่ตรงกัน: ${marker.id}`);
      else {
        beats.push({
          ...opened,
          bodyEnd: start,
          end: offset,
          body: raw.slice(opened.bodyStart, start),
        });
        opened = null;
      }
    }
  }
  if (opened) diagnostics.push(`Beat ${opened.id} ยังไม่ปิด`);
  if (pairs.length) diagnostics.push('Section/Plot ยังไม่ปิด');
  return {
    raw,
    beats,
    markers,
    diagnostics,
    title: raw.slice(contentStart).match(/^# (.+)$/m)?.[1] ?? '',
    metadata,
    contentStart,
  };
}
function validated(raw: string) {
  const doc = parseChapter(raw);
  if (doc.diagnostics.length) throw new Error(doc.diagnostics.join('\n'));
  return doc;
}
export function marker(kind: string, id: string, extra: Record<string, unknown> = {}) {
  return `<!-- novel:${kind} ${JSON.stringify({ id, ...extra })} -->\n`;
}
export function beatSource(id: string, body = '') {
  return (
    marker('beat:start', id) + (body.endsWith('\n') ? body : body + '\n') + marker('beat:end', id)
  );
}
export function replaceBeat(raw: string, id: string, body: string): string {
  const beat = validated(raw).beats.find((b) => b.id === id);
  if (!beat) throw new Error('ไม่พบ Beat');
  const next =
    raw.slice(0, beat.bodyStart) +
    body +
    (body && !body.endsWith('\n') ? '\n' : '') +
    raw.slice(beat.bodyEnd);
  validated(next);
  return next;
}
export function exportMarkdown(raw: string): string {
  const doc = validated(raw);
  let next = raw;
  for (const m of [...doc.markers].reverse()) next = next.slice(0, m.start) + next.slice(m.end);
  return next.slice(doc.contentStart).trim() + '\n';
}
export function splitBeat(raw: string, id: string, offset: number, newId: string): string {
  const doc = validated(raw),
    b = doc.beats.find((b) => b.id === id);
  if (!b) throw new Error('ไม่พบ Beat');
  if (doc.beats.some((b) => b.id === newId) || offset < 0 || offset > b.body.length)
    throw new Error('แบ่ง Beat ไม่ได้');
  const next =
    raw.slice(0, b.start) +
    beatSource(id, b.body.slice(0, offset)) +
    beatSource(newId, b.body.slice(offset)) +
    raw.slice(b.end);
  validated(next);
  return next;
}
export function moveBeat(raw: string, id: string, direction: number): string {
  const doc = validated(raw),
    i = doc.beats.findIndex((b) => b.id === id),
    j = i + direction;
  if (i < 0 || j < 0 || j >= doc.beats.length || Math.abs(direction) !== 1) return raw;
  const a = doc.beats[Math.min(i, j)],
    b = doc.beats[Math.max(i, j)];
  if (a.sceneId !== b.sceneId) throw new Error('ย้ายข้าม Scene ให้แก้ผ่าน Markdown');
  return (
    raw.slice(0, a.start) +
    raw.slice(b.start, b.end) +
    raw.slice(a.end, b.start) +
    raw.slice(a.start, a.end) +
    raw.slice(b.end)
  );
}
export function mergeBeat(raw: string, id: string): string {
  const doc = validated(raw),
    i = doc.beats.findIndex((b) => b.id === id),
    a = doc.beats[i],
    b = doc.beats[i + 1];
  if (!a || !b || a.sceneId !== b.sceneId) throw new Error('ไม่มี Beat ถัดไปใน Scene เดียวกัน');
  return (
    raw.slice(0, a.start) +
    beatSource(a.id, a.body + '\n' + b.body) +
    raw.slice(a.end, b.start) +
    raw.slice(b.end)
  );
}
export function outlineBeats(raw: string) {
  const doc = parseChapter(raw);
  return doc.markers
    .filter((m) => m.kind === 'beat')
    .map((m, i) => {
      const next =
        doc.markers.find((n) => n.start > m.start && (n.kind === 'beat' || n.kind === 'scene'))
          ?.start ?? raw.length;
      const tail = raw.slice(m.end, next),
        heading = tail.search(/^#{1,2} /m),
        end = heading < 0 ? next : m.end + heading;
      return {
        id: m.id,
        title: tail.match(/^\s*### (.+)/)?.[1] ?? `Beat ${i + 1}`,
        body: raw.slice(m.end, end),
        start: m.start,
        end,
        refs: Array.isArray(m.data.refs)
          ? (m.data.refs as {
              entityId: string;
              sectionId?: string;
              representation?: 'planned' | 'actual';
            }[])
          : [],
      };
    });
}
