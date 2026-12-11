<script setup>
// 页面顶部的提示条，配合 useNotice 使用。
defineProps({ notice: { type: Object, default: null } })
</script>

<template>
  <div v-if="notice" class="toast" :class="notice.tone" :role="notice.tone === 'error' ? 'alert' : 'status'" data-testid="toast">
    {{ notice.text }}
  </div>
</template>

<style scoped>
.toast {
  position: fixed;
  top: 72px;
  left: 50%;
  z-index: 200;
  max-width: 480px;
  padding: 10px 16px;
  border-radius: var(--brand-radius);
  box-shadow: var(--brand-shadow-md);
  transform: translateX(-50%);
}

.toast.success {
  background: var(--brand-success-tint);
  color: var(--brand-success-text);
}

.toast.error {
  background: var(--brand-danger-tint);
  color: var(--brand-danger);
}
</style>
