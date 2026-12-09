# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Added an `X-Request-Id` response header that reuses a caller-supplied value.
  Every log line written while handling the request carries the same
  `requestId`, including rate-limit, workflow, and fetch logs.
- Added a dedicated `/playground` workspace route with command-bar crawl UX,
  Get code snippets, session recent-URL history, and a split output panel.
- Added semantic surface and status color tokens for light and dark themes.
- Added API, architecture, development, contribution, and agent documentation.
- Added architectural decision records.
- Added roadmap tracking.
- Added Oxlint and Oxfmt checks, including type-aware TypeScript linting and
  Tailwind CSS v4 class sorting.
- Added a Vite browser build and explicit route for the playground asset.
- Added a 15 KiB gzip budget for the initial playground bundle.

- Concurrent requests for the same uncached page now share one crawl, and the
  cache treats URLs that differ only by a fragment or a bare-host trailing
  slash as the same page.
- The response error body is now typed per error: only `validation_error`
  carries `details`. The wire format is unchanged.

### Security

- Crawl requests now connect only to the addresses that passed URL-safety
  validation, which closes a DNS-rebinding gap. The fetch path uses `undici`.
- Blocked IPv6 forms that embed IPv4 addresses, including `::ffff:7f00:1`,
  NAT64 (`64:ff9b::/96`), and 6to4, as well as documentation, Teredo,
  site-local, and discard ranges.
- Validation failures such as rejected URLs are no longer retried.

### Changed

- Crawl failures are now thrown as `Error` objects that carry a stack trace
  and still match `CrawlError`, so logs show where a failure started.
- The API response `error.type` is now a closed set (crawl error types plus
  `validation_error` and `rate_limit`) instead of any string.
- Removed the unused `error` workflow stage, task names, and the
  "Workflow incomplete" path; `CrawlWorkflow.run` now returns the completed
  context or rejects with a `CrawlError`.
- Standardized on Zod for all runtime schemas and removed Valibot. The
  `details` entries in `422` validation responses are now Zod issues.
- Split marketing home (`/`) from the interactive playground workspace and
  updated navigation to Home, Playground, and API.
- Redesigned playground results around Markdown and JSON tabs with elevated
  command-bar / output-panel layout and restrained accent usage.
- Moved layout, home, and docs UI into a single Svelte client application
  (`app.js`) behind a minimal Hono document shell with serialized page init data.
- Renamed the browser entry bundle from `playground.js` to `app.js` and raised
  the initial gzip budget to 80 KiB.
- Standardized validation error responses, masked internal failure details,
  validated crawl-error variants at runtime, and propagated request
  cancellation through crawl services.
- Separated production dependency composition from Hono application and route
  factories, and made cache storage injectable.
- Migrated the runtime and package-management workflow from Bun to Node.js and
  pnpm
- Replaced the Bun test runner with Vitest
- Upgraded the build and test toolchain to Vite 8 and TypeScript 7
- Replaced tsup with Rolldown and raised the Node.js requirement to version 24
- Replaced the inline playground script with a runtime-validated Svelte 5
  island composed from locally owned shadcn-svelte components.
- Split results and Markdown rendering from the initial playground bundle,
  improved clipboard and focus behavior, and strengthened HTML sanitization
  coverage.

## [0.1.0] - 2024

### Added

- Initial release
- Workflow-based crawling architecture
- Five-stage pipeline: Fetch → Extract Metadata → Parse → Clean → Convert to Markdown
- Type-safe workflow with discriminated unions
- LRU cache with configurable TTL and max size
- Rate limiting middleware (per-IP)
- Structured logging with Pino
- Metadata extraction (Open Graph, Twitter Cards, meta tags)
- Markdown conversion with GitHub Flavored Markdown support
- REST API with `/crawl` endpoint
- Result type for type-safe error handling
- Environment-based configuration
- Bun runtime support

### Technical details

- Runtime: Bun
- Framework: Hono
- HTML parser: Cheerio
- Markdown conversion: Turndown and `turndown-plugin-gfm`
- Logging: Pino
- Validation: Zod
- Language: TypeScript in strict mode

---

## Version history

- **0.1.0** - Initial release with core crawling functionality
