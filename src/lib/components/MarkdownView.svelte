<script lang="ts">
  import MarkdownIt from 'markdown-it';
  import DOMPurify from 'dompurify';
  let { source = '', class: className = '' }: { source?: string; class?: string } = $props();
  const md = new MarkdownIt({ html: false, linkify: false, breaks: false });
  md.renderer.rules.image = () => '<span class="image-placeholder">[รูปภาพ]</span>';
  const rendered = $derived(
    DOMPurify.sanitize(md.render(source), {
      FORBID_TAGS: ['img', 'iframe', 'script', 'style'],
      FORBID_ATTR: ['style'],
    }),
  );
</script>

<div class="markdown prose {className}">{@html rendered}</div>
