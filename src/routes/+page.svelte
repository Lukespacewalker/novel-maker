<script lang="ts">
  import { onMount } from 'svelte';
  import Library from '../lib/components/Library.svelte';
  import type { ProjectData, ProjectSummary } from '../lib/domain/types';
  import { api } from '../lib/client/api';
  import '../lib/app.css';
  let projects = $state<ProjectSummary[]>([]),
    roots = $state<string[]>([]),
    project = $state<ProjectData | null>(null),
    error = $state(''),
    ready = $state(false);
  async function init() {
    try {
      const data = await api<{ projects: ProjectSummary[]; roots: string[] }>('init');
      projects = data.projects;
      roots = data.roots;
      error = '';
      ready = true;
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    }
  }
  async function back() {
    project = null;
    await init();
  }
  onMount(init);
</script>

<svelte:head
  ><title>{project ? project.manifest.title + ' · ' : ''}Novel Maker</title><meta
    name="description"
    content="พื้นที่เขียนและอ่านนิยายส่วนตัว เก็บงานเป็น Markdown บนเครื่องของคุณ"
  /></svelte:head
>
{#if project}
  {#await import('../lib/components/Workspace.svelte')}<main class="boot">
      <p>กำลังเปิดห้องเขียน…</p>
    </main>{:then component}<component.default initial={project} onback={back} />{/await}
{:else if ready}
  <Library {projects} {roots} onopen={(p) => (project = p)} onrefresh={init} />
{:else}
  <main class="boot">
    <span class="brand-mark">N<span>·</span></span>
    <h1>Novel Maker</h1>
    {#if error}<p class="error" role="alert">{error}</p>
      <p>
        เปิดแอปผ่าน <code>bun run dev</code> หรือ <code>bun start</code> เพื่อรับ session ของเครื่องนี้
      </p>
      <button class="primary" onclick={init}>ลองเชื่อมต่ออีกครั้ง</button>{:else}<p>
        กำลังเปิดห้องเขียน…
      </p>{/if}
  </main>
{/if}
