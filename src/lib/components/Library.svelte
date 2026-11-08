<script lang="ts">
  import { BookOpen, Plus, FolderOpen, ArrowRight, X, Folder } from 'lucide-svelte';
  import type { ProjectData, ProjectSummary } from '../domain/types';
  import { api } from '../client/api';
  import Modal from './Modal.svelte';
  let {
    projects,
    roots,
    onopen,
    onrefresh,
  }: {
    projects: ProjectSummary[];
    roots: string[];
    onopen: (p: ProjectData) => void;
    onrefresh: () => Promise<void>;
  } = $props();
  let modal = $state<'create' | 'open' | 'root' | null>(null),
    title = $state(''),
    folder = $state(''),
    root = $state(''),
    path = $state(''),
    error = $state(''),
    busy = $state(false);
  let folders = $state<{ name: string; path: string }[]>([]);
  function show(mode: typeof modal) {
    modal = mode;
    error = '';
    root = roots[0] ?? '';
    path = root;
    title = '';
    folder = '';
    if (mode === 'open') browse(root);
  }
  async function browse(value: string) {
    try {
      const result = await api<{ path: string; folders: typeof folders }>('directories', {
        path: value,
      });
      path = result.path;
      folders = result.folders;
    } catch (e) {
      error = (e as Error).message;
    }
  }
  async function run(work: () => Promise<ProjectData | void>) {
    busy = true;
    error = '';
    try {
      const result = await work();
      if (result) onopen(result);
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }
  async function submit() {
    await run(async () => {
      if (modal === 'create') return api<ProjectData>('create', { title, folder, root });
      if (modal === 'open') return api<ProjectData>('open', { path });
      await api('addRoot', { path });
      await onrefresh();
      modal = null;
    });
  }
</script>

<div class="library">
  <header class="library-header">
    <a href="/" class="brand"
      ><span class="brand-mark">N<span>·</span></span><strong>Novel Maker</strong></a
    ><span class="local-badge"><i></i> บนเครื่องของคุณ</span>
  </header>
  <main class="library-main">
    <div class="library-intro">
      <div>
        <p class="eyebrow">YOUR WRITING ROOM</p>
        <h1>เรื่องราวเริ่มต้นที่นี่</h1>
        <p class="muted">คิด วางโครง เขียน และกลับมาอ่าน — ในพื้นที่ของคุณ</p>
      </div>
      <button class="primary" onclick={() => show('create')}
        ><Plus size={18} /> สร้างเรื่องใหม่</button
      >
    </div>
    <div class="section-heading">
      <h2>ชั้นหนังสือ <span>{projects.length}</span></h2>
      <button class="quiet" onclick={() => show('open')}
        ><FolderOpen size={17} /> เปิด Folder</button
      >
    </div>
    {#if error && !modal}<p class="error" role="alert">{error}</p>{/if}
    <div class="bookshelf">
      {#each projects as p, i}<button
          class="book-card"
          disabled={busy}
          onclick={() => run(() => api<ProjectData>('project', { projectId: p.id }))}
        >
          <div
            class="book-cover"
            style={`--cover:${['#456357', '#b16e4c', '#6e7187', '#82704b'][i % 4]}`}
          >
            <span class="book-number">{String(i + 1).padStart(2, '0')}</span><BookOpen
              size={32}
              strokeWidth={1}
            /><strong>{p.title}</strong><span class="book-language">LOCAL MANUSCRIPT</span>
          </div>
          <div class="book-caption">
            <div>
              <strong>{p.title}</strong><small
                >{new Date(p.updated).toLocaleDateString('th-TH', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}</small
              >
            </div>
            <ArrowRight size={18} />
          </div>
        </button>{/each}
      <button class="new-book" onclick={() => show('create')}
        ><span><Plus size={26} /></span><strong>พื้นที่สำหรับเรื่องถัดไป</strong><small
          >สร้าง Folder พร้อมโครงงานเขียน</small
        ></button
      >
    </div>
    <footer class="library-footer">
      <span><Folder size={15} /> {roots[0]}</span><button
        class="text-button"
        onclick={() => show('root')}>เพิ่มตำแหน่งเก็บงาน</button
      >
    </footer>
  </main>
</div>
{#if modal}
  <Modal
    title={modal === 'create'
      ? 'สร้างเรื่องใหม่'
      : modal === 'open'
        ? 'เปิด Project'
        : 'เพิ่มตำแหน่งเก็บงาน'}
    onclose={() => (modal = null)}
  >
    <form
      onsubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {#if modal === 'create'}
        <label
          >ชื่อเรื่อง<input
            bind:value={title}
            required
            maxlength="200"
            placeholder="ชื่อเรื่องของคุณ"
          /></label
        >
        <label
          >ชื่อ Folder<input
            bind:value={folder}
            required
            maxlength="120"
            placeholder="my-first-novel"
          /><small>สร้าง Folder ใหม่ โดยไม่เขียนทับงานเดิม</small></label
        >
        <label
          >ตำแหน่งเก็บ<select bind:value={root}
            >{#each roots as r}<option value={r}>{r}</option>{/each}</select
          ></label
        >
      {:else}
        <label>Folder path<input bind:value={path} required placeholder="D:\My Novels" /></label>
        {#if modal === 'open'}<div class="button-row">
            <button type="button" onclick={() => browse(path)}>ดู Folder</button><select
              aria-label="Library root"
              onchange={(e) => browse(e.currentTarget.value)}
              >{#each roots as r}<option value={r}>{r}</option>{/each}</select
            >
          </div>
          <div class="folder-list">
            {#each folders as f}<button type="button" onclick={() => browse(f.path)}
                ><Folder size={16} />{f.name}<ArrowRight size={14} /></button
              >{/each}
          </div>
          <p class="muted">
            เลือก Folder ที่มี novel.json หากอยู่นอกตำแหน่งที่อนุญาต ให้เพิ่มตำแหน่งเก็บงานก่อน
          </p>{:else}<p class="muted">อนุญาตให้แอปเปิดและสร้าง Project ภายใน Folder นี้</p>{/if}
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <footer>
        <button type="button" onclick={() => (modal = null)}>ยกเลิก</button><button
          class="primary"
          disabled={busy}
          >{busy
            ? 'กำลังเปิด…'
            : modal === 'create'
              ? 'สร้างและเริ่มเขียน'
              : modal === 'open'
                ? 'เปิด Project นี้'
                : 'เพิ่มตำแหน่ง'}</button
        >
      </footer>
    </form>
  </Modal>
{/if}
