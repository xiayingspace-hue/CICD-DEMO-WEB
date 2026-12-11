<script setup>
// 交房文件的表单弹窗外壳：标题、右上角关闭、Esc 关闭。关闭一律发 close，由调用方决定是否中止进行中的操作。
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, required: true },
  title: { type: String, required: true },
  testid: { type: String, required: true },
})
const emit = defineEmits(['close'])

const dialog = ref(null)

function onKey(e) {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      document.addEventListener('keydown', onKey)
      await nextTick()
      dialog.value?.querySelector('input, textarea, button:not(.close)')?.focus()
    } else {
      document.removeEventListener('keydown', onKey)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div v-if="open" class="overlay" :data-testid="testid">
    <div ref="dialog" class="modal" role="dialog" aria-modal="true" :aria-labelledby="`${testid}-title`">
      <button type="button" class="close" aria-label="关闭" :data-testid="`${testid}-close`" @click="emit('close')">×</button>
      <h3 :id="`${testid}-title`" class="modal-title" :data-testid="`${testid}-title`">{{ title }}</h3>
      <slot />
      <div class="modal-actions">
        <slot name="actions" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--brand-overlay);
}

.modal {
  position: relative;
  width: 520px;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 24px;
  border-radius: var(--brand-radius-lg);
  background: var(--brand-surface);
  box-shadow: var(--brand-shadow-lg);
}

.close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: var(--brand-radius);
  background: transparent;
  color: var(--brand-text-muted);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.close:hover {
  background: var(--brand-nav-hover-bg);
}

.modal-title {
  margin: 0 0 16px;
  font-size: 16px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 24px;
}
</style>
