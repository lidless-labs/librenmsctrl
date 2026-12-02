# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.0] - 2026-12-02

### Added

- Event and alert log tools and CLI commands accept date or entry ID bounds, a row offset, and sort order. Results include the total when LibreNMS supplies it. Date boundaries use the LibreNMS server timezone.
- `librenms_list_alerts` and `alerts list` accept severity, alert rule ID, and timestamp order filters. Order directions accept either case and are sent lowercase to LibreNMS.
- Read device syslog and LibreNMS authentication logs from MCP or the CLI, with optional syslog hostname scoping and limits from 1 to 500.
- Read alert rules with `librenms_list_alert_rules`, `librenms_get_alert_rule`, `rules list`, and `rules get <id>`.
- Opt into [Streamable HTTP](docs/streamable-http.md) with `LIBRENMS_MCP_TRANSPORT=http`. HTTP binds to loopback by default and requires bearer authentication for non-loopback binds.

### Fixed

- Port health ranks current per-second error rates. Utilization combines inbound and outbound octet rates as a percentage of port speed. Unavailable metrics sort last, and results retain raw rate fields and report `utilization_percent` as `null` when unavailable.
- The LibreNMS client rejects authenticated redirects, caps response bodies at 10 MiB, and applies the request deadline across headers and body. It sends each mutation once.
- CLI output labels remote data as untrusted, escapes display controls and delimiters, and fits within 64 KiB. JSON output adds `_external_data_notice`. Oversized JSON results return an object with `truncated: true`.

### Changed

- Effect Operator Kit v0.3.0 caps MCP tool results, including errors, at 90,000 UTF-8 bytes. Oversized results include a truncation marker and `structuredContent.truncated: true`. Results under the cap retain their existing shape.
- `tools/list` declares `readOnlyHint: true` on 14 read tools and `destructiveHint: true` on 3 confirm-gated writes. The MCP server and OpenClaw plugin share a registry that checks for missing annotations at startup.

## [0.2.2] - 2026-10-19

### Changed
- README rewritten to the OSS adoption-upgrade standard: WHAT/WHY/HOW lede with the write-gate differentiator on the first screen, an honest work-in-progress status note, centered badges, a prominent [website](https://lidless.dev/librenms-mcp) link, a keyword-rich "What it does" section, a copy-paste MCP client config, a verified `npx` quickstart, the real 13-tool list (10 reads, 3 confirm-gated safe writes) generated from `mcp-server.ts`, and "Why not just point an agent at the LibreNMS API?" plus "What librenms-mcp is not" sections.

### Added
- `LIBRENMS_REQUEST_TIMEOUT_MS` env var for per-request HTTP timeouts (default `30000` ms, minimum `1000` ms); hung requests now fail instead of waiting indefinitely.
- Maintainer-health files: `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, GitHub issue templates (`bug.yml`, `feature.yml`, `config.yml`), and a pull-request template with a no-PII / content-guard checkbox.

### Fixed
- OpenClaw plugin entry now points at the compiled `./dist/index.js`. The previous `./index.ts` entry was not in the published package, so OpenClaw and ClawHub could not load the plugin from npm.
- `@lidless-labs/effect-operator-kit` is bundled into `dist/` instead of installed from a git dependency, so installs no longer need to build it.
- Pinned `undici` to `^7.28.0`. undici 8 requires Node >= 22.19.0, which broke the declared Node 20 support.
- The npm publish workflow and package metadata from the v0.2.1 release line are now on the default branch, and the publish job audits runtime dependencies only (`npm audit --omit=dev`).
- Refreshed the lockfile with `npm audit fix`; runtime dependencies audit clean.

## [0.2.0]

### Added
- 10 read tools (`librenms_status`, `librenms_list_devices`, `librenms_get_device`, `librenms_list_ports`, `librenms_get_port`, `librenms_port_health`, `librenms_list_alerts`, `librenms_get_alert`, `librenms_alert_history`, `librenms_event_log`).
- 3 confirm-gated safe-write tools (`librenms_ack_alert`, `librenms_unmute_alert`, `librenms_set_maintenance`), each requiring an explicit `confirm: true`.
- Three-tier write gating (open reads, confirm-gated safe writes, destructive tier deferred), TypeBox input validation on every tool call, and token redaction in all log and error output.
