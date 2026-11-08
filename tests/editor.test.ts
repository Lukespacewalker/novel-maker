import { expect, test } from 'bun:test';
import { toEditor, fromEditor } from '../src/lib/editor/model';
import { beatSource, marker } from '../src/lib/codec/chapter';
test('editor preserves untouched source and changes only the edited Beat', () => {
  const source =
    '# บทหนึ่ง\n\n' +
    marker('scene', 'scene_one') +
    beatSource('beat_one', 'ภาษาไทย **เดิม**\n') +
    beatSource('beat_two', '<!-- opaque -->\nข้อมูลเดิม\n');
  const model = toEditor(source);
  expect(fromEditor(model)).toBe(source);
  const first = model.content!.find((n) => n.type === 'novelBeat')!;
  first.content = [{ type: 'paragraph', content: [{ type: 'text', text: 'แก้ใหม่' }] }];
  const next = fromEditor(model);
  expect(next).toContain('แก้ใหม่');
  expect(next).toContain('<!-- opaque -->\nข้อมูลเดิม');
  expect(next).toContain('beat_two');
});
