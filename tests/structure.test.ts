import { test, expect } from 'bun:test';
import { chapterTemplate } from '../src/lib/server/projects/templates';
import { parseChapter, outlineBeats, replaceBeat } from '../src/lib/codec/chapter';
import { restructure } from '../src/lib/codec/structure';
test('paired split, move, merge keep chapter and outline IDs synchronized', () => {
  const template = chapterTemplate('บททดลอง'),
    id = parseChapter(template.chapter).beats[0].id;
  let chapter = replaceBeat(template.chapter, id, 'ย่อหน้าหนึ่ง\n\nย่อหน้าสอง\n'),
    outline = template.outline;
  ({ chapter, outline } = restructure(chapter, outline, {
    kind: 'split',
    beatId: id,
    newBeatId: 'beat_new',
    newSceneId: 'scene_unused',
    offset: 'ย่อหน้าหนึ่ง\n\n'.length,
  }));
  expect(parseChapter(chapter).beats.map((b) => b.id)).toEqual(
    outlineBeats(outline).map((b) => b.id),
  );
  expect(outlineBeats(outline)[1].body).not.toContain('# Plot');
  ({ chapter, outline } = restructure(chapter, outline, {
    kind: 'up',
    beatId: 'beat_new',
    newBeatId: 'unused',
    newSceneId: 'unused',
  }));
  expect(parseChapter(chapter).beats.map((b) => b.id)).toEqual(
    outlineBeats(outline).map((b) => b.id),
  );
  ({ chapter, outline } = restructure(chapter, outline, {
    kind: 'merge',
    beatId: 'beat_new',
    newBeatId: 'unused',
    newSceneId: 'unused',
  }));
  expect(parseChapter(chapter).beats).toHaveLength(1);
  expect(outlineBeats(outline)).toHaveLength(1);
  expect(chapter).toContain('ย่อหน้าหนึ่ง');
  expect(chapter).toContain('ย่อหน้าสอง');
  expect(outline).toContain('# Impact');
  const originalId = parseChapter(chapter).beats[0].id;
  ({ chapter, outline } = restructure(chapter, outline, {
    kind: 'copy',
    beatId: originalId,
    newBeatId: 'beat_copy',
    newSceneId: 'unused',
  }));
  expect(parseChapter(chapter).beats.map((b) => b.id)).toEqual(
    outlineBeats(outline).map((b) => b.id),
  );
  expect(parseChapter(chapter).beats[1].body).toBe(parseChapter(chapter).beats[0].body);
  expect(parseChapter(chapter).beats[1].id).not.toBe(originalId);
});
