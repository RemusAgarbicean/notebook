import hljs from 'highlight.js/lib/common'
import armasm from 'highlight.js/lib/languages/armasm'
import llvm from 'highlight.js/lib/languages/llvm'
import x86asm from 'highlight.js/lib/languages/x86asm'

hljs.registerLanguage('x86asm', x86asm)
hljs.registerLanguage('armasm', armasm)
hljs.registerLanguage('llvm', llvm)
hljs.registerAliases(['asm', 'nasm', 'assembly'], { languageName: 'x86asm' })

/** The languages that can be highlighted, for the Language box's suggestions. Any other name is fine too. */
export const LANGUAGES: readonly string[] = hljs.listLanguages().sort()

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/**
 * Code as HTML, its tokens in `hljs-*` spans. `language` may carry more after a comma or a space,
 * as Rust docs write it (`rust,no_run`). A language that is not known comes back escaped, unhighlighted.
 */
export function highlight(code: string, language: string): string {
  const name = language.trim().split(/[\s,{]/, 1)[0].toLowerCase()
  return name && hljs.getLanguage(name) ? hljs.highlight(code, { language: name, ignoreIllegals: true }).value : escape(code)
}
