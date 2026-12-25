import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const repo = name => `https://github.com/lizhijie429/${name}`

test('manifest: plugin details fall back to README and README links the other plugins', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  assert.ok(manifest.files.includes('README.md'), 'README.md must be packaged for the plugin detail fallback')
  for (const locale of ['en', 'zh']) {
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'locale', `${locale}.json`), 'utf8')).meta
    assert.equal(meta.title.length > 0, true)
    assert.equal(meta.detail, undefined, `${locale} meta.detail must be omitted so DSH renders README.md`)
  }
  const zh = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')
  for (const [title, name] of [['临时文件', 'dsh-root-temp-guard'], ['推送隐私检查', 'dsh-push-privacy-guard'], ['运行时门禁', 'dsh-plugin-runtime-gate']]) {
    assert.ok(zh.includes(`- [${title}](${repo(name)})`), `README.md must link ${title}`)
  }
  const en = fs.readFileSync(path.join(ROOT, 'README.en.md'), 'utf8')
  for (const [title, name] of [['Temp file', 'dsh-root-temp-guard'], ['Push Privacy Guard', 'dsh-push-privacy-guard'], ['Runtime Gate', 'dsh-plugin-runtime-gate']]) {
    assert.ok(en.includes(`- [${title}](${repo(name)})`), `README.en.md must link ${title}`)
  }
})
