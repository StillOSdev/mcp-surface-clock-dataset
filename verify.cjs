#!/usr/bin/env node
// Independent verifier for the MCP tool-surface clock dataset.
// Node >= 18, standard library only. No network, no account, no install.
//
//   node verify.cjs                                  # verifies the committed artifact
//   node verify.cjs artifacts/<file>.jsonl.gz        # or a specific one
//
// Every figure in MANIFEST.json is recomputed from the artifact bytes and
// compared. Exits 0 only if all of them agree.
//
// FALSE-ZERO LAW: an unreadable or empty artifact is a hard non-zero exit with
// the reason. It never reports "0 events" for a file it could not read, because
// a clean zero and a failed read are indistinguishable to whoever reads the
// output, and only one of them is a fact about the world.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'MANIFEST.json'), 'utf8'));
const file = process.argv[2] || path.join(__dirname, manifest.artifact.file);

let raw;
try {
  raw = fs.readFileSync(file);
} catch (e) {
  console.error(`NO_INPUT  cannot read ${file}: ${e.message}`);
  process.exit(2);
}
if (raw.length === 0) {
  console.error(`NO_INPUT  ${file} is empty - refusing to report zero events`);
  process.exit(2);
}

const isGz = raw[0] === 0x1f && raw[1] === 0x8b;
const body = isGz ? zlib.gunzipSync(raw) : raw;
const text = body.toString('utf8');

const lines = text.split('\n').filter((l) => l.trim());
if (lines.length === 0) {
  console.error('NO_INPUT  artifact decoded to zero rows - refusing to report zero events');
  process.exit(2);
}

// Self-hosted rows must never be in a published record of third-party surfaces.
// This is the publisher's own exclusion rule, re-checked by the reader.
const SELF = /(stillos|nolawealth|insurecentralhq|prosperity-legacy|localhost|127\.|^10\.|192\.168\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|49\.13\.49\.149)/i;

const ev = Object.create(null);
const urls = new Set();
const hosts = new Set();
const days = new Set();
let silent = 0;
let selfRows = 0;
let malformed = 0;
let first = null;
let last = null;

for (const line of lines) {
  let o;
  try {
    o = JSON.parse(line);
  } catch {
    malformed++;
    continue;
  }
  ev[o.event] = (ev[o.event] || 0) + 1;
  if (o.silent) silent++;
  urls.add(o.url);
  let host = '';
  try {
    host = new URL(o.url).host;
  } catch { /* a row whose url will not parse still counts as a row */ }
  if (host) hosts.add(host);
  if (SELF.test(host)) selfRows++;
  days.add(String(o.ts).slice(0, 10));
  if (!first || o.ts < first) first = o.ts;
  if (!last || o.ts > last) last = o.ts;
}

const checks = [];
const add = (name, got, want) => checks.push({ name, got, want });

add('malformed_rows', malformed, 0);
add('self_hosted_rows_present', selfRows, 0);
add('rows', lines.length, manifest.rows);
add('distinct_server_urls', urls.size, manifest.distinct_server_urls);
add('distinct_hosts', hosts.size, manifest.distinct_hosts);
add('silent_changes', silent, manifest.silent_changes);
add('days_with_events', days.size, manifest.window.days_with_events);
add('first_event', first, manifest.window.first_event);
add('last_event', last, manifest.window.last_event);
for (const [type, want] of Object.entries(manifest.events_by_type)) {
  add(`events.${type}`, ev[type] || 0, want);
}
add('event_types', JSON.stringify(Object.keys(ev).sort()),
  JSON.stringify(Object.keys(manifest.events_by_type).sort()));
add('events_sum_to_rows',
  Object.values(ev).reduce((a, b) => a + b, 0), lines.length - malformed);

// Digests. The one checked is the digest for the form actually handed in, so
// neither the gzip nor the raw JSONL path is privileged.
if (isGz) {
  add('bytes(gz)', raw.length, manifest.artifact.bytes_gz);
  add('sha256(gz)', crypto.createHash('sha256').update(raw).digest('hex'),
    manifest.artifact.sha256_gz);
}
add('bytes(jsonl)', body.length, manifest.artifact.bytes_jsonl);
add('sha256(jsonl)', crypto.createHash('sha256').update(body).digest('hex'),
  manifest.artifact.sha256_jsonl);

const dailyPath = path.join(__dirname, 'daily.csv');
if (fs.existsSync(dailyPath)) {
  const csv = fs.readFileSync(dailyPath);
  add('sha256(daily.csv)', crypto.createHash('sha256').update(csv).digest('hex'),
    manifest.daily_csv_sha256);
  // The CSV is a derived view, so its own totals must reconcile to the log.
  const rows = csv.toString('utf8').trim().split('\n').slice(1);
  const csvTotal = rows.reduce((a, r) => a + Number(r.split(',').pop()), 0);
  add('daily_csv_total_matches_rows', csvTotal, lines.length);
  add('daily_csv_day_count', rows.length, manifest.window.days_with_events);
}

let failed = 0;
for (const c of checks) {
  const ok = String(c.got) === String(c.want);
  if (!ok) failed++;
  const label = ok ? 'PASS' : 'FAIL';
  const detail = ok ? `got=${JSON.stringify(c.got)}`
    : `got=${JSON.stringify(c.got)}  want=${JSON.stringify(c.want)}`;
  console.log(`${label}  ${c.name.padEnd(34)} ${detail}`);
}

console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
process.exit(failed === 0 ? 0 : 1);
