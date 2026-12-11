// 页面级的一次性提示（上传成功、已下架、文件已下架等），4 秒后消失；新提示替换旧提示。
import { onBeforeUnmount, ref } from 'vue'

export function useNotice(duration = 4000) {
  const notice = ref(null) // { text, tone: 'success' | 'error' }
  let timer = null

  function show(text, tone = 'success') {
    clearTimeout(timer)
    notice.value = text ? { text, tone } : null
    if (text) timer = setTimeout(() => (notice.value = null), duration)
  }

  onBeforeUnmount(() => clearTimeout(timer))
  return { notice, show }
}
