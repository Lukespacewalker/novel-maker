<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import {
    ArrowLeft,
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    BookOpen,
    PenLine,
    Code,
    PanelLeft,
    PanelRight,
    Plus,
    Sparkles,
    History,
    Settings2,
    Maximize2,
    Minimize2,
    Download,
    Upload,
    Trash2,
    Check,
    LoaderCircle,
    X,
    ArrowUp,
    ArrowDown,
    Scissors,
    Merge,
    FileText,
    Users,
    Globe2,
    Search,
  } from 'lucide-svelte';
  import type {
    DocumentData,
    ProjectData,
    Proposal,
    ProviderStatus,
    Revision,
    ContextItem,
  } from '../domain/types';
  import { parseChapter, outlineBeats, exportMarkdown } from '../codec/chapter';
  import { api, requestId } from '../client/api';
  import { getDraft, putDraft, deleteDraft, type Draft } from '../client/drafts';
  import MarkdownView from './MarkdownView.svelte';
  import Modal from './Modal.svelte';
  let { initial, onback }: { initial: ProjectData; onback: () => Promise<void> } = $props();
  let project = $state(untrack(() => initial)),
    current = $state<DocumentData | null>(null),
    raw = $state(''),
    outline = $state<DocumentData | null>(null),
    beatId = $state('');
  let mode = $state<'write' | 'source' | 'read'>('write'),
    section = $state<'chapters' | 'planning'>('chapters'),
    sideTab = $state<'outline' | 'ai'>('outline'),
    search = $state('');
  let dirty = $state(false),
    saving = $state(false),
    busy = $state(false),
    locked = $state(false),
    error = $state(''),
    notice = $state(''),
    conflict = $state<DocumentData | null>(null),
    recovery = $state<Draft | null>(null);
  let leftOpen = $state(false),
    rightOpen = $state(false),
    focus = $state(false),
    editorKey = $state(0),
    fontSize = $state(19),
    lineHeight = $state(1.9),
    theme = $state<'paper' | 'dark'>('paper'),
    readerFont = $state<'serif' | 'sans'>('serif');
  let modal = $state<
      'new' | 'history' | 'settings' | 'context' | 'trash' | 'import' | 'split' | 'rename' | null
    >(null),
    newKind = $state<'chapter' | 'character' | 'lore'>('chapter'),
    newTitle = $state(''),
    splitIndex = $state(1),
    inbound = $state<{ title: string; beatId: string }[]>([]);
  let revisions = $state<Revision[]>([]),
    revision = $state<
      | (Revision & {
          files: { path: string; beforeText: string | null; afterText: string | null }[];
        })
      | null
    >(null);
  let importText = $state(''),
    importTitle = $state(''),
    importData = $state<{ id: string; chapter: string; title: string } | null>(null);
  let providers = $state<ProviderStatus[]>([]),
    provider = $state<'openai' | 'grok'>('openai'),
    model = $state(''),
    loginUrl = $state(''),
    instruction = $state(''),
    runKind = $state<'draft' | 'review'>('draft'),
    extraDocs = $state<string[]>([]),
    includePrevious = $state(true);
  let context = $state<{ items: ContextItem[]; hash: string; diagnostics: string[] } | null>(null),
    runs = $state<Proposal[]>([]),
    activeRun = $state<Proposal | null>(null),
    aiBusy = $state(false);
  const tabId = crypto.randomUUID();
  let readingArea: HTMLElement;
  const bookmarkKey = (id: string) => `novel:reading:${pid()}:${id}`;
  function rememberReading() {
    if (mode === 'read' && current && readingArea) {
      try {
        localStorage.setItem(bookmarkKey(current.id), String(readingArea.scrollTop));
      } catch {
        /* Reading still works without browser storage. */
      }
    }
  }
  async function restoreReading() {
    await tick();
    if (!readingArea || !current) return;
    let top = 0;
    if (mode === 'read') {
      try {
        top = Number(localStorage.getItem(bookmarkKey(current.id))) || 0;
      } catch {}
    }
    readingArea.scrollTo({ top, behavior: 'instant' });
  }
  async function reclaim() {
    await guarded(async () => {
      if (!current) return;
      await api('claim', { projectId: pid(), documentId: current.id, tabId });
      locked = false;
      notice = 'แก้ไขในแท็บนี้ได้แล้ว';
      await poll();
    });
  }
  let saveTimer: ReturnType<typeof setTimeout> | undefined,
    savePromise: Promise<boolean> | null = null,
    alive = true,
    polling = false;
  const parsed = $derived(parseChapter(raw)),
    plans = $derived(outline ? outlineBeats(outline.raw) : []),
    selectedBeat = $derived(parsed.beats.find((b) => b.id === beatId)),
    selectedPlan = $derived(plans.find((b) => b.id === beatId));
  const currentChapter = $derived(
    project.manifest.chapters.find((c) => c.chapterId === current?.id),
  );
  const paragraphs = $derived(selectedBeat?.body.split(/\n\s*\n/).filter((p) => p.trim()) ?? []);
  const providerInfo = $derived(providers.find((p) => p.id === provider));
  const characters = $derived(
    project.documents.filter((d) => d.kind === 'character' || d.kind === 'lore'),
  );
  const words = $derived(
    [
      ...new Intl.Segmenter('th', { granularity: 'word' }).segment(
        parsed.beats.length ? parsed.beats.map((b) => b.body).join('\n') : raw,
      ),
    ].filter((p) => p.isWordLike).length,
  );
  const characterCount = $derived(
    Array.from(parsed.beats.length ? parsed.beats.map((b) => b.body).join('\n') : raw).length,
  );
  const cleanReading = $derived.by(() => {
    try {
      return exportMarkdown(raw);
    } catch {
      return raw;
    }
  });
  const pid = () => project.manifest.projectId;
  const draftKey = (id = current?.id) => pid() + ':' + id;
  const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
  function beatLabel(id: string) {
    const b = parsed.beats.find((b) => b.id === id);
    if (!b) return 'Beat';
    const scene =
      parsed.markers.filter((m) => m.kind === 'scene').findIndex((m) => m.id === b.sceneId) + 1;
    const number =
      parsed.beats.filter((v) => v.sceneId === b.sceneId).findIndex((v) => v.id === id) + 1;
    const title = (plans.find((p) => p.id === id)?.title ?? 'ยังไม่ตั้งชื่อ')
      .replace(/^Beat\s+\d+(?:\.\d+)?\s*[—–-]?\s*/i, '')
      .replace(/^Beat\s+/i, '');
    return `Beat ${scene}.${number} — ${title}`;
  }
  async function guarded(fn: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await fn();
    } catch (e) {
      error = message(e);
    } finally {
      busy = false;
    }
  }
  function changed(next: string) {
    if (locked) return;
    raw = next;
    dirty = next !== current?.raw;
    notice = '';
    clearTimeout(saveTimer);
    if (current)
      void putDraft(draftKey(), {
        raw: next,
        baseHash: current.hash,
        updated: new Date().toISOString(),
      }).catch(() => {
        error = 'เก็บ recovery draft ใน Browser ไม่ได้ กรุณาบันทึกหรือดาวน์โหลดสำเนา';
      });
    saveTimer = setTimeout(() => void save(), 800);
  }
  async function save(): Promise<boolean> {
    clearTimeout(saveTimer);
    if (savePromise) {
      await savePromise;
      if (dirty && !conflict) return save();
      return !dirty;
    }
    if (!dirty) return true;
    if (!current || conflict || recovery || locked) return false;
    const doc = current,
      snapshot = raw;
    saving = true;
    savePromise = (async () => {
      try {
        const saved = await api<DocumentData>('save', {
          projectId: pid(),
          documentId: doc.id,
          raw: snapshot,
          expectedHash: doc.hash,
          tabId,
          requestId: requestId(),
        });
        if (current?.id === doc.id) {
          current = saved;
          dirty = raw !== snapshot;
          if (!dirty) await deleteDraft(draftKey(doc.id));
        }
        return true;
      } catch (e) {
        error = message(e);
        if (error.startsWith('CONFLICT'))
          conflict = await api<DocumentData>('read', { projectId: pid(), documentId: doc.id });
        if (error.startsWith('LOCKED')) locked = true;
        return false;
      } finally {
        saving = false;
        savePromise = null;
      }
    })();
    const result = await savePromise;
    if (result && dirty) return save();
    return result;
  }
  async function persistState() {
    await api('state', {
      projectId: pid(),
      value: { documentId: current?.id, mode, fontSize, lineHeight, theme, readerFont, beatId },
    });
  }
  async function loadDocument(id: string) {
    if (current?.id === id) return;
    if (!(await save())) return;
    rememberReading();
    if (current && !locked)
      await api('claim', { projectId: pid(), documentId: current.id, tabId, release: true }).catch(
        () => {},
      );
    const doc = await api<DocumentData>('read', { projectId: pid(), documentId: id });
    current = doc;
    raw = doc.raw;
    dirty = false;
    conflict = null;
    recovery = null;
    locked = false;
    extraDocs = [];
    outline = null;
    editorKey++;
    try {
      await api('claim', { projectId: pid(), documentId: id, tabId });
    } catch (e) {
      locked = true;
      notice = message(e);
    }
    if (doc.kind === 'chapter')
      outline = await api<DocumentData>('read', { projectId: pid(), documentId: 'outline_' + id });
    beatId = parseChapter(raw).beats[0]?.id ?? '';
    if (doc.diagnostics.length) mode = 'source';
    const draft = await getDraft(draftKey(id)).catch(() => null);
    if (draft && draft.raw !== doc.raw) recovery = draft;
    runs = await api<Proposal[]>('runList', { projectId: pid(), documentId: id }).catch(() => []);
    activeRun = runs[0] ?? null;
    leftOpen = false;
    await persistState();
    await restoreReading();
  }
  async function refresh() {
    project = await api<ProjectData>('project', { projectId: pid() });
  }
  async function reload() {
    if (!current) return;
    const doc = await api<DocumentData>('read', { projectId: pid(), documentId: current.id });
    current = doc;
    raw = doc.raw;
    dirty = false;
    conflict = null;
    recovery = null;
    editorKey++;
    await deleteDraft(draftKey());
    if (current.kind === 'chapter')
      outline = await api<DocumentData>('read', {
        projectId: pid(),
        documentId: 'outline_' + current.id,
      });
  }
  async function chooseMode(next: typeof mode) {
    if (next === 'write' && parsed.diagnostics.length) {
      error = 'แก้ marker ใน Markdown ก่อนกลับเข้าโหมดเขียน';
      return;
    }
    rememberReading();
    mode = next;
    await persistState();
    await restoreReading();
  }
  async function selectBeat(id: string) {
    beatId = id;
    await tick();
    const element = document.querySelector<HTMLElement>(`[data-beat="${id}"]`);
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  async function structure(
    kind: 'split' | 'merge' | 'copy' | 'up' | 'down' | 'addBeat' | 'addScene',
  ) {
    await guarded(async () => {
      if (!current || !outline || !(await save())) return;
      let offset = 0;
      if (kind === 'split') {
        const body = selectedBeat!.body;
        const matches = [...body.matchAll(/\n\s*\n/g)];
        offset = matches[splitIndex - 1]
          ? matches[splitIndex - 1].index! + matches[splitIndex - 1][0].length
          : body.length;
      }
      const result = await api<DocumentData>('structure', {
        projectId: pid(),
        documentId: current.id,
        expectedHash: current.hash,
        outlineHash: outline.hash,
        beatId,
        kind,
        offset,
        tabId,
        requestId: requestId(),
        title: kind === 'addScene' ? 'Scene ใหม่' : undefined,
      });
      current = result;
      raw = result.raw;
      outline = await api<DocumentData>('read', {
        projectId: pid(),
        documentId: 'outline_' + current.id,
      });
      editorKey++;
      modal = null;
    });
  }
  function startNew(kind: typeof newKind) {
    newKind = kind;
    newTitle = '';
    modal = 'new';
  }
  async function createDocument() {
    await guarded(async () => {
      if (!(await save())) return;
      const before = new Set(project.documents.map((d) => d.id));
      project = await api<ProjectData>(newKind === 'chapter' ? 'addChapter' : 'addEntity', {
        projectId: pid(),
        title: newTitle,
        kind: newKind,
        requestId: requestId(),
      });
      const created = project.documents.find((d) => !before.has(d.id) && d.kind === newKind);
      modal = null;
      if (created) await loadDocument(created.id);
    });
  }
  async function history() {
    await guarded(async () => {
      if (!(await save())) return;
      revisions = await api<Revision[]>('history', { projectId: pid() });
      revision = null;
      modal = 'history';
    });
  }
  async function restore() {
    await guarded(async () => {
      if (!revision) return;
      await api('restore', { projectId: pid(), revisionId: revision.id, tabId });
      await refresh();
      if (current && project.documents.some((d) => d.id === current!.id)) await reload();
      else {
        current = null;
        await loadDocument(project.documents.find((d) => d.kind === 'chapter')?.id ?? 'plots');
      }
      modal = null;
      notice = 'ย้อนคืนแล้ว และเก็บประวัติก่อนย้อนคืนไว้';
    });
  }
  async function exportFile(all = false) {
    await guarded(async () => {
      if (!(await save())) return;
      const text = await api<string>('export', {
        projectId: pid(),
        documentId: all ? undefined : current?.id,
      });
      download(text, (all ? project.manifest.title : (current?.title ?? 'draft')) + '.md');
    });
  }
  function download(text: string, name: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name.replace(/[<>:"/\\|?*]/g, '-');
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function trashPreview() {
    await guarded(async () => {
      if (!current || !(await save())) return;
      inbound = await api('references', { projectId: pid(), entityId: current.id });
      modal = 'trash';
    });
  }
  async function trash() {
    await guarded(async () => {
      if (!current) return;
      await api('trash', {
        projectId: pid(),
        documentId: current.id,
        expectedHash: current.hash,
        tabId,
      });
      await deleteDraft(draftKey());
      current = null;
      raw = '';
      await refresh();
      modal = null;
      await loadDocument(project.documents.find((d) => d.kind === 'chapter')?.id ?? 'plots');
      notice = 'เก็บในถังแล้ว กู้คืนได้จากประวัติ';
    });
  }
  async function setRef(entityId: string, checked: boolean) {
    await guarded(async () => {
      if (!current || !outline || !selectedPlan) return;
      const refs = selectedPlan.refs.filter((r) => r.entityId !== entityId);
      if (checked) refs.push({ entityId });
      outline = await api<DocumentData>('setRefs', {
        projectId: pid(),
        documentId: current.id,
        beatId,
        refs,
        expectedHash: outline.hash,
        tabId,
      });
    });
  }
  async function loadProviders() {
    providers = await api<ProviderStatus[]>('providers');
    if (providers.find((p) => p.id === 'openai')?.ready) loginUrl = '';
    const models = providers.find((p) => p.id === provider)?.models ?? [];
    if (!models.some((m) => m.id === model)) model = models[0]?.id ?? '';
  }
  async function settings() {
    modal = 'settings';
    await guarded(loadProviders);
  }
  async function connect(newAccount = false) {
    await guarded(async () => {
      const result = await api<{ url: string }>('oauthStart', { newAccount });
      loginUrl = result.url;
    });
  }
  async function updateStatus(status: string) {
    await guarded(async () => {
      if (current && (await save()))
        project = await api('updateChapter', {
          projectId: pid(),
          documentId: current.id,
          tabId,
          status,
        });
    });
  }
  async function moveChapter(direction: number) {
    await guarded(async () => {
      if (!current || !(await save())) return;
      project = await api('updateChapter', {
        projectId: pid(),
        documentId: current.id,
        tabId,
        direction,
      });
    });
  }
  async function previewContext() {
    await guarded(async () => {
      if (!current || !beatId || !(await save())) return;
      context = await api('previewContext', {
        projectId: pid(),
        documentId: current.id,
        beatId,
        extraDocs,
        includePrevious,
      });
      modal = 'context';
    });
  }
  async function startRun() {
    await guarded(async () => {
      if (!context || !current || !providerInfo?.ready) return;
      const run = await api<Proposal>('runStart', {
        projectId: pid(),
        documentId: current.id,
        beatId,
        extraDocs,
        includePrevious,
        contextHash: context.hash,
        provider,
        model,
        instruction,
        kind: runKind,
      });
      activeRun = run;
      runs = [run, ...runs];
      modal = null;
      sideTab = 'ai';
      aiBusy = true;
    });
  }
  async function applyRun() {
    await guarded(async () => {
      if (!activeRun || !current || !(await save())) return;
      await api('runApply', { projectId: pid(), runId: activeRun.id, tabId });
      await reload();
      activeRun = { ...activeRun, accepted: true };
      notice = 'รับข้อความ AI แล้ว ย้อนคืนได้จากประวัติ';
    });
  }
  async function poll() {
    if (polling || !alive || !current) return;
    polling = true;
    try {
      if (!locked) await api('claim', { projectId: pid(), documentId: current.id, tabId });
      if (!saving && !conflict && !recovery) {
        const disk = await api<DocumentData>('read', { projectId: pid(), documentId: current.id });
        if (disk.hash !== current.hash) conflict = disk;
      }
      if (activeRun) {
        activeRun = await api<Proposal>('runGet', { projectId: pid(), runId: activeRun.id });
        aiBusy = ['queued', 'running'].includes(activeRun.status);
      }
      if (modal === 'settings' && loginUrl) await loadProviders();
    } catch (e) {
      if (message(e).startsWith('LOCKED')) locked = true;
      else error = message(e);
    } finally {
      polling = false;
    }
  }
  onMount(() => {
    void guarded(async () => {
      const state = await api<Record<string, unknown>>('state', { projectId: pid() });
      if (state.mode === 'write' || state.mode === 'source' || state.mode === 'read')
        mode = state.mode;
      if (typeof state.fontSize === 'number') fontSize = Math.max(14, Math.min(28, state.fontSize));
      if (typeof state.lineHeight === 'number')
        lineHeight = Math.max(1.4, Math.min(2.4, state.lineHeight));
      if (state.theme === 'dark') theme = 'dark';
      if (state.readerFont === 'sans') readerFont = 'sans';
      await loadDocument(
        project.documents.some((d) => d.id === state.documentId)
          ? String(state.documentId)
          : (project.manifest.chapters[0]?.chapterId ?? 'plots'),
      );
      void loadProviders().catch(() => {});
    });
    const timer = setInterval(poll, 5000);
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty || saving) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', unload);
    return () => {
      alive = false;
      clearInterval(timer);
      clearTimeout(saveTimer);
      window.removeEventListener('beforeunload', unload);
      if (current)
        void api('claim', { projectId: pid(), documentId: current.id, tabId, release: true }).catch(
          () => {},
        );
    };
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      void save();
    }
    if (e.key === 'Escape') {
      leftOpen = false;
      rightOpen = false;
    }
  }}
/>
<div class="workspace" class:focus-mode={focus} class:reading={mode === 'read'} data-theme={theme}>
  <header class="workspace-header">
    <button
      class="icon-button"
      aria-label="กลับชั้นหนังสือ"
      onclick={() =>
        guarded(async () => {
          if (await save()) await onback();
        })}><ArrowLeft size={19} /></button
    ><span class="header-divider"></span>
    <div class="project-heading">
      <strong>{project.manifest.title}</strong><small>ห้องเขียนส่วนตัว</small>
    </div>
    <div class="save-state" aria-live="polite">
      {#if saving}<LoaderCircle size={14} class="spin" /> กำลังบันทึก{:else if conflict}<span
          class="warning-dot"
        ></span> ไฟล์เปลี่ยน{:else if locked}เปิดอ่านในแท็บนี้{:else if dirty}<span
          class="warning-dot"
        ></span> ยังไม่บันทึก{:else}<Check size={14} /> บันทึกแล้ว{/if}
    </div>
    <div class="header-actions">
      <button
        class="icon-button"
        aria-label="ประวัติและกู้คืน"
        title="ประวัติและกู้คืน"
        onclick={history}><History size={18} /></button
      ><button
        class="icon-button"
        aria-label="ตั้งค่าและเชื่อมต่อ AI"
        title="ตั้งค่าและเชื่อมต่อ AI"
        onclick={settings}><Settings2 size={18} /></button
      ><button
        class="icon-button"
        aria-label={focus ? 'ออกจากโหมดสมาธิ' : 'โหมดสมาธิ'}
        onclick={() => (focus = !focus)}
        >{#if focus}<Minimize2 size={18} />{:else}<Maximize2 size={18} />{/if}</button
      >
    </div>
  </header>
  <div class="workspace-body">
    {#if leftOpen || rightOpen}<button
        class="drawer-scrim"
        aria-label="ปิดแผงด้านข้าง"
        onclick={() => {
          leftOpen = false;
          rightOpen = false;
        }}
      ></button>{/if}
    <aside class="navigation" class:mobile-open={leftOpen} aria-label="เอกสารในเรื่อง">
      <div class="navigation-heading">
        <p class="eyebrow">MANUSCRIPT</p>
        <button
          class="icon-button mobile-close"
          aria-label="ปิดสารบัญ"
          onclick={() => (leftOpen = false)}><X size={17} /></button
        >
      </div>
      <div class="segmented navigation-tabs">
        <button class:active={section === 'chapters'} onclick={() => (section = 'chapters')}
          >บทนิยาย</button
        ><button class:active={section === 'planning'} onclick={() => (section = 'planning')}
          >วางเรื่อง</button
        >
      </div>
      <label class="search-box"
        ><Search size={15} /><input
          aria-label="ค้นหาเอกสาร"
          placeholder="ค้นหาเอกสาร"
          bind:value={search}
        /></label
      >
      <nav class="document-list">
        {#if section === 'chapters'}
          {#each project.manifest.chapters.filter((c) => c.title.includes(search)) as chapter, i}
            <button
              class="chapter-nav"
              class:active={current?.id === chapter.chapterId}
              onclick={() => guarded(() => loadDocument(chapter.chapterId))}
              ><span class="chapter-number">{String(i + 1).padStart(2, '0')}</span><span
                >{chapter.title}<small
                  >{chapter.status === 'done'
                    ? 'เสร็จแล้ว'
                    : chapter.status === 'review'
                      ? 'รอตรวจ'
                      : 'ฉบับร่าง'}</small
                ></span
              >{#if chapter.status === 'done'}<Check size={14} />{/if}</button
            >
            {#if current?.id === chapter.chapterId}<div class="beat-nav">
                {#each parsed.beats as beat, j}{#if j === 0 || parsed.beats[j - 1].sceneId !== beat.sceneId}<p
                    >
                      Scene {parsed.markers
                        .filter((m) => m.kind === 'scene')
                        .findIndex((m) => m.id === beat.sceneId) + 1}
                    </p>{/if}<button
                    class:active={beatId === beat.id}
                    onclick={() => selectBeat(beat.id)}
                    ><span class="beat-dot"></span><span>{beatLabel(beat.id)}</span></button
                  >{/each}
              </div>{/if}
          {/each}
          <button class="add-document" onclick={() => startNew('chapter')}
            ><Plus size={16} /> เพิ่มบท</button
          >
        {:else}
          {#each ['plot', 'outline', 'character', 'lore', 'agents'] as kind}<p class="nav-label">
              {(
                {
                  plot: 'โครงเรื่อง',
                  outline: 'โครงบท',
                  character: 'ตัวละคร',
                  lore: 'โลกและข้อมูล',
                  agents: 'คำแนะนำ AI',
                } as Record<string, string>
              )[kind]}
            </p>
            {#each project.documents.filter((d) => d.kind === kind && d.title.includes(search)) as doc}<button
                class="document-nav"
                class:active={current?.id === doc.id}
                onclick={() => guarded(() => loadDocument(doc.id))}
                >{#if kind === 'character'}<Users size={15} />{:else if kind === 'lore'}<Globe2
                    size={15}
                  />{:else}<FileText size={15} />{/if}<span>{doc.title}</span></button
              >{/each}{#if kind === 'character' || kind === 'lore'}<button
                class="add-document"
                onclick={() => startNew(kind as 'character' | 'lore')}
                ><Plus size={15} /> เพิ่ม{kind === 'character' ? 'ตัวละคร' : 'ข้อมูลโลก'}</button
              >{/if}{/each}
        {/if}
      </nav>
      <footer class="navigation-footer">
        <button
          class="quiet"
          onclick={() => {
            importText = '';
            importTitle = '';
            importData = null;
            modal = 'import';
          }}><Upload size={15} /> นำเข้า Markdown</button
        ><button class="quiet" onclick={() => exportFile(true)}
          ><Download size={15} /> ส่งออกทั้งเรื่อง</button
        ><small title={project.path}>{project.path}</small>
      </footer>
    </aside>
    <main class="writing-area" bind:this={readingArea} onscroll={rememberReading}>
      <div class="editor-topbar">
        <button
          class="icon-button mobile-toggle"
          aria-label="เปิดสารบัญ"
          onclick={() => (leftOpen = !leftOpen)}><PanelLeft size={18} /></button
        >
        <div class="segmented mode-switch">
          <button class:active={mode === 'write'} onclick={() => chooseMode('write')}
            ><PenLine size={15} /> เขียน</button
          ><button class:active={mode === 'source'} onclick={() => chooseMode('source')}
            ><Code size={15} /> Markdown</button
          ><button class:active={mode === 'read'} onclick={() => chooseMode('read')}
            ><BookOpen size={15} /> อ่าน</button
          >
        </div>
        <button
          class="icon-button context-toggle"
          aria-label="เปิด Outline และ AI"
          onclick={() => (rightOpen = !rightOpen)}><PanelRight size={18} /></button
        >
      </div>
      {#if error}<div class="message error" role="alert">
          <span>{error}</span><button
            class="icon-button"
            aria-label="ปิดข้อความ"
            onclick={() => (error = '')}><X size={16} /></button
          >
        </div>{/if}
      {#if notice}<div class="message notice" role="status">
          <span>{notice}</span><button
            class="icon-button"
            aria-label="ปิดข้อความ"
            onclick={() => (notice = '')}><X size={16} /></button
          >
        </div>{/if}
      {#if conflict}<div class="conflict-banner">
          <strong>ไฟล์บนเครื่องเปลี่ยนไปแล้ว</strong>
          <p>ข้อความที่คุณกำลังแก้ยังอยู่ เปรียบเทียบก่อนเลือกเวอร์ชันที่จะเก็บ</p>
          <div class="button-row">
            <button onclick={() => download(raw, 'draft-backup.md')}>ดาวน์โหลดฉบับของฉัน</button
            ><button onclick={() => guarded(reload)}>ใช้ไฟล์บนเครื่อง</button><button
              onclick={() => {
                current = conflict;
                conflict = null;
                dirty = true;
                notice = 'ตรวจข้อความใน editor แล้วกดบันทึก เมื่อพร้อมใช้ฉบับนี้';
              }}>ใช้ฉบับของฉันเป็นฐานแก้ต่อ</button
            >
          </div>
          <details>
            <summary>ดูไฟล์บนเครื่อง</summary>
            <pre>{conflict.raw}</pre>
          </details>
        </div>{/if}
      {#if recovery}<div class="conflict-banner">
          <strong>พบข้อความที่ยังไม่บันทึกจากครั้งก่อน</strong>
          <p>
            {new Date(recovery.updated).toLocaleString('th-TH')}{recovery.baseHash !== current?.hash
              ? ' · ไฟล์ต้นฉบับเปลี่ยนแล้ว กรุณาเปรียบเทียบ'
              : ''}
          </p>
          <div class="button-row">
            <button
              onclick={() => {
                const draft = recovery!;
                recovery = null;
                raw = draft.raw;
                dirty = true;
                editorKey++;
                if (draft.baseHash !== current?.hash) conflict = current;
              }}>เปิดร่างที่กู้คืน</button
            ><button
              onclick={() => {
                download(recovery!.raw, 'recovered-draft.md');
              }}>ดาวน์โหลดร่าง</button
            ><button
              onclick={() =>
                guarded(async () => {
                  recovery = null;
                  await deleteDraft(draftKey());
                })}>ใช้ไฟล์ที่บันทึกแล้ว</button
            >
          </div>
        </div>{/if}
      {#if locked}<div class="message warning">
          <span>อีกแท็บกำลังแก้เอกสารนี้อยู่ ปิดเอกสารในแท็บนั้นแล้วลองรับสิทธิ์แก้ไข</span><button
            onclick={reclaim}
            disabled={busy}>แก้ไขในแท็บนี้</button
          >
        </div>{/if}
      {#if current}
        <div class="document-heading">
          <div>
            <p class="eyebrow">
              {current.kind === 'chapter'
                ? 'CHAPTER ' +
                  String(
                    project.manifest.chapters.findIndex((c) => c.chapterId === current!.id) + 1,
                  ).padStart(2, '0')
                : current.kind.toUpperCase()}
            </p>
            {#if mode !== 'read'}<h1>{current.title}</h1>{/if}
          </div>
          <div class="document-actions">
            {#if currentChapter}<button
                class="icon-button"
                aria-label="เลื่อนบทขึ้น"
                disabled={locked || project.manifest.chapters.indexOf(currentChapter) === 0}
                onclick={() => moveChapter(-1)}><ArrowUp size={15} /></button
              ><button
                class="icon-button"
                aria-label="เลื่อนบทลง"
                disabled={locked ||
                  project.manifest.chapters.indexOf(currentChapter) ===
                    project.manifest.chapters.length - 1}
                onclick={() => moveChapter(1)}><ArrowDown size={15} /></button
              ><select
                aria-label="สถานะบท"
                value={currentChapter.status}
                onchange={(e) => updateStatus(e.currentTarget.value)}
                ><option value="draft">ฉบับร่าง</option><option value="review">รอตรวจ</option
                ><option value="done">เสร็จแล้ว</option></select
              ><button
                class="icon-button"
                aria-label="เปลี่ยนชื่อบท"
                onclick={() => {
                  newTitle = current!.title;
                  modal = 'rename';
                }}><PenLine size={15} /></button
              >{/if}<button
              class="icon-button"
              aria-label="ส่งออกเอกสารนี้"
              onclick={() => exportFile()}><Download size={16} /></button
            >{#if ['chapter', 'character', 'lore'].includes(current.kind)}<button
                class="icon-button"
                aria-label="เก็บเอกสารในถัง"
                onclick={trashPreview}><Trash2 size={16} /></button
              >{/if}
          </div>
        </div>
        {#if parsed.diagnostics.length}<div class="message warning">
            <span>ตรวจพบโครงสร้างที่ต้องแก้: {parsed.diagnostics.join(' · ')}</span><button
              onclick={() => (mode = 'source')}>เปิด Markdown</button
            >
          </div>{/if}
        {#if mode === 'read'}
          <div class="reader-controls">
            <label
              >ขนาดตัวอักษร<input
                type="range"
                min="14"
                max="28"
                bind:value={fontSize}
                onchange={persistState}
              /></label
            ><label
              >ระยะบรรทัด<select bind:value={lineHeight} onchange={persistState}
                ><option value={1.6}>กระชับ</option><option value={1.9}>สบายตา</option><option
                  value={2.2}>โปร่ง</option
                ></select
              ></label
            ><label
              >ตัวอักษร<select bind:value={readerFont} onchange={persistState}
                ><option value="serif">Serif</option><option value="sans">Sans</option></select
              ></label
            ><button
              onclick={() => {
                theme = theme === 'paper' ? 'dark' : 'paper';
                void persistState();
              }}>{theme === 'paper' ? 'พื้นมืด' : 'กระดาษ'}</button
            >
          </div>
          <article
            class="reader-page"
            style={`--reading-size:${fontSize}px;--reading-leading:${lineHeight};--reading-font:${readerFont === 'serif' ? "Georgia, 'Leelawadee UI', serif" : "'Leelawadee UI', sans-serif"}`}
          >
            <MarkdownView source={cleanReading} />
          </article>
          {#if currentChapter}{@const i = project.manifest.chapters.indexOf(currentChapter)}
            <div class="chapter-pagination">
              <button
                disabled={i === 0}
                onclick={() =>
                  guarded(() => loadDocument(project.manifest.chapters[i - 1].chapterId))}
                ><ChevronLeft size={16} /> บทก่อนหน้า</button
              ><span>{i + 1} / {project.manifest.chapters.length}</span><button
                disabled={i === project.manifest.chapters.length - 1}
                onclick={() =>
                  guarded(() => loadDocument(project.manifest.chapters[i + 1].chapterId))}
                >บทถัดไป <ChevronRight size={16} /></button
              >
            </div>{/if}
        {:else}
          <div class="editor-surface">
            {#key current.id + ':' + editorKey + ':' + mode}{#if mode === 'source'}{#await import('./SourceEditor.svelte') then component}<component.default
                    value={raw}
                    onchange={changed}
                    readonly={locked || !!recovery}
                  />{/await}{:else if !parsed.diagnostics.length}{#await import('./RichEditor.svelte') then component}<component.default
                    value={raw}
                    onchange={changed}
                    onselect={(id) => (beatId = id)}
                    onerror={(m) => {
                      error = m;
                    }}
                    readonly={locked || !!recovery}
                  />{/await}{/if}{/key}
          </div>
        {/if}
        <footer class="editor-footer">
          <span
            >{characterCount.toLocaleString('th-TH')} อักขระ · ประมาณ {words.toLocaleString(
              'th-TH',
            )} คำ <span class="dot-separator">·</span>
            {parsed.beats.length} Beat</span
          ><span
            >{mode === 'source' ? 'Markdown' : 'UTF-8'} <span class="dot-separator">·</span> เก็บบนเครื่อง</span
          ><button
            class="text-button"
            disabled={!dirty || saving || locked || !!conflict}
            onclick={() => save()}>บันทึก <kbd>Ctrl S</kbd></button
          >
        </footer>
      {:else}<div class="empty-state">
          <BookOpen size={32} />
          <p>เลือกเอกสารเพื่อเริ่มเขียน</p>
        </div>{/if}
    </main>
    <aside class="context-panel" class:mobile-open={rightOpen} aria-label="Outline และ AI">
      <header class="context-header">
        <div class="segmented">
          <button class:active={sideTab === 'outline'} onclick={() => (sideTab = 'outline')}
            >Outline</button
          ><button class:active={sideTab === 'ai'} onclick={() => (sideTab = 'ai')}
            ><Sparkles size={14} /> ผู้ช่วยเขียน</button
          >
        </div>
        <button
          class="icon-button mobile-close"
          aria-label="ปิดแผงอ้างอิง"
          onclick={() => (rightOpen = false)}><X size={17} /></button
        >
      </header>
      <div class="context-content">
        {#if sideTab === 'outline'}
          {#if current?.kind === 'chapter' && outline}<p class="eyebrow">BEAT IN FOCUS</p>
            <h2>{selectedPlan ? beatLabel(beatId) : 'เลือก Beat ในต้นฉบับ'}</h2>
            <p class="id-label" title={beatId}>{beatId.slice(0, 20)}…</p>
            {#if selectedPlan}<div class="outline-card">
                <MarkdownView source={selectedPlan.body.replace(/^### [^\n]*\n+/, '')} />
              </div>{/if}
            <button class="text-button" onclick={() => guarded(() => loadDocument(outline!.id))}
              >แก้ Outline ของบท <ArrowRight size={14} /></button
            >
            <div class="context-section">
              <h3>โครงสร้าง</h3>
              <div class="structure-buttons">
                <button disabled={busy || locked || !selectedBeat} onclick={() => structure('up')}
                  ><ArrowUp size={15} /> ขึ้น</button
                ><button
                  disabled={busy || locked || !selectedBeat}
                  onclick={() => structure('down')}><ArrowDown size={15} /> ลง</button
                ><button
                  disabled={busy || locked || !selectedBeat || paragraphs.length < 2}
                  onclick={() => {
                    splitIndex = 1;
                    modal = 'split';
                  }}><Scissors size={15} /> แบ่ง</button
                ><button
                  disabled={busy || locked || !selectedBeat}
                  onclick={() => structure('merge')}><Merge size={15} /> รวมถัดไป</button
                >
              </div>
              <div class="button-row">
                <button disabled={busy || locked || !selectedBeat} onclick={() => structure('copy')}
                  >ทำสำเนา Beat</button
                >
                <button
                  disabled={busy || locked || !selectedBeat}
                  onclick={() => structure('addBeat')}><Plus size={14} /> Beat</button
                ><button disabled={busy || locked} onclick={() => structure('addScene')}
                  ><Plus size={14} /> Scene</button
                >
              </div>
            </div>
            <div class="context-section">
              <h3>อ้างอิงใน Beat นี้</h3>
              <p class="muted small">ข้อมูลที่ AI ต้องอ่านประกอบ</p>
              {#each characters as entity}<label class="check-row"
                  ><input
                    type="checkbox"
                    checked={selectedPlan?.refs.some((r) => r.entityId === entity.id)}
                    disabled={busy || !selectedPlan || locked}
                    onchange={(e) => setRef(entity.id, e.currentTarget.checked)}
                  />{#if entity.kind === 'character'}<Users size={14} />{:else}<Globe2
                      size={14}
                    />{/if}<span>{entity.title}</span></label
                >{/each}{#if !characters.length}<p class="muted small">
                  เพิ่มตัวละครหรือข้อมูลโลกจากแถบ “วางเรื่อง”
                </p>{/if}
            </div>
            <div class="context-section">
              <h3>บทนี้กับโครงเรื่อง</h3>
              <MarkdownView source={outline.raw.slice(outline.raw.search(/^# Plot/m))} />
            </div>
          {:else}<div class="empty-state">
              <FileText size={28} />
              <p>เลือกบทนิยายเพื่อดู Scene และ Beat</p>
              <small>เอกสารวางเรื่องแก้ไขได้ตรงพื้นที่กลาง</small>
            </div>{/if}
        {:else}
          <p class="eyebrow">WRITE TOGETHER</p>
          <h2>ผู้ช่วยของเรื่องนี้</h2>
          <p class="muted small">AI เสนอข้อความให้คุณตรวจ ก่อนนำเข้า Beat</p>
          <label
            >ผู้ให้บริการ<select
              bind:value={provider}
              onchange={() => {
                model = providerInfo?.models[0]?.id ?? '';
              }}
              ><option value="openai">OpenAI subscription</option><option value="grok"
                >Grok Build</option
              ></select
            ></label
          >
          {#if !providerInfo?.ready}<div class="provider-note">
              <p>{providerInfo?.message ?? 'ยังไม่เชื่อมต่อ'}</p>
              <button class="text-button" onclick={settings}
                >ตั้งค่าการเชื่อมต่อ <ArrowRight size={14} /></button
              >
            </div>{:else}<label
              >โมเดล<select bind:value={model}
                >{#each providerInfo.models as m}<option value={m.id}>{m.name}</option
                  >{/each}</select
              ></label
            >{/if}
          <div class="segmented">
            <button class:active={runKind === 'draft'} onclick={() => (runKind = 'draft')}
              >ร่าง / ปรับภาษา</button
            ><button class:active={runKind === 'review'} onclick={() => (runKind = 'review')}
              >ตรวจตาม Outline</button
            >
          </div>
          <label
            >อยากให้ช่วยอะไร<textarea
              bind:value={instruction}
              rows="4"
              placeholder="เช่น เขียน Beat นี้ผ่านมุมมองตัวละคร เพิ่มความรู้สึกกดดันโดยไม่เฉลยปม"
            ></textarea></label
          >
          <details class="extra-context">
            <summary>แนบข้อมูลเพิ่ม</summary><label class="check-row"
              ><input type="checkbox" bind:checked={includePrevious} /> Beat ก่อนหน้า</label
            >{#each project.documents.filter( (d) => ['character', 'lore'].includes(d.kind) ) as d}<label
                class="check-row"
                ><input
                  type="checkbox"
                  checked={extraDocs.includes(d.id)}
                  onchange={(e) => {
                    extraDocs = e.currentTarget.checked
                      ? [...extraDocs, d.id]
                      : extraDocs.filter((id) => id !== d.id);
                  }}
                />{d.title}</label
              >{/each}
          </details>
          <button
            class="primary full"
            disabled={busy || aiBusy || !selectedBeat}
            onclick={previewContext}><Sparkles size={16} /> ตรวจ Context ก่อนส่ง AI</button
          >
          {#if !selectedBeat}<p class="muted small">เลือก Beat ในบทนิยายก่อนเริ่ม</p>{/if}
          {#if activeRun}<div class="proposal">
              <div class="proposal-heading">
                <h3>{activeRun.kind === 'review' ? 'ผลตรวจ' : 'ข้อความเสนอ'}</h3>
                <span class="status-pill"
                  >{(
                    {
                      queued: 'รอเริ่ม',
                      running: 'กำลังเขียน',
                      completed: 'เสร็จแล้ว',
                      failed: 'ไม่สำเร็จ',
                      cancelled: 'หยุดแล้ว',
                      interrupted: 'การเชื่อมต่อหยุด',
                    } as Record<string, string>
                  )[activeRun.status]}</span
                >
              </div>
              {#if activeRun.error}<p class="error small">{activeRun.error}</p>{/if}
              {#if activeRun.stalePaths?.length && !activeRun.accepted}<p class="warning small">
                  ข้อมูลเปลี่ยนหลังเริ่มงาน: {activeRun.stalePaths.join(', ')} กรุณาตรวจและเริ่มงานใหม่ก่อนรับข้อความ
                </p>{/if}
              <div class="proposal-text">
                <MarkdownView source={activeRun.text || 'กำลังรอข้อความ…'} />
              </div>
              <details>
                <summary>ต้นฉบับก่อนแก้ / Context</summary>
                <pre>{activeRun.baseBody || '(Beat ว่าง)'}</pre>
                {#each activeRun.context as c}<p class="small">
                    {c.path} · {c.hash.slice(0, 8)}
                  </p>{/each}
              </details>
              <div class="button-row">
                {#if ['queued', 'running'].includes(activeRun.status)}<button
                    onclick={() =>
                      guarded(async () => {
                        activeRun = await api('runCancel', {
                          projectId: pid(),
                          runId: activeRun!.id,
                        });
                        aiBusy = false;
                      })}>หยุด</button
                  >{:else if activeRun.kind === 'draft'}<button
                    class="primary"
                    disabled={activeRun.accepted ||
                      activeRun.status !== 'completed' ||
                      locked ||
                      !!activeRun.stalePaths?.length}
                    onclick={applyRun}
                    >{activeRun.accepted ? 'รับแล้ว' : 'แทนที่ Beat ด้วยข้อความนี้'}</button
                  >{/if}<button
                  disabled={!activeRun.text}
                  onclick={() => download(activeRun!.text, 'ai-proposal.md')}>เก็บสำเนา</button
                >
              </div>
            </div>{/if}
          {#if runs.length > 1}<label
              >งานก่อนหน้า<select
                value={activeRun?.id}
                onchange={(e) => {
                  activeRun = runs.find((r) => r.id === e.currentTarget.value) ?? null;
                }}
                >{#each runs as run}<option value={run.id}
                    >{new Date(run.created).toLocaleString('th-TH')} · {run.kind}</option
                  >{/each}</select
              ></label
            >{/if}
        {/if}
      </div>
    </aside>
  </div>
</div>
{#if modal === 'new' || modal === 'rename'}
  <Modal
    title={modal === 'rename'
      ? 'เปลี่ยนชื่อบท'
      : newKind === 'chapter'
        ? 'เพิ่มบท'
        : newKind === 'character'
          ? 'เพิ่มตัวละคร'
          : 'เพิ่มข้อมูลโลก'}
    onclose={() => (modal = null)}
    ><form
      onsubmit={(e) => {
        e.preventDefault();
        if (modal === 'new') void createDocument();
        else
          void guarded(async () => {
            if (!current || !(await save())) return;
            project = await api('updateChapter', {
              projectId: pid(),
              documentId: current.id,
              title: newTitle,
              tabId,
            });
            await reload();
            modal = null;
          });
      }}
    >
      <label>ชื่อ<input bind:value={newTitle} required maxlength="200" /></label>
      <footer>
        <button type="button" onclick={() => (modal = null)}>ยกเลิก</button><button
          class="primary"
          disabled={busy}>บันทึก</button
        >
      </footer>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    </form></Modal
  >
{:else if modal === 'split'}
  <Modal title="แบ่ง Beat" onclose={() => (modal = null)}
    ><p>เลือกย่อหน้าสุดท้ายที่จะเก็บไว้ใน Beat เดิม ส่วนถัดไปจะเป็น Beat ใหม่</p>
    <label
      >แบ่งหลังย่อหน้า<select bind:value={splitIndex}
        >{#each paragraphs.slice(0, -1) as p, i}<option value={i + 1}
            >{i + 1}. {p.slice(0, 65)}</option
          >{/each}</select
      ></label
    >
    <footer>
      <button onclick={() => (modal = null)}>ยกเลิก</button><button
        class="primary"
        disabled={busy}
        onclick={() => structure('split')}>แบ่งและปรับ Outline</button
      >
    </footer></Modal
  >
{:else if modal === 'trash'}
  <Modal title="เก็บเอกสารในถัง" onclose={() => (modal = null)}
    ><p>
      เก็บ “{current?.title}” ออกจากงานที่กำลังเขียน กู้คืนได้จากประวัติ{current?.kind === 'chapter'
        ? ' โดย Outline ของบทจะถูกเก็บไปด้วย'
        : ''}
    </p>
    {#if inbound.length}<p class="warning">พบ {inbound.length} Reference ที่ต้องแก้หลังจากนี้</p>
      {#each inbound as ref}<p class="small">{ref.title} · {ref.beatId}</p>{/each}{/if}
    <footer>
      <button onclick={() => (modal = null)}>ยกเลิก</button><button
        class="danger"
        disabled={busy}
        onclick={trash}>เก็บในถัง</button
      >
    </footer>
    {#if error}<p class="error">{error}</p>{/if}</Modal
  >
{:else if modal === 'history'}
  <Modal title="ประวัติและกู้คืน" wide onclose={() => (modal = null)}
    ><div class="history-layout">
      <div class="history-list">
        {#each revisions as r}<button
            class:active={revision?.id === r.id}
            onclick={() =>
              guarded(async () => {
                revision = await api('revision', { projectId: pid(), revisionId: r.id });
              })}
            ><strong>{r.label}</strong><small>{new Date(r.created).toLocaleString('th-TH')}</small
            ></button
          >{/each}{#if !revisions.length}<p class="muted">ประวัติจะเริ่มเมื่อบันทึกครั้งแรก</p>{/if}
      </div>
      <div class="revision-preview">
        {#if revision}<h3>{revision.label}</h3>
          {#each revision.files as file}<details open>
              <summary>{file.path}</summary>
              <div class="diff-columns">
                <div>
                  <small>ก่อนเปลี่ยน</small>
                  <pre>{file.beforeText ?? '(ไม่มีไฟล์)'}</pre>
                  <button onclick={() => download(file.beforeText ?? '', 'before.md')}
                    >ดาวน์โหลด</button
                  >
                </div>
                <div>
                  <small>หลังเปลี่ยน</small>
                  <pre>{file.afterText ?? '(เก็บในถัง)'}</pre>
                  <button onclick={() => download(file.afterText ?? '', 'after.md')}
                    >ดาวน์โหลด</button
                  >
                </div>
              </div>
            </details>{/each}
          <p class="muted small">
            ย้อนคืนได้เมื่อไฟล์ยังตรงกับเวอร์ชันหลังเปลี่ยน หากมีงานใหม่ให้คัดลอกเฉพาะส่วนที่ต้องการ
          </p>
          <button class="primary" disabled={busy} onclick={restore}>ย้อนรายการนี้</button>{:else}<p
            class="muted"
          >
            เลือกรายการเพื่อเปรียบเทียบ
          </p>{/if}
      </div>
    </div>
    {#if error}<p class="error" role="alert">{error}</p>{/if}</Modal
  >
{:else if modal === 'settings'}
  <Modal title="การเชื่อมต่อ AI" onclose={() => (modal = null)}
    ><p class="muted">
      การอ่านและเขียนบนเครื่องใช้ได้เสมอ การใช้ AI ส่งเฉพาะ Context ที่เลือกไปยังผู้ให้บริการ
    </p>
    {#each providers as p}<section class="provider-setting">
        <div class="section-heading">
          <h3>{p.label}</h3>
          <span class="status-pill">{p.ready ? 'พร้อมใช้' : 'ยังไม่พร้อม'}</span>
        </div>
        <p class="small">{p.message}</p>
        {#if p.id === 'openai'}
          {#if p.accounts?.length}<label
              >บัญชี ChatGPT<select
                value={p.activeAccount}
                onchange={(e) => {
                  const accountId = e.currentTarget.value;
                  void guarded(async () => {
                    await api('oauthSelect', { accountId });
                    loginUrl = '';
                    await loadProviders();
                  });
                }}
                >{#each p.accounts as account}<option value={account.id}
                    >{account.label}{account.signedIn ? '' : ' · ออกจากระบบแล้ว'}</option
                  >{/each}</select
              ></label
            >{/if}
          {#if p.accounts?.some((a) => a.id === p.activeAccount && a.signedIn)}<button
              onclick={() =>
                guarded(async () => {
                  const result = await api<{ message: string }>('oauthLogout');
                  notice = result.message;
                  loginUrl = '';
                  await loadProviders();
                })}>ออกจากระบบ</button
            >{:else}<button class="primary" disabled={busy} onclick={() => connect()}
              >Continue with ChatGPT</button
            >{/if}<button class="quiet" disabled={busy} onclick={() => connect(true)}
            >เพิ่มบัญชี ChatGPT</button
          >
          {#if loginUrl}<p>
              <a class="login-link" href={loginUrl} target="_blank" rel="noreferrer"
                >เปิดหน้าเข้าสู่ระบบ OpenAI ↗</a
              >
            </p>{/if}
          <p class="small">
            <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer"
              >ดูโควตาและจัดการสิทธิ์ใน ChatGPT ↗</a
            >
          </p>
        {:else}<button
            disabled={busy}
            onclick={() =>
              guarded(async () => {
                await api('grokProbe');
                await loadProviders();
              })}>ตรวจ Grok บนเครื่อง</button
          >
          <p class="muted small">
            การเข้าสู่ระบบอย่างเดียวยังไม่ปลดข้อจำกัดการเข้าถึงไฟล์ของ CLI
          </p>{/if}
      </section>{/each}<button onclick={() => guarded(loadProviders)}>ตรวจสถานะอีกครั้ง</button
    >{#if error}<p class="error" role="alert">{error}</p>{/if}
    <hr />
    <p class="small muted">Project: {project.path}</p>
    <button
      class="text-button"
      onclick={() => {
        theme = theme === 'paper' ? 'dark' : 'paper';
        void persistState();
      }}>ธีม: {theme === 'paper' ? 'กระดาษ' : 'มืด'}</button
    ></Modal
  >
{:else if modal === 'context'}
  <Modal title="Context ที่จะส่งให้ AI" wide onclose={() => (modal = null)}
    >{#if context}<p>
        {context.items.length} ส่วน · {context.items
          .reduce((n, c) => n + c.text.length, 0)
          .toLocaleString('th-TH')} ตัวอักษร · {providerInfo?.label}
      </p>
      {#each context.diagnostics as issue}<p class="error">{issue}</p>{/each}
      <div class="context-preview">
        {#each context.items as item}<details>
            <summary>{item.path} <span class="muted">— {item.reason}</span></summary>
            <pre>{item.text}</pre>
          </details>{/each}
      </div>
      <p class="muted small">
        Context นี้เป็นสำเนาของไฟล์ตอนเริ่มงาน AI จะเสนอข้อความแยกจากต้นฉบับ
      </p>
      <footer>
        <button onclick={() => (modal = null)}>กลับไปแก้</button><button
          class="primary"
          disabled={busy || context.diagnostics.length > 0 || !providerInfo?.ready}
          onclick={startRun}>ส่ง Context และเริ่ม{runKind === 'review' ? 'ตรวจ' : 'เขียน'}</button
        >
      </footer>
      {#if error}<p class="error" role="alert">{error}</p>{/if}{/if}</Modal
  >
{:else if modal === 'import'}
  <Modal title="นำเข้า Markdown เป็นบทใหม่" wide onclose={() => (modal = null)}
    ><label
      >ไฟล์ .md<input
        type="file"
        accept=".md,.markdown,.txt"
        onchange={async (e) => {
          const file = e.currentTarget.files?.[0];
          if (file) {
            if (file.size > 5_000_000) {
              error = 'ไฟล์ใหญ่เกิน 5 MB';
              return;
            }
            importText = await file.text();
            importTitle = file.name.replace(/\.[^.]+$/, '');
            importData = null;
          }
        }}
      /></label
    ><label>ชื่อบท<input bind:value={importTitle} /></label>{#if importData}<div
        class="import-preview"
      >
        <MarkdownView source={exportMarkdown(importData.chapter)} />
      </div>
      <p class="muted">จะสร้างบทและ Outline ใหม่ เนื้อหานำเข้าอยู่ใน Beat แรก</p>{:else}<label
        >เนื้อหา<textarea rows="10" bind:value={importText}></textarea></label
      >{/if}
    <footer>
      <button onclick={() => (modal = null)}>ยกเลิก</button>{#if importData}<button
          class="primary"
          disabled={busy}
          onclick={() =>
            guarded(async () => {
              if (!(await save())) return;
              const id = importData!.id;
              project = await api('importCommit', { projectId: pid(), previewId: id });
              modal = null;
              await loadDocument(project.manifest.chapters.at(-1)!.chapterId);
            })}>ยืนยันนำเข้าบทนี้</button
        >{:else}<button
          class="primary"
          disabled={busy || !importText || !importTitle}
          onclick={() =>
            guarded(async () => {
              importData = await api('importPreview', {
                projectId: pid(),
                title: importTitle,
                raw: importText,
              });
            })}>ดูตัวอย่างก่อนนำเข้า</button
        >{/if}
    </footer>
    {#if error}<p class="error" role="alert">{error}</p>{/if}</Modal
  >
{/if}
