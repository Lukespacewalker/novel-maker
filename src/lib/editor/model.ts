import { getSchema, type JSONContent } from '@tiptap/core';
import { editorExtensions } from './extensions';
import StarterKit from '@tiptap/starter-kit';
import { MarkdownManager } from '@tiptap/markdown';
import MarkdownIt from 'markdown-it';
import { parseChapter } from '../codec/chapter';
const manager = new MarkdownManager({ extensions: [StarterKit] });
const lexer = new MarkdownIt({ html: true });
const schema = getSchema(editorExtensions);
function bodyNodes(raw: string): JSONContent[] {
  const lines = raw.split('\n'),
    starts = [0];
  for (let i = 0; i < lines.length; i++) starts.push(starts[i] + lines[i].length + 1);
  const tokens = lexer.parse(raw, {}),
    spans: { start: number; end: number }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.level !== 0 || !t.map) continue;
    const inline = tokens[i + 1];
    if (
      ['html_block', 'fence', 'table_open', 'code_block'].includes(t.type) ||
      (inline?.type === 'inline' &&
        inline.children?.some((c) => c.type === 'html_inline' || c.type === 'image'))
    ) {
      const start = starts[t.map[0]],
        end = Math.min(raw.length, starts[t.map[1]]);
      if (!spans.some((s) => start < s.end)) spans.push({ start, end });
    }
  }
  const nodes: JSONContent[] = [];
  let pos = 0;
  const add = (text: string) => {
    if (text.trim()) nodes.push(...(manager.parse(text).content ?? []));
  };
  for (const span of spans) {
    add(raw.slice(pos, span.start));
    nodes.push({ type: 'rawBlock', attrs: { raw: raw.slice(span.start, span.end) } });
    pos = span.end;
  }
  add(raw.slice(pos));
  return nodes.length ? nodes : [{ type: 'paragraph' }];
}
function serializeBody(content: JSONContent[]) {
  return content
    .map((node) =>
      node.type === 'rawBlock'
        ? String(node.attrs?.raw ?? '')
        : manager.serialize({ type: 'doc', content: [node] }) + '\n\n',
    )
    .join('')
    .replace(/\n+$/, '\n');
}
function rich(body: string, id: string, before: string, after: string): JSONContent {
  const content = bodyNodes(body).map((n) => schema.nodeFromJSON(n).toJSON());
  return {
    type: 'novelBeat',
    attrs: { id, before, after, original: body, baseline: JSON.stringify(content) },
    content,
  };
}
export function toEditor(raw: string): JSONContent {
  const doc = parseChapter(raw);
  if (doc.diagnostics.length) throw new Error(doc.diagnostics.join('\n'));
  if (!doc.beats.length) {
    return {
      type: 'doc',
      content: [
        ...(doc.contentStart
          ? [{ type: 'sourceGap', attrs: { raw: raw.slice(0, doc.contentStart) } }]
          : []),
        rich(raw.slice(doc.contentStart), 'document', '', ''),
      ],
    };
  }
  const nodes: JSONContent[] = [];
  let pos = 0;
  for (const b of doc.beats) {
    if (b.start > pos) nodes.push({ type: 'sourceGap', attrs: { raw: raw.slice(pos, b.start) } });
    nodes.push(rich(b.body, b.id, raw.slice(b.start, b.bodyStart), raw.slice(b.bodyEnd, b.end)));
    pos = b.end;
  }
  if (pos < raw.length) nodes.push({ type: 'sourceGap', attrs: { raw: raw.slice(pos) } });
  return { type: 'doc', content: nodes };
}
export function fromEditor(doc: JSONContent): string {
  return (doc.content ?? [])
    .map((node) => {
      if (node.type === 'sourceGap') return String(node.attrs?.raw ?? '');
      if (node.type !== 'novelBeat') throw new Error('ข้อความอยู่นอก Beat กรุณาตรวจ Markdown');
      const a = node.attrs!,
        content = node.content ?? [];
      return (
        a.before +
        (JSON.stringify(content) === a.baseline ? a.original : serializeBody(content)) +
        a.after
      );
    })
    .join('');
}
