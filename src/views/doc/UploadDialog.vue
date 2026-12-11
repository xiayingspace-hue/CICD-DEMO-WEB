<script setup>
// 上传文件弹窗（REQ-005 AC-002~AC-006，需求第 4、8 章）。
// 提交前先在前端校验（D11），不通过不发请求；上传中显示进度、按钮禁用、可取消；
// 失败（网络、服务异常、连续 60 秒没有进度）提示「上传失败，请稍后重试」，已选文件、标题、说明保留。
import { ref, watch } from 'vue'
import { ApiError } from '@/api/http'
import { ERROR_CODES, MESSAGES, defaultTitle, uploadDocument, validateFile, validateText } from '@/api/doc'
import { formatFileSize } from '@/utils/format'
import UiButton from '@/components/UiButton.vue'
import DocModal from './DocModal.vue'

const props = defineProps({ open: { type: Boolean, required: true } })
// close(canceled)：canceled 为 true 表示中止了进行中的上传
const emit = defineEmits(['close', 'uploaded'])

const file = ref(null)
const title = ref('')
const description = ref('')
const errors = ref({})
const failed = ref('')
const busy = ref(false) // 校验或上传进行中（含读取文件头），防止重复提交
const uploading = ref(false)
const progress = ref(0)
let current = null // { abort }

function reset() {
  file.value = null
  title.value = ''
  description.value = ''
  errors.value = {}
  failed.value = ''
  busy.value = false
  uploading.value = false
  progress.value = 0
  current = null
}

watch(
  () => props.open,
  (open) => {
    if (open) reset()
  },
)

async function onPick(e) {
  const picked = e.target.files?.[0] ?? null
  errors.value = {}
  failed.value = ''
  file.value = picked
  if (!picked) return
  title.value = defaultTitle(picked.name) // AC-002：标题默认取文件名去掉 .pdf
  // 选择后立即提示格式与大小问题（AC-004）；提交时会再校验一次
  const msg = await validateFile(picked)
  if (file.value === picked && msg) errors.value = { file: msg }
}

function applyServerError(err) {
  const code = err instanceof ApiError ? err.code : null
  if (code === ERROR_CODES.DOC_FILE_TYPE_INVALID || code === ERROR_CODES.DOC_FILE_TOO_LARGE) {
    errors.value = { file: MESSAGES[code] }
    return
  }
  if (code === ERROR_CODES.DOC_VALIDATION_FAILED) {
    // 可能同时返回多个字段的提示
    const next = {}
    for (const fe of err.fieldErrors) {
      if (['file', 'title', 'description'].includes(fe?.field) && typeof fe.message === 'string') next[fe.field] ??= fe.message
    }
    if (Object.keys(next).length) {
      errors.value = next
      return
    }
  }
  if (code === ERROR_CODES.AUTH_FORBIDDEN) {
    failed.value = MESSAGES.AUTH_FORBIDDEN
    return
  }
  // 网络断开、超时（连续 60 秒无进度）、5xx、无法识别的 code（AC-006）
  failed.value = MESSAGES.uploadFailed
}

async function onSubmit() {
  if (busy.value) return // 只发起一次上传（需求第 8 章）
  busy.value = true
  errors.value = {}
  failed.value = ''
  try {
    const next = { ...validateText({ title: title.value, description: description.value }) }
    const fileMsg = await validateFile(file.value)
    if (fileMsg) next.file = fileMsg
    if (!props.open) return
    if (Object.keys(next).length) {
      errors.value = next // AC-003：在对应字段下提示，不上传
      return
    }

    uploading.value = true
    progress.value = 0
    current = uploadDocument(
      { file: file.value, title: title.value.trim(), description: description.value.trim() },
      { onProgress: (p) => (progress.value = p) },
    )
    const doc = await current.promise
    current = null
    uploading.value = false
    emit('uploaded', doc)
  } catch (err) {
    current = null
    uploading.value = false
    if (err?.aborted) return // 用户取消，弹窗已关闭
    applyServerError(err)
  } finally {
    busy.value = false
  }
}

function onClose() {
  const canceled = !!current
  current?.abort() // AC-005：上传中取消或关闭弹窗，中止上传，不创建文件
  current = null
  emit('close', canceled)
}
</script>

<template>
  <DocModal :open="open" title="上传文件" testid="m-upload" @close="onClose">
    <div class="field">
      <label for="up-file">文件（PDF，不超过 20MB）</label>
      <input
        id="up-file"
        type="file"
        accept=".pdf,application/pdf"
        data-testid="up-file"
        :disabled="uploading"
        @change="onPick"
      />
      <div v-if="file" class="picked" data-testid="up-picked">已选择：{{ file.name }}（{{ formatFileSize(file.size) }}）</div>
      <div v-if="errors.file" class="field-error" data-testid="e-up-file">{{ errors.file }}</div>
    </div>

    <div class="field">
      <label for="up-title">标题</label>
      <input id="up-title" v-model="title" placeholder="请输入标题" autocomplete="off" data-testid="up-title" :disabled="uploading" />
      <div v-if="errors.title" class="field-error" data-testid="e-up-title">{{ errors.title }}</div>
    </div>

    <div class="field">
      <label for="up-desc">说明（选填）</label>
      <textarea
        id="up-desc"
        v-model="description"
        rows="4"
        placeholder="简要说明文件内容，便于屋主搜索"
        data-testid="up-desc"
        :disabled="uploading"
      ></textarea>
      <div v-if="errors.description" class="field-error" data-testid="e-up-description">{{ errors.description }}</div>
    </div>

    <div v-if="uploading" class="progress-box" data-testid="up-progress-box">
      <progress class="progress" max="100" :value="progress" data-testid="up-progress" aria-label="上传进度"></progress>
      <p class="hint">上传中… <span data-testid="up-progress-text">{{ progress }}%</span></p>
    </div>

    <div v-if="failed" class="banner" role="alert" data-testid="up-fail">{{ failed }}</div>

    <template #actions>
      <UiButton data-testid="up-cancel" @click="onClose">取消</UiButton>
      <UiButton variant="primary" data-testid="up-submit" :disabled="busy" @click="onSubmit">上传</UiButton>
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

.field input:not([type='file']),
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

.picked {
  color: var(--brand-text-secondary);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}

.field-error {
  color: var(--brand-danger);
  font-size: 12.5px;
}

.progress {
  width: 100%;
  height: 6px;
  accent-color: var(--brand-accent);
}

.hint {
  margin: 4px 0 0;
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
