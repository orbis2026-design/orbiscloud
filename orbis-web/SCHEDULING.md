# Scheduling / Execution Context Map

This repository is a Next.js web app (not a Paper/Folia plugin), so Folia thread-affinity scheduling does not apply directly.

## Context map used in this milestone

- **Server Action context**
  - `uploadMediaAction` validates input and writes objects through `media-storage`.
- **Storage client context**
  - Local mode: Node filesystem write to `public/uploads`.
  - S3 mode: AWS SDK `PutObjectCommand` to bucket/key.
- **UI context**
  - Studio page editor consumes media records and provides picker controls for Hero/Gallery block fields.

## Hop points

- Browser form submit -> Next.js Server Action (`uploadMediaAction`).
- Server Action -> storage provider implementation (`local` or `s3`).
- Database media rows -> client editor picker props.
