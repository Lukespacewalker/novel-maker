<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Compartment, EditorState } from '@codemirror/state';
  import { EditorView, basicSetup } from 'codemirror';
  import { markdown } from '@codemirror/lang-markdown';
  let {
    value,
    onchange,
    readonly = false,
  }: { value: string; onchange: (value: string) => void; readonly?: boolean } = $props();
  let host: HTMLDivElement;
  let editor: EditorView | undefined;
  let last = '';
  const access = new Compartment();
  onMount(() => {
    last = value;
    editor = new EditorView({
      parent: host,
      doc: value,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.lineWrapping,
        access.of([EditorView.editable.of(!readonly), EditorState.readOnly.of(readonly)]),
        EditorView.contentAttributes.of({ 'aria-label': 'เนื้อหา Markdown' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            last = update.state.doc.toString();
            if (!update.view.composing) onchange(last);
          }
        }),
        EditorView.domEventHandlers({
          compositionend: () => {
            queueMicrotask(() => onchange(editor?.state.doc.toString() ?? ''));
          },
        }),
      ],
    });
    return () => editor?.destroy();
  });
  $effect(() => {
    if (editor && value !== last) {
      last = value;
      const next = value;
      untrack(() =>
        editor!.dispatch({ changes: { from: 0, to: editor!.state.doc.length, insert: next } }),
      );
    }
  });
  $effect(() => {
    const readOnly = readonly;
    untrack(() =>
      editor?.dispatch({
        effects: access.reconfigure([
          EditorView.editable.of(!readOnly),
          EditorState.readOnly.of(readOnly),
        ]),
      }),
    );
  });
</script>

<div class="source-editor" bind:this={host} aria-label="Markdown editor"></div>
