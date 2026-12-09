import { useDebounceFn } from '@vueuse/core'
import { shallowRef } from 'vue'

/** A short status message that clears itself after a few seconds, as the Diagram toolbar shows after a copy. */
export function useNotice(ms = 6000) {
  const notice = shallowRef('')
  const clear = useDebounceFn(() => (notice.value = ''), ms)
  function say(text: string) {
    notice.value = text
    clear()
  }
  return { notice, say }
}
