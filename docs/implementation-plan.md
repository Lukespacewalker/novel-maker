# Novel Maker implementation plan

Goal: Implement the approved local novel workspace with Bun + SvelteKit, portable Markdown, safe saves, editing/reading and subscription-backed AI proposals.

Spec: [Approved design](design/2026-11-08-local-novel-design.md). User approved implementation on 2026-11-08. Root implements in the existing fresh directory; independent read-only review covers security and data preservation. No extra design approval pause. This is one plan and one integration owner.

Constraints: Windows first; loopback only; tokens outside project; Markdown is canonical; no automatic paid API fallback; no direct agent writes to manuscripts; all test state disposable. Preserve approved design and record deviations here. A missing real provider login may block live provider verification, not local editing work.

## Tasks

- [ ] 1. Runtime and codec. Add SvelteKit/Bun scaffold, domain types and lossless `parseChapter(raw)`, `replaceBeat(raw,id,body)`, `exportMarkdown(raw)` in src/lib/codec. Tests first: Thai round trip, code fences, malformed/duplicate markers, opaque content and export.
- [ ] 2. Storage. Add src/lib/server/projects, documents and OS lock helper. Interfaces `ProjectStore.create/open/list`, `readDocument`, `saveDocument(expectedHash)`, `history/restore`, `commit(changes)`; tests first for collision, traversal/junction, stale versions, crash recovery, cross-process locking and safe trash.
- [ ] 3. Local API and session. Add launcher, hooks and typed endpoints. Test loopback host/origin/session enforcement and idempotent mutations. Browser never sees credentials or arbitrary filesystem writes.
- [ ] 4. Editor and reader. Svelte components for library/setup, workspace, Tiptap Beat nodes, CodeMirror, planning documents, references, structural commands, IndexedDB recovery, conflicts/history, responsive panels and reading preferences. Validate content round trips and actual browser interactions, including Thai and narrow width.
- [ ] 5. AI. Add context builder, OpenAI OAuth/credential vault, Responses streaming, Grok ACP capability probe, run/proposal persistence, cancellation/reconnection and guarded application. Test token validation, protocol parsing, stale proposals and citation evidence. Real login stays with user if provider interaction requires it.
- [ ] 6. Acceptance. Run tests, typecheck, production build, browser flows, performance probes and independent frozen-target review. Fix findings; document exact evidence/remaining provider prerequisites; provide start command and running local URL.

## Review focus

1. Raw metadata or opaque Markdown survives mode changes (task 1/4).
2. Multiple browser tabs/processes or external edits cannot silently overwrite stale drafts (task 2/3/4).
3. A local web page is not authorization to read files or provider tokens (task 3/5).
4. Agent tools/config do not broaden the selected context (task 5 capability probe, fail closed).
5. Interruptions leave recoverable originals and partial AI work (task 2/5).

## Progress and rulings

- Follow-up on 2026-11-21: the user requested private access via their existing Cloudflare Tunnel and a GitHub repository. The server stays on Windows loopback. Remote mode checks Cloudflare Access JWT and Origin before workspace requests. The private GitHub repository contains source code. The owner account now has a published route, limited Access policy and Windows start-at-logon task. See [live deployment evidence](verification/acceptance.md#private-remote-access-follow-up--21-november-2026) for the remaining signed-in check.
- Current delivery: runnable Windows local editing preview. Full acceptance remains BLOCKED, not complete. [Current evidence and remaining requirements](verification/acceptance.md) is the acceptance ledger for this plan.
- Tasks 1/2 implemented and covered by codec, editor and filesystem tests. Task 3 implemented and production HTTP-tested; complete metadata command idempotency remains open. Task 4 has working core UI/browser flows; stable reader anchors, full reference UI and exhaustive visual/accessibility/IME tests remain open.
- Task 5 implements OpenAI OAuth, context, streaming and guarded proposals, tested with synthetic credentials. Live OpenAI verification is pending; Grok capability probe fails closed and generation remains blocked. Task 6 has 33 passing tests, clean typecheck, production build, HTTP/browser checks and independent scoped security PASS; full-release gates stay open.
- Bun 1.3.14 installed globally was below adapter requirements. Official Bun 1.4.4 is installed project-locally by a checksum-verifying setup script. SvelteKit 3 uses fixed production `paths.origin` for HTTP loopback; ports are 4173 production and 5173 dev.
- Independent review identified a stale-manifest race, access-only logout retention and stale AI-context acceptance. All were fixed with regression tests and re-reviewed against 24 exact hashes; see [review report](review/security-review-fixed.md).
- No real provider credentials, user novels or global runtime were modified. QA artifacts are ignored under `.local` or owned temporary directories.

- Initial directory contained approved design documentation only; no Git repository or product code. Reusing this directory and initializing a feature branch avoids unnecessary worktree copies. No baseline application tests exist.
- Root uses the executing-plans and test-driven-development workflows scaled to meaningful storage, codec, authorization and integration tests; UI is checked through build/typecheck plus real interactions.
