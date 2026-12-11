<script setup>
// 修改文件信息弹窗（REQ-005 AC-007、AC-021）。保存前按上传的规则校验标题、说明（D4），不通过不发请求。
// 文件已被下架（DOC_TAKEN_DOWN）或不存在（DOC_NOT_FOUND）：关闭弹窗、提示并重新加载列表（由调用方处理 done）。
import { ref, watch } from 'vue'
import { ApiError } from '@/api/http'
import { ERROR_CODES, MESSAGES, updateDocument, validateText } from '@/api/doc'
import UiButton from '@/components/UiButton.vue'
import DocModal from './DocModal.vue'

const props = defineProps({
  open: { type: Boolean, required: true },
  doc: { type: Object, default: null },
})
// done({ message, tone })：保存结束，调用方关闭弹窗、提示并重新加载列表
const emit = defineEmits(['close', 'done'])

const title = ref('')
const description = ref('')
const errors = ref({})
const failed = ref('')
const saving = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    title.value = props.doc?.title ?? ''
    description.value = props.doc?.description ?? ''
    errors.value = {}
    failed.value = ''
    saving.value = false
  },
)

async function onSave() {
  if (saving.value) return
  errors.value = {}
  failed.value = ''
  const bad = validateText({ title: title.value, description: description.value })
  if (Object.keys(bad).length) {
    errors.value = bad
    return
  }
  saving.value = true
  try {
    await updateDocument(props.doc.documentId, { title: title.value.trim(), description: description.value.trim() })
    emit('done', { message: MESSAGES.updated, tone: 'success' })
  } catch (err) {
    const code = err instanceof ApiError ? err.code : null
    if (code === ERROR_CODES.DOC_TAKEN_DOWN || code === ERROR_CODES.DOC_NOT_FOUND) {
      emit('done', { message: MESSAGES[code], tone: 'error' }) // AC-021
    } else if (code === ERROR_CODES.DOC_VALIDATION_FAILED && err.fieldErrors.length) {
      const next = {}
      for (const fe of err.fieldErrors) {
        if (['title', 'description'].includes(fe?.field) && typeof fe.message === 'string') next[fe.field] ??= fe.message
      }
      if (Object.keys(next).length) errors.value = next
      else failed.value = MESSAGES.network
    } else if (code === ERROR_CODES.AUTH_FORBIDDEN) {
      failed.value = MESSAGES.AUTH_FORBIDDEN
    } else if (code !== ERROR_CODES.AUTH_UNAUTHENTICATED) {
      failed.value = MESSAGES.network
    }
  } finally {
    saving.value = false
  }
}

function onClose() {
  if (!saving.value) emit('close')
}
</script>

<template>
  <DocModal :open="open" title="修改文件信息" testid="m-edit" @close="onClose">
    <div class="field">
      <label for="ed-title">标题</label>
      <input id="ed-title" v-model="title" autocomplete="off" data-testid="ed-title" :disabled="saving" />
      <div v-if="errors.title" class="field-error" data-testid="e-ed-title">{{ errors.title }}</div>
    </div>

    <div class="field">
      <label for="ed-desc">说明（选填）</label>
      <textarea id="ed-desc" v-model="description" rows="4" data-testid="ed-desc" :disabled="saving"></textarea>
      <div v-if="errors.description" class="field-error" data-testid="e-ed-description">{{ errors.description }}</div>
    </div>

    <p class="hint" data-testid="ed-hint">文件本身不能替换；需要换文件时，下架后重新上传。</p>

    <div v-if="failed" class="banner" role="alert" data-testid="ed-fail">{{ failed }}</div>

    <template #actions>
      <UiButton data-testid="ed-cancel" :disabled="saving" @click="onClose">取消</UiButton>
      <UiButton variant="primary" data-testid="ed-save" :disabled="saving" @click="onSave">保存</UiButton>
    </template>
  </DocModal>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 16px;
}

.field label {
  color: var(--brand-text-secondary);
  font-size: 13px;
  font-weight: 500;
}

.field input,
.field textarea {
  padding: 8px 10px;
  border: 1px solid var(--brand-border-strong);
  border-radius: var(--brand-radius);
  background: var(--brand-surface);
  color: var(--brand-text-primary);
  font: inherit;
}

.field textarea {
  resize: vertical;
}

.field input:focus-visible,
.field textarea:focus-visible {
  outline: none;
  box-shadow: var(--brand-focus-ring);
}

.field-error {
  color: var(--brand-danger);
  font-size: 12.5px;
}

.hint {
  margin: 0;
  color: var(--brand-text-secondary);
  font-size: 12.5px;
}

.banner {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: var(--brand-radius);
  background: var(--brand-danger-tint);
  color: var(--brand-danger);
}
</style>
