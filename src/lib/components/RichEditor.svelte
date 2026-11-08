<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Editor } from '@tiptap/core';
  import { editorExtensions, StructureGuard } from '../editor/extensions';
  import { toEditor, fromEditor } from '../editor/model';
  let {
    value,
    onchange,
    onselect,
    onerror,
    readonly = false,
  }: {
    value: string;
    onchange: (raw: string) => void;
    onselect: (id: string) => void;
    onerror: (message: string) => void;
    readonly?: boolean;
  } = $props();
  let host: HTMLDivElement;
  let editor: Editor | undefined;
  let last = '';
  let version = $state(0);
  function updated() {
    if (!editor) return;
    version++;
    if (editor.view.composing) return;
    try {
      last = fromEditor(editor.getJSON());
      onchange(last);
    } catch (e) {
      onerror(e instanceof Error ? e.message : 'แปลงข้อความไม่ได้');
    }
  }
  onMount(() => {
    last = value;
    editor = new Editor({
      element: host,
      extensions: [
        ...editorExtensions.filter((e) => e.name !== 'structureGuard'),
        StructureGuard.configure({
          onBlocked: () =>
            onerror(
              'ข้อความนี้ครอบคลุมโครงสร้าง Beat หรือส่วนที่เก็บเป็น Markdown กรุณาแก้เนื้อหาภายใน Beat หรือใช้โหมด Markdown',
            ),
        }),
      ],
      content: toEditor(value),
      editable: !readonly,
      editorProps: {
        attributes: { 'aria-label': 'ต้นฉบับนิยาย', role: 'textbox', 'aria-multiline': 'true' },
        handleDOMEvents: {
          compositionend: () => {
            queueMicrotask(updated);
            return false;
          },
        },
      },
      onUpdate: updated,
      onSelectionUpdate: ({ editor: e }) => {
        const pos = e.state.selection.$from;
        for (let d = pos.depth; d > 0; d--) {
          const n = pos.node(d);
          if (n.type.name === 'novelBeat') {
            onselect(n.attrs.id);
            break;
          }
        }
        version++;
      },
    });
    return () => editor?.destroy();
  });
  $effect(() => {
    const editable = !readonly;
    untrack(() => editor?.setEditable(editable, false));
  });
  $effect(() => {
    if (editor && value !== last) {
      last = value;
      const next = value;
      untrack(() => editor!.commands.setContent(toEditor(next), { emitUpdate: false }));
    }
  });
  function format(command: 'bold' | 'italic' | 'blockquote' | 'undo' | 'redo') {
    if (!editor || readonly) return;
    const chain = editor.chain().focus();
    if (command === 'bold') chain.toggleBold().run();
    if (command === 'italic') chain.toggleItalic().run();
    if (command === 'blockquote') chain.toggleBlockquote().run();
    if (command === 'undo') chain.undo().run();
    if (command === 'redo') chain.redo().run();
  }
</script>

<div class="formatbar" aria-label="จัดรูปแบบข้อความ" data-version={version}>
  <button type="button" aria-label="ตัวหนา" onclick={() => format('bold')}><b>B</b></button><button
    type="button"
    aria-label="ตัวเอียง"
    onclick={() => format('italic')}><i>I</i></button
  ><button type="button" onclick={() => format('blockquote')}>คำอ้าง</button><span></span><button
    type="button"
    onclick={() => format('undo')}>ย้อน</button
  ><button type="button" onclick={() => format('redo')}>ทำซ้ำ</button>
</div>
<div class="rich-editor" bind:this={host}></div>
