// 오프라인 목록에 빠진 파일이 없는지, 버전이 서로 맞는지 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url), text = (f) => readFileSync(new URL(f, root), 'utf8');
test('오프라인 목록과 실제 파일이 같다', () => {
  const listed = [...text('sw.js').match(/FILES = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './').sort();
  const real = ['css', 'fonts', 'icons', 'js'].flatMap((d) => readdirSync(new URL(d, root), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.\w+$/.test(f) && !f.includes('.DS_Store'));
  assert.deepEqual(listed, [...real, 'manifest.webmanifest'].sort());
});
test('버전이 세 곳에서 같다', () => {
  const v = JSON.parse(text('package.json')).version;
  assert.ok(text('sw.js').includes(`chaenggim-${v}'`)); assert.ok(text('js/ui/settings.js').includes(`VERSION = '${v}'`));
});
test('바깥 주소를 부르지 않는다', () => {
  for (const f of ['index.html', 'css/app.css', 'js/app.js', 'js/ui/dom.js']) assert.doesNotMatch(text(f).replaceAll('http://www.w3.org/2000/svg', ''), /https?:\/\//);
});
