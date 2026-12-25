'use strict';
const fs = require('fs');
const assert = require('assert');
const y = fs.readFileSync('.github/workflows/release.yml', 'utf8');
assert.ok(!/tags:\s*\[/.test(y), 'tag push must not publish');
for (const s of [
  'GITHUB_REF_NAME" == "wydaj-v$v"',
  'GITHUB_SHA" == "$main_sha"',
  '! git ls-remote --exit-code origin "refs/tags/$tag"',
  '! gh release view "$tag"',
  'gh release create "$tag" --target "$GITHUB_SHA" --draft',
  'releases/$release_id/assets',
  'sha256sum -c SHA256SUMS.txt',
  'draft=false',
  "if: env.UNSIGNED_APK != 'true'",
  'Test Android install, update and launch',
  'adb install previous/Monitor-Android.apk',
  'adb install -r Monitor-Android.apk',
  'versionCode=209',
  'Test Windows upgrade and uninstall lifecycle'
]) assert.ok(y.includes(s), 'missing release guard: ' + s);
assert.ok(!y.includes('gh release edit "$tag" --draft=false'), 'release must be verified by id before publication');
console.log('OK release guards');
