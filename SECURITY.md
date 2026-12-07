# Security policy

## Supported versions

SmoothEditor is still at version 0.x. While it is, only the latest minor release gets security fixes. Older releases get no patches.

| Version | Security fixes |
|---|---|
| Latest 0.x minor release | Yes |
| Older releases | No: update to the latest release |

This applies to every package built from this repository, which share one version number: `SmoothEditor` on NuGet and the npm packages.

## Reporting a vulnerability

Do **not** open a public issue, pull request or discussion for a security problem.

Report it privately through GitHub: on the repository page, open **Security → Report a vulnerability**. The report is visible only to you and the repository maintainers; if it is confirmed, it stays private until a fix is released and the advisory is published.

Please include:

- the affected package and version (NuGet `SmoothEditor`, or the npm package), and the browser or .NET version;
- what an attacker can do, and the steps or the smallest HTML that shows it;
- for HTML that gets through, which path it takes: the editor's output, `SmoothContentPolicy` (C#), the `./policy` allow-list (JS), `safeUrl()` / `safeLinkUrl()`, or the content script.

This is a side project maintained in spare time, so there is no fixed response time, but every report is read.

## Scope

In scope: anything that lets HTML, script or a URL get past the editor's output rules or the published allow-list and URL rule (`packages/core/spec/content-policy.json`, `packages/core/spec/url-vectors.json`) when they are used as documented, and any problem in the editor, the Blazor component or the content script that a page visitor or an editor user can trigger.

Out of scope: an application that stores or displays HTML from the browser without sanitizing it on the server. SmoothEditor does not sanitize stored HTML for you; see the Sanitizing section of the [README](README.md).
