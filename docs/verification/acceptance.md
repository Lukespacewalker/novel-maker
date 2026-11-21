# Implementation evidence — 8 November 2026

Status: **local editing preview available; full approved-design acceptance BLOCKED**. Root implemented the application. This report separates executed evidence from unresolved requirements.

## Executed checks

| Check | Evidence |
|---|---|
| Runtime | Official Bun 1.4.4 project-local on Windows, release SHA256 checked; global Bun unchanged |
| Typecheck | `bun run check`: 0 errors, 0 warnings |
| Tests | 33 tests across 12 files (126 assertions; includes the 6 independent probes retained as regression tests): real Tiptap transactions/undo, source preservation, Thai text, paired structure operations, stale saves, DPAPI corruption, JWT validation, session rejection and recovery |
| Real filesystem failures | Forced Windows replace failure preserves old bytes and pending transaction; recovery succeeds after handle release. Abrupt writer termination releases OS lock |
| HTTP integration | Production bootstrap/cookie, one-use ticket, hostile/missing Origin and Host, missing session, create project, document lease, clean export, callback rejection and CSP passed |
| Independent review | [Scoped PASS](../review/security-review-fixed.md), 24 frozen hashes, suite plus 6 independent probes. All three initial findings fixed. Not full-release acceptance |
| Grok probe | Installed CLI 1.0.70 probed in isolated configuration; native-tool/hook containment cannot be attested, so generation stays disabled |

Production build succeeds with a nonfatal size warning for the CodeMirror bundle (~607 KB before compression). Editor modules load on demand; Reader does not instantiate Tiptap or CodeMirror.

## Browser evidence

BrowserOS neo, disposable app/library under `.local`, no real provider account used:

- Create Project, type Thai prose, save and inspect real chapter bytes, switch Markdown/Reader.
- Split Beat, verify paired chapter/outline IDs, restore the structural revision and verify both files.
- Open document in a second tab and observe read-only lease conflict.
- Import pasted Markdown through preview/confirm, see two paragraphs in rich editor, move chapter and verify manifest order.
- Modify the disposable chapter externally; observe conflict UI retaining editor text, choose disk version and see external text.
- Create a character through UI; verify structured source and editor content.
- Final production DOM check confirms character section markers are hidden while Identity fields remain visible. Select the character reference with actual keyboard events, inspect its persisted Outline reference, and see it included in Context preview. Preview works without login; provider submission remains disabled.
- Production browser console at this point: no errors or warnings.

Earlier screenshots were inspected at 1440 and 390px. Later screenshot capture timed out; final 1024/768 checks are DOM layout measurements and accessibility snapshots, **not final visual acceptance**. Measured widths 1440/1024/768/390 had no document horizontal overflow. Primary controls have accessible names and were operated using focus + Enter; exhaustive keyboard/focus/contrast testing remains outstanding.

## Performance

[Benchmark](benchmark.json): Ryzen 9 9950X3D, 190 GB reported RAM, Windows 10.0.26300, Bun 1.4.4, 100 Beats, 12 warm iterations per size.

| Body characters | Read p95 | Editor codec round trip p95 | Transaction save p95 |
|---|---:|---:|---:|
| 50,000 | 5.72 ms | 9.48 ms | 42.99 ms |
| 200,000 | 4.74 ms | 9.52 ms | 44.27 ms |

Excludes Browser rendering, HTTP, typing and the 800ms autosave debounce. This does not establish the approved 500ms opening / 50ms typing targets. Runtime choice alone is not evidence of those targets.

## Open acceptance work

Required provider gates:

1. Live OpenAI subscription login, model listing, inference, cancellation, refresh/revocation and reconnect. Tests use synthetic identities/responses; no live success claimed.
2. Grok containment proof and real subscription execution on Windows. No generation fallback is enabled.

Other approved-design requirements incomplete or unverified:

- Reader remembers pixel scroll per chapter in browser storage; stable Beat/offset anchoring through edits remains to implement.
- AI accepts a complete Beat; paragraph-selective acceptance and inline diff remain to implement. Review citations are validated against stored excerpts; navigation can improve.
- UI references select whole Character/Lore documents. Section/Plot/Beat planned/actual references can be authored in Markdown; full picker, global duplicate-ID registry and complete inbound-reference diagnostics remain to implement.
- Import and structural/AI transactions have retry protection, but every metadata command is not fully idempotent. Project folder collisions fail safely; no create-operation receipt after a lost response.
- Network drives are not supported or fully detected. Verified storage scope is local Windows disk. External editors do not honor the app lock; hashes detect observed changes but cannot make arbitrary external writers transactional.
- Physical disk-full injection, real IME composition, complete offline operation with Internet disconnected but loopback available, final viewport/state visual review, exhaustive accessibility and Browser performance targets remain unverified.
- Unsupported raw blocks are preserved. Cross-Beat destructive rich edits are rejected with a message; use structural actions or Markdown.

The original design and design-only PASS remain historical evidence. No requirement is silently waived by this preview delivery.

## Private remote access follow-up — 21 November 2026

Typecheck, production build, 36 repository tests and the production HTTP smoke test passed. The smoke test covers rejection of missing and forged Access tokens, forwarded loopback requests and remote launcher requests. A separate reviewer checked 8 exact file hashes against baseline `50d7d8a`, passed 5 targeted tests and 4 integration probes with synthetic JWTs, and found no actionable issue in the reviewed access changes. The reviewer did not write product code and used the shared checkout with mocked JWKS and storage for the integration probes.

The initial Cloudflare account could not manage the Windows connector. After the owner signed in to the correct account, the existing connector received one new route with Protect with Access enabled. The Access policy allows the owner's email. Public DNS and TLS were verified, and unauthenticated requests to the homepage and command API both redirect to the owner's Access login. The Windows task is running with a logon trigger and the Bun listener is restricted to loopback. The signed-in browser check awaits the owner's one-time code. The working files and machine configuration stay on Windows.
