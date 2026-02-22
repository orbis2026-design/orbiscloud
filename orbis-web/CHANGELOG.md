# Changelog

## Unreleased

### Added
- Media storage abstraction supporting local filesystem and S3-compatible object storage.
- Studio block editor media-library selectors for Hero and Gallery blocks.
- Milestone 5 documentation (`CONFIG.md`, `COMMANDS.md`, `SCHEDULING.md`).
- Studio preview composition guides (rule-of-thirds, safe area, and F/Z scan hints).
- Studio precision mode with an 8px grid overlay and basic conversion/layout warnings.
- Studio publish compliance guardrails: phrase scanner, required acknowledgement, and safe-copy snippets.
- Media artwork metadata fields and Studio filtering (`assetType`, tags, product/category linking, focal points).
- Admin Design Console with tabbed UX/theme controls and guardrail toggles (no source-code editing).
- Admin Code Editor restored in parallel with Design Console.
- Studio media upload supports multiple files per submission.

### Changed
- Studio media uploads now resolve destination from `MEDIA_STORAGE_DRIVER` configuration.
