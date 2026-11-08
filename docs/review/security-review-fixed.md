# Independent security/storage/auth re-review

Date: 2026-11-08. Scoped verdict: **PASS**. The three findings from the initial review are resolved; no additional actionable finding was identified in this follow-up scope. This is not full-release acceptance.

## Frozen target and independence

- Target: [security-target-fixed.json](security-target-fixed.json), 24 exact file hashes. All matched both before inspection and after execution; zero mismatches. Manifest SHA256: `7AD5DD4293A5389A975373CDDC5D783A89C2DA92599705746CEAECFB89D680ED`.
- No commit existed; the product files were untracked. Root was the maker and sole product writer. The reviewer was a separate agent with inherited task and prior-review context, and did not implement the fixes or delegate review.
- Review used the shared checkout, not an isolated worktree. Root limited concurrent edits to UI/docs; exact hashes constrain this verdict to the listed target. The reviewer changed only disposable test artifacts and this report. No real credentials, user novels, or port 4173 server state were used or modified.

## Resolved findings

| Initial finding | Verified correction | Evidence |
|---|---|---|
| P1 concurrent manifest mutation could discard another successful change | `ProjectStore.project` parses and hashes the same raw manifest; add, update, import, and trash mutations use that snapshot hash | Interleaved add rejects the stale command and preserves the successful chapter. Additional independent tests reproduce the equivalent interleaving for update, import, and trash; all reject with conflict and preserve existing content. |
| P2 logout retained credentials when no refresh token existed | Local credential deletion and vault persistence occur outside the optional remote-revocation branch | Access-only logout changes account status to signed out and prevents subsequent access-token retrieval. Existing refresh serialization, revoked-token clearing, and denied-scope tests pass. |
| P2 AI acceptance ignored changed context sources | Dynamic stale paths are computed; apply checks source hashes and passes them to the serialized revision commit | Changed Plot blocks acceptance. A separate test changes Plot after apply preflight but before commit; acceptance still fails and the manuscript stays unchanged. |

The added receipt recovery also passed an independent failure-injection test: manuscript commit succeeds, proposal persistence fails, the human edits afterwards, and retry marks the proposal accepted without replaying or overwriting the manuscript.

## Executed evidence

Runtime: local Bun 1.4.4 on Windows.

- `.local/tools/bun-windows-x64/bun.exe test tests`: **27 passed, 0 failed, 97 assertions**, across 11 files.
- `.local/tools/bun-windows-x64/bun.exe test ./.local/review/fixed-probes.test.ts`: **6 passed, 0 failed, 26 assertions**. Probe SHA256: `FA1281A230A516857585EB4B158FB86B34802F75611E260AD21A62478BD2B363`.
- The executed suite includes host/origin/session rejection, one-use bootstrap expiry, OAuth identity/state checks, DPAPI corruption rejection, path/junction safeguards, stale document saves, journal recovery/conflict protection, OS lock exclusivity, abrupt Bun-owner death, and forced Windows replace failure with subsequent recovery.
- Additional independent trash/restore execution verifies that the chapter and paired outline disappear from their original paths, remain recoverable, restore byte-for-byte, and produce a new history entry.

Source inspection covered the changed manifest, logout, proposal-acceptance, revision-check, hook, launcher, API and configuration paths; unchanged frozen surfaces retain the initial review's inspection evidence. Test execution does not claim a browser interaction or a live provider call.

## Limits and release verdict

Full release remains **BLOCKED**: real OpenAI subscription login/inference and Grok native-tool/hook containment are not verified. Grok remains fail-closed. OAuth/provider tests here use synthetic identities and disposable state; they do not establish live provider compatibility or quotas. Physical disk-full failure and all product UI acceptance criteria are outside this follow-up's executed evidence. Filesystem safeguards do not promise protection from malware running as the same OS user or total serialization with noncooperating external editors.
