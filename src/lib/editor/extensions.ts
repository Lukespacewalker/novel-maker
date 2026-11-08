import { Node, Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import type { Node as PMNode } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
const BeatNode = Node.create({
  name: 'novelBeat',
  group: 'block',
  content: 'block+',
  isolating: true,
  defining: true,
  addAttributes: () => ({
    id: { default: '' },
    before: { default: '' },
    after: { default: '' },
    original: { default: '' },
    baseline: { default: '' },
  }),
  parseHTML: () => [],
  renderHTML: ({ node }) => ['section', { 'data-beat': node.attrs.id, class: 'beat-text' }, 0],
});
const Gap = Node.create({
  name: 'sourceGap',
  group: 'block',
  atom: true,
  selectable: false,
  addAttributes: () => ({ raw: { default: '' } }),
  parseHTML: () => [],
  renderHTML: ({ node }) => {
    const raw = String(node.attrs.raw);
    const titles = [...raw.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    const extra = raw
      .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
      .replace(/<!--\s*novel:[\s\S]*?-->/g, '')
      .replace(/^#{1,2} .+$/gm, '')
      .trim();
    if (extra)
      return [
        'div',
        { class: 'source-heading', contenteditable: 'false' },
        ['div', {}, titles.join(' · ')],
        ['small', {}, 'ข้อความนอก Beat · แก้ได้ใน Markdown'],
        ['pre', { class: 'opaque-block' }, extra],
      ];
    return [
      'div',
      { class: titles.length ? 'source-heading' : 'source-hidden', contenteditable: 'false' },
      titles.join(' · '),
    ];
  },
});
const Raw = Node.create({
  name: 'rawBlock',
  group: 'block',
  atom: true,
  addAttributes: () => ({ raw: { default: '' } }),
  parseHTML: () => [],
  renderHTML: ({ node }) => {
    const raw = String(node.attrs.raw);
    if (
      /^<!-- novel:(?:scene|beat|beat:start|beat:end|plot:start|plot:end|plot-ref|section:start|section:end) \{[^\r\n]*\} -->$/.test(
        raw.trim(),
      )
    )
      return ['span', { class: 'source-hidden', contenteditable: 'false', 'aria-hidden': 'true' }];
    return ['pre', { class: 'opaque-block', contenteditable: 'false' }, raw];
  },
});
const Document = Node.create({ name: 'doc', topNode: true, content: '(sourceGap | novelBeat)+' });
function scaffold(doc: PMNode) {
  const result: unknown[] = [];
  doc.descendants((node) => {
    if (node.type.name === 'sourceGap' || node.type.name === 'rawBlock')
      result.push([node.type.name, node.attrs.raw]);
    if (node.type.name === 'novelBeat')
      result.push([node.type.name, node.attrs.id, node.attrs.before, node.attrs.after]);
  });
  return JSON.stringify(result);
}
export const StructureGuard = Extension.create({
  name: 'structureGuard',
  addOptions() {
    return { onBlocked: () => {} };
  },
  addProseMirrorPlugins() {
    const notify = this.options.onBlocked;
    return [
      new Plugin({
        filterTransaction(transaction, state) {
          if (!transaction.docChanged) return true;
          const allowed = scaffold(transaction.doc) === scaffold(state.doc);
          if (!allowed) queueMicrotask(notify);
          return allowed;
        },
      }),
    ];
  },
});
export const editorExtensions = [
  StarterKit.configure({
    document: false,
    link: { openOnClick: false, autolink: false, protocols: ['http', 'https', 'mailto'] },
  }),
  Document,
  BeatNode,
  Gap,
  Raw,
  StructureGuard,
];
