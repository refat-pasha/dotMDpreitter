# Changelog

All notable changes to dotMDpritter are documented here.
This project follows [Semantic Versioning](https://semver.org/).

## [1.2.1] — 2026-12-04

Security and correctness release: closes the findings of an independent
black-box and static audit of v1.2.0. No data format changed; `data/` from
v1.2.0 keeps working as-is.

### Security

- **Password-reset token no longer leaks through a reverse proxy.**
  The console/dev link is opt-in (`DOTMD_LOCAL_LINKS=1`), is never returned to a
  request carrying forwarding headers, and is never handed out when SMTP is
  not configured unless that flag is set. Previously, on the documented nginx
  deployment, any unauthenticated caller could obtain a working reset token for
  any account whose email they knew (full account takeover).
- **Reset links can no longer be pointed at another host.**
  `X-Forwarded-Host` is trusted only with `DOTMD_TRUST_PROXY=1` and is validated
  as `host[:port]`; otherwise the request `Host` is used. A forged
  `X-Forwarded-Host: evil.example` used to end up inside the victim's email.
- **A failed mail send no longer destroys the previous reset link** while
  reporting success. The new token is withdrawn and the old link stays valid.
- **`DOTMD_SECURE=1` actually works.** The old test matched `/https/`, so the
  documented value `1` never set the `Secure` cookie flag.
- **DOMPurify upgraded 3.1.6 → 3.5.1** (CVE-2025-26791 and later bypasses).
- **Sanitisation fails closed.** If the sanitizer script is missing, the
  renderer shows escaped source instead of injecting unsanitised markup.
- **Allow-list trimmed**: `iframe`, `video`, `audio`, `source` and the inline
  `style` attribute are gone, so a note can no longer frame the app or cover
  the UI. CSP gained `frame-src 'none'`.
- **Rate limits key on the real client** when `DOTMD_TRUST_PROXY=1`; previously
  every proxied user shared one bucket (8 bad logins could lock out everyone).
- Restore refuses archives that are not a dotMDpritter snapshot, contain paths
  outside the data directory, or arrive without `--yes`.

### Fixed

- Folders with ordinary names can be deleted again (the API demanded a `.md`
  suffix).
- Renaming a file can no longer strip its extension and make it invisible and
  unopenable; case-only renames work on Windows; renaming onto an existing file
  is a clear 409.
- Writing through a path segment that is a file returns 409 (was a 500);
  listing a file path returns 404 (was a 500); non-string content is rejected
  instead of being saved as `[object Object]`; leading-dot names are refused.
- A body above 10 MB returns 413 instead of resetting the socket.
- Typography no longer rewrites raw HTML attributes and Markdown link titles
  (links and images with quoted attributes used to break, and
  `[text](url "title")` stopped parsing).
- `==highlight==` no longer corrupts code blocks and inline code.
- Ticking a task inside a blockquote no longer ticks a different task.
- Plain-text conversion keeps underscores inside identifiers; character counts
  use code points.
- A failed `localStorage` write now shows "Not saved" and a toast instead of an
  endless "Saving…".
- The "Autosave to browser storage" switch is honoured.
- A second tab is no longer silently overwritten; `storage` changes are adopted.
- Closing a document says it is removed from storage, and always confirms,
  instead of claiming the work stays.
- Deleting a margin note refreshes the rail and the preview immediately.
- The editor is usable without a reachable server or account
  ("Continue without an account", automatic in local/file:// mode).
- Preferences are actually pushed to the account, and adopted on sign-in.
- `PUT /api/settings` merges instead of replacing; change-password enforces the
  same 200-character cap as registration.
- The server reads a `.env` file next to `server.js` (real environment
  variables win), matching what the README already told operators to do.
- `JsonStore` fsyncs the data file and directory before and after the rename.
- `deploy/nginx.conf` no longer uses `http2 on;` (needs nginx 1.25.1+, rejected
  by the documented distro packages) and now throttles `forgot`/`reset` too.

### Documentation

- Corrected the deployment guide: password reset *is* implemented, the test
  count is 501, backups must pass the data directory explicitly from cron, and
  restore requires `--yes`. Documented `DOTMD_TRUST_PROXY` and
  `DOTMD_LOCAL_LINKS`.
- The systemd unit points at the real repository URL and sets
  `DOTMD_TRUST_PROXY=1` for the shipped nginx configuration.

### Tests

- 501 assertions (was 435): new coverage for reset-link safety, delivery
  failure, `DOTMD_SECURE`, trusted-proxy limits, oversize bodies, storage
  regressions, settings merge, sanitizer policy, offline detection, autosave,
  failed writes, cross-tab reload, typography/code protection and task mapping.

## [1.2.0] — previous

- Markdown file associations and opening files from the OS (Electron).
