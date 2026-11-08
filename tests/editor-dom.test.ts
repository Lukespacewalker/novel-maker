import { test, expect } from 'bun:test';
import { JSDOM } from 'jsdom';
import { Editor } from '@tiptap/core';
import { editorExtensions } from '../src/lib/editor/extensions';
import { toEditor, fromEditor } from '../src/lib/editor/model';
import { beatSource, marker } from '../src/lib/codec/chapter';
import { entityTemplate } from '../src/lib/server/projects/templates';

test('real editor transactions preserve protected structure, opaque text and undo', () => {
  const dom = new JSDOM('<!doctype html><div id="editor"></div>');
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const key of [
    'window',
    'document',
    'navigator',
    'Node',
    'HTMLElement',
    'getComputedStyle',
  ]) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value: (dom.window as any)[key] });
  }
  let editor: Editor | undefined;
  try {
    const raw =
      '# บททดสอบ\n' +
      marker('scene', 'scene_test') +
      beatSource('beat_test', 'ภาษาไทย\n\n<!-- opaque: keep -->\n');
    editor = new Editor({
      element: dom.window.document.querySelector('#editor')!,
      extensions: editorExtensions,
      content: toEditor(raw),
    });
    expect(fromEditor(editor.getJSON())).toBe(raw);
    let position = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'ภาษาไทย') position = pos;
    });
    editor.commands.insertContentAt(position, 'อ่าน ');
    const edited = fromEditor(editor.getJSON());
    expect(edited).toContain('อ่าน ภาษาไทย');
    expect(edited).toContain('<!-- opaque: keep -->');
    editor.commands.selectAll();
    editor.commands.deleteSelection();
    expect(fromEditor(editor.getJSON())).toBe(edited);
    editor.commands.undo();
    expect(fromEditor(editor.getJSON())).toBe(raw);
    editor.destroy();
    const character = entityTemplate('character', 'มาลี');
    editor = new Editor({
      element: dom.window.document.querySelector('#editor')!,
      extensions: editorExtensions,
      content: toEditor(character),
    });
    expect(fromEditor(editor.getJSON())).toBe(character);
    expect(editor.view.dom.textContent).not.toContain('novel:section');
    expect(editor.view.dom.textContent).toContain('Gender identity');
  } finally {
    editor?.destroy();
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
