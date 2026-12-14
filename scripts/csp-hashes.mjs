#!/usr/bin/env node
/* Guard the Content-Security-Policy in pwa/index.html.
   Every inline <script> must be allowed by its own sha256 hash, and the meta
   tag must not carry hashes for scripts that no longer exist. Run after any
   edit to an inline script; exits 1 when the CSP is stale. */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'pwa', 'index.html');
const html = fs.readFileSync(file, 'utf8');

const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const hashes = scripts.map(
  (src) => `sha256-${crypto.createHash('sha256').update(src, 'utf8').digest('base64')}`,
);

console.log(`inline scripts: ${hashes.length}`);
hashes.forEach((hash, i) => console.log(`  script ${i + 1}: ${hash}`));

const metaTag = html.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i);
if (!metaTag) {
  console.error('CSP meta tag not found in pwa/index.html');
  process.exit(1);
}
const contentMatch =
  metaTag[0].match(/\scontent="([^"]*)"/i) || metaTag[0].match(/\scontent='([^']*)'/i);
if (!contentMatch) {
  console.error('CSP meta tag has no content attribute');
  process.exit(1);
}

const scriptSrc = contentMatch[1]
  .split(';')
  .map((directive) => directive.trim())
  .find((directive) => directive.startsWith('script-src'));
if (!scriptSrc) {
  console.error('CSP has no script-src directive');
  process.exit(1);
}

const declared = [...scriptSrc.matchAll(/'(sha256-[A-Za-z0-9+/=]+)'/g)].map((m) => m[1]);
console.log(`hashes in CSP: ${declared.length}`);

const missing = hashes.filter((hash) => !declared.includes(hash));
const stale = declared.filter((hash) => !hashes.includes(hash));
missing.forEach((hash) => console.error(`missing from CSP: ${hash}`));
stale.forEach((hash) => console.error(`stale hash in CSP (no matching script): ${hash}`));
if (missing.length || stale.length) process.exit(1);

console.log('OK: every inline script hash is present and no stale hashes remain');
