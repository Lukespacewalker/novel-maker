import {
  beatSource,
  marker,
  mergeBeat,
  moveBeat,
  outlineBeats,
  parseChapter,
  splitBeat,
} from './chapter';
export type StructureCommand = {
  kind: 'split' | 'merge' | 'copy' | 'up' | 'down' | 'addBeat' | 'addScene';
  beatId: string;
  newBeatId: string;
  newSceneId: string;
  offset?: number;
  title?: string;
};
export function restructure(chapter: string, outline: string, command: StructureCommand) {
  const c = parseChapter(chapter),
    o = parseChapter(outline);
  if (c.diagnostics.length || o.diagnostics.length)
    throw new Error('กรุณาแก้ marker ก่อนเปลี่ยนโครงสร้าง');
  const b = c.beats.find((b) => b.id === command.beatId),
    plans = outlineBeats(outline),
    plan = plans.find((b) => b.id === command.beatId);
  if (command.kind !== 'addScene' && (!b || !plan))
    throw new Error('Beat ต้องมีอยู่ในทั้งบทและ Outline');
  const newPlan =
    marker('beat', command.newBeatId, { refs: [] }) +
    '### ' +
    (command.title || 'Beat ใหม่') +
    '\n\nเป้าหมาย: \n\n';
  if (command.kind === 'split') {
    chapter = splitBeat(chapter, command.beatId, command.offset ?? 0, command.newBeatId);
    outline = outline.slice(0, plan!.end) + newPlan + outline.slice(plan!.end);
  } else if (command.kind === 'merge') {
    const i = c.beats.indexOf(b!),
      next = c.beats[i + 1],
      nextPlan = plans.find((p) => p.id === next?.id);
    if (!nextPlan) throw new Error('ไม่มี Outline ของ Beat ถัดไป');
    chapter = mergeBeat(chapter, command.beatId);
    // Keep the merged Beat's notes and references; no planning content is discarded.
    const currentMarker = o.markers.find((m) => m.kind === 'beat' && m.id === plan!.id)!;
    const refs = [...plan!.refs, ...nextPlan.refs].filter(
      (ref, i, all) => all.findIndex((r) => JSON.stringify(r) === JSON.stringify(ref)) === i,
    );
    outline =
      outline.slice(0, nextPlan.start) +
      nextPlan.body.replace(/^### /, '#### จาก Beat ที่รวม: ') +
      outline.slice(nextPlan.end);
    outline =
      outline.slice(0, currentMarker.start) +
      marker('beat', currentMarker.id, { ...currentMarker.data, refs }) +
      outline.slice(currentMarker.end);
  } else if (command.kind === 'up' || command.kind === 'down') {
    const direction = command.kind === 'up' ? -1 : 1;
    const neighbor = c.beats[c.beats.indexOf(b!) + direction];
    if (!neighbor) return { chapter, outline };
    const other = plans.find((p) => p.id === neighbor.id);
    if (!other) throw new Error('Outline ไม่ตรงกัน');
    chapter = moveBeat(chapter, command.beatId, direction);
    const [a, z] = [plan!, other].sort((x, y) => x.start - y.start);
    outline =
      outline.slice(0, a.start) +
      outline.slice(z.start, z.end) +
      outline.slice(a.end, z.start) +
      outline.slice(a.start, a.end) +
      outline.slice(z.end);
  } else if (command.kind === 'copy') {
    chapter =
      chapter.slice(0, b!.end) +
      '\n' +
      beatSource(command.newBeatId, b!.body) +
      chapter.slice(b!.end);
    const copied =
      marker('beat', command.newBeatId, { refs: plan!.refs }) +
      plan!.body.replace(/^(### [^\n]+)/, '$1 (สำเนา)');
    outline = outline.slice(0, plan!.end) + copied + outline.slice(plan!.end);
  } else if (command.kind === 'addBeat') {
    chapter =
      chapter.slice(0, b!.end) + '\n' + beatSource(command.newBeatId, '') + chapter.slice(b!.end);
    outline = outline.slice(0, plan!.end) + newPlan + outline.slice(plan!.end);
  } else {
    const scene = marker('scene', command.newSceneId);
    chapter = chapter.trimEnd() + '\n\n' + scene + beatSource(command.newBeatId, '');
    const plot = outline.search(/^# Plot/m),
      pos = plot < 0 ? outline.length : plot;
    outline =
      outline.slice(0, pos) +
      scene +
      '## ' +
      (command.title || 'Scene ใหม่') +
      '\n\n' +
      newPlan +
      outline.slice(pos);
  }
  if (parseChapter(chapter).diagnostics.length || parseChapter(outline).diagnostics.length)
    throw new Error('โครงสร้างใหม่ไม่ถูกต้อง');
  return { chapter, outline };
}
