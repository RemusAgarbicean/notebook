// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { highlight, LANGUAGES } from './highlight'
import { renderMarkdown } from './markdown'

test('highlights a known language, whatever its case or extra words', () => {
  for (const name of ['rust', 'Rust', 'rust,no_run', ' rust ']) expect(highlight('fn main() {}', name)).toContain('hljs-keyword')
  expect(highlight('mov rax, 1', 'asm')).toContain('hljs-keyword')
})

test('an unknown or missing language is escaped, not highlighted', () => {
  for (const name of ['', 'zig', 'constructor']) expect(highlight('<a> & "b"', name)).toBe('&lt;a&gt; &amp; &quot;b&quot;')
})

test('highlighted code cannot carry markup', () => {
  expect(highlight('let x = "<img src=x onerror=alert(1)>";', 'rust')).not.toContain('<img')
  expect(renderMarkdown('```rust\nlet x = "<img src=x>";\n```')).not.toContain('<img')
})

test('a fenced block in notes is highlighted and keeps its text', () => {
  const div = document.createElement('div')
  div.innerHTML = renderMarkdown('```rust\nfn main() {\n    let v: Vec<u8> = vec![];\n}\n```')
  expect(div.querySelector('.hljs-keyword')?.textContent).toBe('fn')
  expect(div.querySelector('pre')!.textContent).toBe('fn main() {\n    let v: Vec<u8> = vec![];\n}\n')
})

test('the languages this notebook is first made for can be highlighted', () => {
  for (const name of ['rust', 'c', 'cpp', 'x86asm', 'llvm', 'go', 'python']) expect(LANGUAGES).toContain(name)
})
