[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/StillOSdev/mcp-surface-clock-dataset/badge)](https://securityscorecards.dev/viewer/?uri=github.com/StillOSdev/mcp-surface-clock-dataset)

# The MCP tool-surface clock

[![verify](https://github.com/StillOSdev/mcp-surface-clock-dataset/actions/workflows/verify.yml/badge.svg)](https://github.com/StillOSdev/mcp-surface-clock-dataset/actions/workflows/verify.yml)

A dated record of what public Model Context Protocol servers told models they
could do, and when that changed.

```
window                    2026-09-21 .. 2026-12-04   (65 days with events)
distinct server endpoints 5,604
distinct hosts            3,595
change events             128,847
  DESCRIPTION_CHANGED     104,922
  SURFACE_CHANGED          14,182
  PARAMS_CHANGED            9,743
silent changes            121,190
```

Every figure above is recomputed from the committed bytes by `verify.cjs`.
Nothing here is asserted by the publisher and taken on trust.

```
node verify.cjs
```

## Why this cannot be rebuilt later

An MCP server's tool list is served live. There is no version history, no
changelog requirement, and no registry that snapshots descriptions. When a
server changes a tool description, the previous text is simply gone.

So this is not a dataset anyone can reproduce by crawling harder today. It
either got recorded on the day or that day does not exist. The record starts
**2026-09-21** because that is the day the clock started, and the only way to
have a longer one is to have started earlier.

## Why a description change is a security-relevant event

A tool description is not documentation. It is instruction text placed in a
model's context, which the model reads and acts on, and which arrives from a
third party at call time. 104,922 description changes across 5,604 endpoints
is a mutating instruction channel.

**121,190 of the 128,847 events are flagged `silent`** - the surface changed
with no accompanying version change. A consumer pinning a version number
would not have seen them.

## What this record does and does not say

**Observation, never accusation.** A row states that a given endpoint served a
different surface at time T than at the prior observation. It is not a finding,
a vulnerability, a judgement about the operator, or a claim that any change was
malicious. Most changes are ordinary maintenance.

**No self-hosted rows.** A record about third parties must not be padded with
the publisher's own servers. Zero rows in this dataset resolve to a host the
publisher operates, and `verify.cjs` re-checks that as `self_hosted_rows_present`
rather than asking the reader to believe it.

**An unreadable input is never a zero.** `verify.cjs` exits non-zero with
`NO_INPUT` on a missing, empty or undecodable artifact. It will not print a
clean "0 events" for a file it could not read.

## Layout

```
artifacts/surface-events-2026-09-21_2026-12-04.jsonl.gz   the full event log
daily.csv                                                 per-day counts by event type
MANIFEST.json                                             every published figure + sha256
verify.cjs                                                recomputes all of it, stdlib only
```

One event, with the fields it carries:

```
ts             observation time, ISO-8601 UTC
url            the server endpoint observed
event          SURFACE_CHANGED | PARAMS_CHANGED | DESCRIPTION_CHANGED
silent         true when the surface moved with no version change
from_version   version string before, when the server published one
to_version     version string after
added          surface elements present after and not before
removed        surface elements present before and not after
from_hash      digest of the prior surface
to_hash        digest of the observed surface
```

## Licence

Code (`verify.cjs`) is MIT. The dataset in `artifacts/` and `daily.csv` is
CC BY 4.0 - use it, redistribute it, build on it, with attribution.