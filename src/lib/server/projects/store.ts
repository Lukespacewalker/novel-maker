import { mkdir, readdir, realpath, stat, lstat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import type {
  DocumentData,
  DocumentInfo,
  Manifest,
  ProjectData,
  ProjectSummary,
} from '../../domain/types';
import { parseChapter, exportMarkdown, marker } from '../../codec/chapter';
import { restructure, type StructureCommand } from '../../codec/structure';
import {
  atomicWrite,
  contained,
  filename,
  hash,
  id,
  json,
  safePath,
  textOrNull,
} from '../documents/files';
import { acquireLock } from '../documents/lock';
import { RevisionStore, type Change } from '../documents/revisions';
import { agentsTemplate, chapterTemplate, entityTemplate } from './templates';

const manifestSchema = z.object({
  schemaVersion: z.literal(1),
  projectId: z.string().regex(/^project_[\w-]+$/),
  title: z.string().min(1).max(200),
  language: z.string().max(30),
  chapters: z.array(
    z.object({
      chapterId: z.string().regex(/^chapter_[\w-]+$/),
      title: z.string(),
      chapterFile: z.string().regex(/^chapters\/[\w-]+\.md$/),
      outlineFile: z.string().regex(/^outlines\/[\w-]+\.md$/),
      status: z.enum(['draft', 'review', 'done']),
    }),
  ),
});
type Config = { roots: string[]; projects: ProjectSummary[] };
type OpenProject = { root: string; release: () => Promise<void>; revisions: RevisionStore };

export class ProjectStore {
  config: Config = { roots: [], projects: [] };
  private opened = new Map<string, OpenProject>();
  private opening = new Map<string, Promise<OpenProject>>();
  private configQueue = Promise.resolve();
  constructor(
    readonly dataDir: string,
    readonly defaultLibrary: string,
  ) {}
  async init() {
    await mkdir(this.dataDir, { recursive: true });
    await mkdir(this.defaultLibrary, { recursive: true });
    const existing = await textOrNull(join(this.dataDir, 'settings.json'));
    this.config = existing
      ? JSON.parse(existing)
      : { roots: [await realpath(this.defaultLibrary)], projects: [] };
  }
  async configSave() {
    const content = json(this.config);
    this.configQueue = this.configQueue.then(() =>
      atomicWrite(join(this.dataDir, 'settings.json'), content),
    );
    await this.configQueue;
  }
  async addRoot(path: string) {
    if (!path || !resolve(path).match(/^(?:[A-Za-z]:\\|\/)/))
      throw new Error('กรุณาใช้ absolute path');
    const root = await realpath(path);
    if (!(await stat(root)).isDirectory()) throw new Error('ไม่ใช่ Folder');
    if (!this.config.roots.includes(root)) {
      this.config.roots.push(root);
      await this.configSave();
    }
    return this.config.roots;
  }
  list() {
    return [...this.config.projects].sort((a, b) => b.updated.localeCompare(a.updated));
  }
  async directories(path?: string) {
    const target = await realpath(path ?? this.config.roots[0]);
    if (!this.config.roots.some((r) => contained(r, target)))
      throw new Error('PATH: นอก library roots');
    const children = await readdir(target, { withFileTypes: true });
    return {
      path: target,
      folders: children
        .filter((e) => e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.'))
        .map((e) => ({ name: e.name, path: join(target, e.name) })),
    };
  }
  async create(
    title: string,
    folder: string,
    root = this.config.roots[0],
    language = 'th',
  ): Promise<ProjectData> {
    title = title.trim();
    if (!title || title.length > 200) throw new Error('กรุณาตั้งชื่อเรื่อง');
    filename(folder);
    const parent = await realpath(root);
    if (!this.config.roots.some((r) => contained(r, parent)))
      throw new Error('PATH: นอก library roots');
    const target = join(parent, folder);
    await mkdir(target);
    for (const name of ['chapters', 'outlines', 'characters', 'lores', '.novel'])
      await mkdir(join(target, name));
    const release = await acquireLock(join(target, '.novel', 'project.lock'));
    const revisions = new RevisionStore(target);
    const first = chapterTemplate('บทที่ 1');
    const manifest: Manifest = {
      schemaVersion: 1,
      projectId: id('project'),
      title,
      language,
      chapters: [
        {
          chapterId: first.chapterId,
          title: 'บทที่ 1',
          chapterFile: 'chapters/chapter-001.md',
          outlineFile: 'outlines/outline-001.md',
          status: 'draft',
        },
      ],
    };
    try {
      await atomicWrite(join(target, 'novel.json'), json(manifest));
      await atomicWrite(join(target, 'AGENTS.md'), agentsTemplate);
      await atomicWrite(
        join(target, 'plots.md'),
        '# Premise\n\nเรื่องนี้เกี่ยวกับอะไร\n\n# Theme\n\n# จุดเริ่มต้นและจุดจบ\n\n# เหตุการณ์หลัก\n\n# เส้นเรื่องย่อย\n',
      );
      await atomicWrite(join(target, 'chapters/chapter-001.md'), first.chapter);
      await atomicWrite(join(target, 'outlines/outline-001.md'), first.outline);
      await revisions.prepare();
      this.opened.set(manifest.projectId, { root: target, release, revisions });
      await this.register(target, manifest);
      return this.project(manifest.projectId);
    } catch (e) {
      await release();
      throw e;
    }
  }
  private async register(root: string, manifest: Manifest) {
    const summary = {
      id: manifest.projectId,
      title: manifest.title,
      path: root,
      updated: new Date().toISOString(),
    };
    const existing = this.config.projects.find((p) => p.id === manifest.projectId);
    if (existing && existing.path !== root) throw new Error('Project ID ซ้ำใน Folder คนละที่');
    this.config.projects = this.config.projects.filter((p) => p.id !== manifest.projectId);
    this.config.projects.push(summary);
    await this.configSave();
  }
  async open(path: string) {
    const root = await realpath(path);
    if (!this.config.roots.some((r) => contained(r, root)))
      throw new Error('PATH: เพิ่ม library root ก่อนเปิด Folder นี้');
    const manifest = manifestSchema.parse(
      JSON.parse((await textOrNull(await safePath(root, 'novel.json')))!),
    );
    await this.register(root, manifest);
    await this.handle(manifest.projectId);
    return this.project(manifest.projectId);
  }
  async handle(projectId: string): Promise<OpenProject> {
    const cached = this.opened.get(projectId);
    if (cached) return cached;
    const pending = this.opening.get(projectId);
    if (pending) return pending;
    const promise = (async () => {
      const entry = this.config.projects.find((p) => p.id === projectId);
      if (!entry) throw new Error('ไม่พบ Project');
      const root = await realpath(entry.path);
      if (!this.config.roots.some((r) => contained(r, root)))
        throw new Error('PATH: นอก library roots');
      await mkdir(await safePath(root, '.novel'), { recursive: true });
      const release = await acquireLock(await safePath(root, '.novel/project.lock'));
      const revisions = new RevisionStore(root);
      try {
        await revisions.recover();
        const handle = { root, release, revisions };
        this.opened.set(projectId, handle);
        return handle;
      } catch (e) {
        await release();
        throw e;
      }
    })();
    this.opening.set(projectId, promise);
    try {
      return await promise;
    } finally {
      this.opening.delete(projectId);
    }
  }
  async project(projectId: string): Promise<ProjectData> {
    const h = await this.handle(projectId);
    const manifestRaw = (await textOrNull(await safePath(h.root, 'novel.json')))!;
    const manifest = manifestSchema.parse(JSON.parse(manifestRaw));
    if (manifest.projectId !== projectId) throw new Error('Project ID เปลี่ยน');
    const documents: DocumentInfo[] = [
      { id: 'agents', path: 'AGENTS.md', title: 'กติกา AI', kind: 'agents' },
      { id: 'plots', path: 'plots.md', title: 'โครงเรื่องทั้งหมด', kind: 'plot' },
    ];
    const chapterIds = new Set<string>();
    for (const c of manifest.chapters) {
      if (chapterIds.has(c.chapterId)) throw new Error('Chapter ID ซ้ำ');
      chapterIds.add(c.chapterId);
      await safePath(h.root, c.chapterFile);
      await safePath(h.root, c.outlineFile);
      documents.push(
        { id: c.chapterId, path: c.chapterFile, title: c.title, kind: 'chapter' },
        {
          id: 'outline_' + c.chapterId,
          path: c.outlineFile,
          title: 'Outline · ' + c.title,
          kind: 'outline',
        },
      );
    }
    for (const [directory, kind] of [
      ['characters', 'character'],
      ['lores', 'lore'],
    ] as const) {
      const folder = await safePath(h.root, directory);
      await mkdir(folder, { recursive: true });
      for (const entry of await readdir(folder, { withFileTypes: true })) {
        if (entry.isSymbolicLink()) throw new Error('PATH: ไม่อนุญาต symlink/junction');
        if (entry.isFile() && entry.name.endsWith('.md')) {
          const path = directory + '/' + entry.name,
            raw = (await textOrNull(await safePath(h.root, path)))!,
            parsed = parseChapter(raw);
          documents.push({
            id:
              typeof parsed.metadata.id === 'string'
                ? parsed.metadata.id
                : 'file_' + hash(path).slice(0, 20),
            path,
            title: parsed.title || entry.name,
            kind,
          });
        }
      }
    }
    if (new Set(documents.map((d) => d.id)).size !== documents.length)
      throw new Error('Document ID ซ้ำ');
    return { manifest, manifestHash: hash(manifestRaw), path: h.root, documents };
  }
  async read(projectId: string, documentId: string): Promise<DocumentData> {
    const p = await this.project(projectId),
      d = p.documents.find((d) => d.id === documentId);
    if (!d) throw new Error('ไม่พบเอกสาร');
    const raw = await textOrNull(await safePath(p.path, d.path));
    if (raw === null) throw new Error('ไฟล์หาย: ' + d.path);
    return { ...d, raw, hash: hash(raw), diagnostics: parseChapter(raw).diagnostics };
  }
  async save(
    projectId: string,
    documentId: string,
    raw: string,
    expectedHash: string,
    label = 'บันทึกต้นฉบับ',
    requestId?: string,
    checks: { path: string; expected: string }[] = [],
  ) {
    if (raw.length > 5_000_000) throw new Error('เอกสารใหญ่เกิน 5 MB');
    const d = await this.read(projectId, documentId),
      h = await this.handle(projectId);
    if (d.hash === hash(raw)) return d;
    if (
      ['character', 'lore'].includes(d.kind) &&
      parseChapter(d.raw).metadata.id !== parseChapter(raw).metadata.id
    )
      throw new Error('กรุณารักษา ID เดิมของเอกสาร');
    await h.revisions.commit(
      [{ path: d.path, expected: expectedHash, content: raw }],
      label,
      requestId,
      checks,
    );
    return this.read(projectId, documentId);
  }
  async addChapter(projectId: string, title: string, requestId?: string) {
    const h = await this.handle(projectId),
      p = await this.project(projectId);
    const c = chapterTemplate(title.trim() || 'บทใหม่');
    const stem = c.chapterId;
    const entry = {
      chapterId: c.chapterId,
      title: title.trim() || 'บทใหม่',
      chapterFile: `chapters/${stem}.md`,
      outlineFile: `outlines/${stem}.md`,
      status: 'draft' as const,
    };
    p.manifest.chapters.push(entry);
    await h.revisions.commit(
      [
        { path: 'novel.json', expected: p.manifestHash, content: json(p.manifest) },
        { path: entry.chapterFile, expected: null, content: c.chapter },
        { path: entry.outlineFile, expected: null, content: c.outline },
      ],
      'เพิ่มบท',
      requestId,
    );
    return this.project(projectId);
  }
  async addEntity(
    projectId: string,
    kind: 'character' | 'lore',
    title: string,
    requestId?: string,
  ) {
    if (!title.trim() || title.length > 200) throw new Error('กรุณาตั้งชื่อ');
    const h = await this.handle(projectId),
      raw = entityTemplate(kind, title),
      entityId = String(parseChapter(raw).metadata.id);
    await h.revisions.commit(
      [
        {
          path: `${kind === 'character' ? 'characters' : 'lores'}/${entityId}.md`,
          expected: null,
          content: raw,
        },
      ],
      'เพิ่ม ' + title,
      requestId,
    );
    return this.project(projectId);
  }
  async history(projectId: string) {
    return (await this.handle(projectId)).revisions.list();
  }
  async revision(projectId: string, revisionId: string) {
    return (await this.handle(projectId)).revisions.preview(revisionId);
  }
  async restore(projectId: string, revisionId: string) {
    return (await this.handle(projectId)).revisions.restore(revisionId);
  }
  async state(projectId: string, value?: unknown) {
    const h = await this.handle(projectId),
      path = await safePath(h.root, '.novel/state.json');
    if (value !== undefined) await h.revisions.serial(() => atomicWrite(path, json(value)));
    return JSON.parse((await textOrNull(path)) ?? '{}');
  }
  async export(projectId: string, documentId?: string) {
    const p = await this.project(projectId);
    const chapters = documentId
      ? [await this.read(projectId, documentId)]
      : await Promise.all(p.manifest.chapters.map((c) => this.read(projectId, c.chapterId)));
    return chapters.map((d) => exportMarkdown(d.raw)).join('\n\n---\n\n');
  }
  async references(projectId: string, entityIds: string[]) {
    const p = await this.project(projectId),
      found: { documentId: string; title: string; beatId: string }[] = [];
    for (const d of p.documents) {
      const raw = (await this.read(projectId, d.id)).raw;
      for (const m of parseChapter(raw).markers) {
        if (
          Array.isArray(m.data.refs) &&
          m.data.refs.some((r) => r && typeof r === 'object' && entityIds.includes(r.entityId))
        )
          found.push({ documentId: d.id, title: d.title, beatId: m.id });
        if (m.kind === 'plot-ref' && entityIds.includes(m.id))
          found.push({ documentId: d.id, title: d.title, beatId: m.id });
      }
    }
    return found;
  }
  async structure(
    projectId: string,
    documentId: string,
    expectedHash: string,
    outlineHash: string,
    command: StructureCommand,
    requestId?: string,
  ) {
    const p = await this.project(projectId),
      entry = p.manifest.chapters.find((c) => c.chapterId === documentId);
    if (!entry) throw new Error('เลือกบทก่อน');
    const chapter = await this.read(projectId, documentId),
      outline = await this.read(projectId, 'outline_' + documentId),
      h = await this.handle(projectId);
    if (chapter.hash !== expectedHash || outline.hash !== outlineHash)
      throw new Error('CONFLICT: บทหรือ Outline เปลี่ยน');
    if (command.kind === 'merge') {
      const beats = parseChapter(chapter.raw).beats,
        next = beats[beats.findIndex((b) => b.id === command.beatId) + 1];
      if (next && (await this.references(projectId, [next.id])).length)
        throw new Error('มี Reference มายัง Beat ถัดไป กรุณาแก้ Reference ก่อนรวม');
    }
    const next = restructure(chapter.raw, outline.raw, {
      ...command,
      newBeatId: id('beat'),
      newSceneId: id('scene'),
    });
    await h.revisions.commit(
      [
        { path: chapter.path, expected: expectedHash, content: next.chapter },
        { path: outline.path, expected: outlineHash, content: next.outline },
      ],
      'ปรับโครงสร้าง Beat / Scene',
      requestId,
    );
    return this.read(projectId, documentId);
  }
  async setRefs(
    projectId: string,
    chapterId: string,
    beatId: string,
    refs: unknown,
    expectedHash: string,
  ) {
    const schema = z
      .array(
        z.object({
          entityId: z.string().regex(/^[\w-]{1,160}$/),
          sectionId: z
            .string()
            .regex(/^[\w-]{1,160}$/)
            .optional(),
          representation: z.enum(['planned', 'actual']).optional(),
        }),
      )
      .max(100);
    const value = schema.parse(refs),
      d = await this.read(projectId, 'outline_' + chapterId),
      parsed = parseChapter(d.raw),
      m = parsed.markers.find((m) => m.kind === 'beat' && m.id === beatId);
    if (!m) throw new Error('ไม่พบ Beat ใน Outline');
    return this.save(
      projectId,
      d.id,
      d.raw.slice(0, m.start) +
        marker('beat', beatId, { ...m.data, refs: value }) +
        d.raw.slice(m.end),
      expectedHash,
      'แก้ Reference',
    );
  }
  async updateChapter(
    projectId: string,
    chapterId: string,
    change: { title?: string; status?: 'draft' | 'review' | 'done'; direction?: number },
  ) {
    const p = await this.project(projectId),
      h = await this.handle(projectId);
    const i = p.manifest.chapters.findIndex((c) => c.chapterId === chapterId);
    if (i < 0) throw new Error('ไม่พบบท');
    const c = p.manifest.chapters[i];
    const changes: Change[] = [];
    if (change.title !== undefined) {
      const title = change.title.trim();
      if (!title || title.length > 200 || /[\r\n]/.test(title)) throw new Error('ชื่อไม่ถูกต้อง');
      c.title = title;
      const doc = await this.read(projectId, chapterId);
      changes.push({
        path: doc.path,
        expected: doc.hash,
        content: doc.raw.replace(/^# .+$/m, '# ' + title),
      });
    }
    if (change.status !== undefined)
      c.status = z.enum(['draft', 'review', 'done']).parse(change.status);
    if (change.direction !== undefined) {
      const j = i + change.direction;
      if (Math.abs(change.direction) !== 1 || j < 0 || j >= p.manifest.chapters.length)
        throw new Error('ย้ายบทไม่ได้');
      [p.manifest.chapters[i], p.manifest.chapters[j]] = [
        p.manifest.chapters[j],
        p.manifest.chapters[i],
      ];
    }
    changes.push({ path: 'novel.json', expected: p.manifestHash, content: json(p.manifest) });
    await h.revisions.commit(changes, 'แก้รายละเอียดบท');
    return this.project(projectId);
  }
  async importPreview(projectId: string, title: string, raw: string) {
    if (raw.length > 5_000_000) throw new Error('ไฟล์ใหญ่เกินไป');
    if (!title.trim() || title.length > 200) throw new Error('ชื่อไม่ถูกต้อง');
    const h = await this.handle(projectId),
      template = chapterTemplate(title),
      parsed = parseChapter(raw);
    if (parsed.markers.length)
      throw new Error('ไฟล์มี Novel markers อยู่แล้ว ใช้เปิด Project เดิมเพื่อรักษา ID');
    const body = raw
      .slice(parsed.contentStart)
      .replace(/^# .+\r?\n/, '')
      .trim();
    const first = parseChapter(template.chapter).beats[0];
    const chapter =
      template.chapter.slice(0, first.bodyStart) +
      body +
      '\n' +
      template.chapter.slice(first.bodyEnd);
    const preview = {
      id: id('import'),
      title,
      chapter,
      outline: template.outline,
      chapterId: template.chapterId,
      sourceHash: hash(raw),
      created: new Date().toISOString(),
    };
    await mkdir(await safePath(h.root, '.novel/imports'), { recursive: true });
    await atomicWrite(
      await safePath(h.root, '.novel/imports/' + preview.id + '.json'),
      json(preview),
    );
    return preview;
  }
  async importCommit(projectId: string, previewId: string) {
    if (!/^import_[\w-]+$/.test(previewId)) throw new Error('Invalid import');
    const h = await this.handle(projectId),
      p = await this.project(projectId),
      preview = JSON.parse(
        (await textOrNull(await safePath(h.root, '.novel/imports/' + previewId + '.json')))!,
      );
    if (p.manifest.chapters.some((c) => c.chapterId === preview.chapterId)) return p;
    const entry = {
      chapterId: preview.chapterId,
      title: preview.title,
      chapterFile: `chapters/${preview.chapterId}.md`,
      outlineFile: `outlines/${preview.chapterId}.md`,
      status: 'draft' as const,
    };
    p.manifest.chapters.push(entry);
    await h.revisions.commit(
      [
        { path: 'novel.json', expected: p.manifestHash, content: json(p.manifest) },
        { path: entry.chapterFile, expected: null, content: preview.chapter },
        { path: entry.outlineFile, expected: null, content: preview.outline },
      ],
      'นำเข้าบท',
      previewId,
    );
    return this.project(projectId);
  }
  async trash(projectId: string, documentId: string, expectedHash: string) {
    const p = await this.project(projectId),
      d = await this.read(projectId, documentId),
      h = await this.handle(projectId);
    if (['plot', 'agents', 'outline'].includes(d.kind))
      throw new Error('เอกสารนี้ใช้ร่วมกับ Project');
    if (d.hash !== expectedHash) throw new Error('CONFLICT');
    const changes: Change[] = [{ path: d.path, expected: d.hash, content: null }];
    if (d.kind === 'chapter') {
      const c = p.manifest.chapters.find((c) => c.chapterId === d.id)!;
      const outline = (await textOrNull(await safePath(h.root, c.outlineFile)))!;
      changes.push({ path: c.outlineFile, expected: hash(outline), content: null });
      p.manifest.chapters = p.manifest.chapters.filter((c) => c.chapterId !== d.id);
      changes.push({ path: 'novel.json', expected: p.manifestHash, content: json(p.manifest) });
    }
    return h.revisions.commit(changes, 'เก็บในถัง: ' + d.title);
  }
  async close() {
    for (const h of this.opened.values()) await h.release();
    this.opened.clear();
  }
}
