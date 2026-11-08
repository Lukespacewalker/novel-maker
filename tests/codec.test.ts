import { describe, expect, test } from 'bun:test';
import {
  parseChapter,
  replaceBeat,
  exportMarkdown,
  splitBeat,
  moveBeat,
  mergeBeat,
} from '../src/lib/codec/chapter';

const raw = `---\nschemaVersion: 1\nid: chapter_test\n---\n\n# บทแรก\n\n<!-- novel:scene {"id":"scene_1"} -->\n<!-- novel:beat:start {"id":"beat_1"} -->\nสวัสดี **มิรา**\n\n<!-- keep: untouched -->\n<!-- novel:beat:end {"id":"beat_1"} -->\n`;
describe('chapter source preservation', () => {
  test('round trips Thai and unknown comments without byte changes', () => {
    const doc = parseChapter(raw);
    expect(doc.diagnostics).toEqual([]);
    expect(doc.beats[0].body).toBe('สวัสดี **มิรา**\n\n<!-- keep: untouched -->\n');
    expect(replaceBeat(raw, 'beat_1', doc.beats[0].body)).toBe(raw);
  });
  test('ignores markers in fences and diagnoses mismatched boundaries', () => {
    expect(parseChapter('```html\n<!-- novel:beat:start {"id":"fake"} -->\n```').beats).toEqual([]);
    expect(
      parseChapter(raw.replace('beat:end {"id":"beat_1"}', 'beat:end {"id":"other"}')).diagnostics
        .length,
    ).toBeGreaterThan(0);
    expect(() => replaceBeat(raw + raw, 'beat_1', 'x')).toThrow();
  });
  test('replaces only requested body and clean export keeps user comments', () => {
    const next = replaceBeat(raw, 'beat_1', 'ข้อความใหม่\n');
    expect(next).toContain('id: chapter_test');
    expect(next).toContain('ข้อความใหม่');
    expect(exportMarkdown(raw)).not.toContain('novel:');
    expect(exportMarkdown(raw)).toContain('<!-- keep: untouched -->');
  });
  test('split and merge preserve all text and move preserves IDs', () => {
    const simple = replaceBeat(raw, 'beat_1', 'หนึ่ง\n\nสอง\n');
    const split = splitBeat(simple, 'beat_1', 7, 'beat_2');
    expect(parseChapter(split).beats.map((b) => b.id)).toEqual(['beat_1', 'beat_2']);
    const moved = moveBeat(split, 'beat_2', -1);
    expect(parseChapter(moved).beats[0].id).toBe('beat_2');
    const merged = mergeBeat(split, 'beat_1');
    expect(parseChapter(merged).beats).toHaveLength(1);
    expect(exportMarkdown(merged)).toContain('หนึ่ง');
    expect(exportMarkdown(merged)).toContain('สอง');
  });
});
