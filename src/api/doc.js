// 交房文件接口（REQ-005），见 CONTEXT outputs/api/API-doc-005-admin.md
import { ApiError, TOKEN_KEY, request, uploadWithProgress } from './http'
import { fetchMe } from './auth'
import { charLength } from '@/utils/format'

export const ERROR_CODES = {
  AUTH_UNAUTHENTICATED: 'AUTH_UNAUTHENTICATED',
  AUTH_FORBIDDEN: 'AUTH_FORBIDDEN',
  DOC_NOT_FOUND: 'DOC_NOT_FOUND',
  DOC_TAKEN_DOWN: 'DOC_TAKEN_DOWN',
  DOC_VALIDATION_FAILED: 'DOC_VALIDATION_FAILED',
  DOC_FILE_TYPE_INVALID: 'DOC_FILE_TYPE_INVALID',
  DOC_FILE_TOO_LARGE: 'DOC_FILE_TOO_LARGE',
}

// 提示文案：需求第 7 章（校验）、第 9 章「界面文案」与接口清单「展示文案」列
export const MESSAGES = {
  AUTH_FORBIDDEN: '无权限执行此操作',
  DOC_NOT_FOUND: '文件不存在或已下架',
  DOC_TAKEN_DOWN: '文件已下架',
  DOC_FILE_TYPE_INVALID: '仅支持 PDF 格式',
  DOC_FILE_TOO_LARGE: '文件不能超过 20MB',
  fileRequired: '请选择文件',
  titleRequired: '请输入标题',
  titleTooLong: '标题不能超过 100 个字符',
  descriptionTooLong: '说明不能超过 500 个字符',
  keywordTooLong: '关键字不能超过 50 个字符',
  loadFailed: '加载失败，请稍后重试',
  uploadFailed: '上传失败，请稍后重试',
  network: '网络异常，请稍后重试',
  uploaded: '上传成功',
  updated: '修改成功',
  takenDown: '已下架',
  uploadCanceled: '已取消上传',
  empty: '暂无交房文件',
  emptySearch: '没有找到相关文件',
}

export const LIMITS = {
  fileBytesMax: 20 * 1024 * 1024,
  title: 100,
  description: 500,
  keyword: 50,
}

export const PAGE_SIZE = 20

// 上传连续 60 秒没有进度视为失败，不限总时长（需求第 9 章，PR #17 Q2 b）
export const UPLOAD_IDLE_TIMEOUT_MS = 60000

// status 枚举（接口清单）；tone 为标签样式
export const STATUS = {
  PUBLISHED: { label: '已发布', tone: 'success' },
  TAKEN_DOWN: { label: '已下架', tone: 'neutral' },
}

/** 列表中的说明：换行显示为空格（需求第 8 章、AC-018） */
export function flattenDescription(s) {
  return String(s ?? '').replace(/\r\n|\r|\n/g, ' ')
}

/** 默认标题：文件名去掉 .pdf 扩展名（AC-002） */
export function defaultTitle(fileName) {
  return String(fileName).replace(/\.pdf$/i, '')
}

/** 搜索关键字：去首尾空格（含全角空格、制表符、换行）后不超过 50 个字符。返回 { keyword, error } */
export function normalizeKeyword(raw) {
  const keyword = String(raw ?? '').trim()
  return { keyword, error: charLength(keyword) > LIMITS.keyword ? MESSAGES.keywordTooLong : '' }
}

/** 标题、说明校验（需求第 7 章，AC-003、AC-007）。返回 { title?, description? } 逐字段提示 */
export function validateText({ title, description }) {
  const errors = {}
  const t = String(title ?? '').trim()
  if (!t) errors.title = MESSAGES.titleRequired
  else if (charLength(t) > LIMITS.title) errors.title = MESSAGES.titleTooLong
  if (charLength(String(description ?? '').trim()) > LIMITS.description) errors.description = MESSAGES.descriptionTooLong
  return errors
}

const PDF_MAGIC = '%PDF-'

async function readHeader(file) {
  const buf = await file.slice(0, PDF_MAGIC.length).arrayBuffer()
  return String.fromCharCode(...new Uint8Array(buf))
}

/**
 * 文件校验（需求第 7 章，AC-004，D11）。未选文件 → 请选择文件；扩展名不是 .pdf、空文件、
 * 文件头不是 %PDF- → 仅支持 PDF 格式（先于大小，与接口顺序一致）；超过 20MB → 文件不能超过 20MB。
 * 返回提示文案，通过返回空串。
 */
export async function validateFile(file) {
  if (!file) return MESSAGES.fileRequired
  if (!/\.pdf$/i.test(file.name) || file.size === 0) return MESSAGES.DOC_FILE_TYPE_INVALID
  let header = ''
  try {
    header = await readHeader(file)
  } catch {
    // 读不到文件（例如选择后文件被移走）：按格式不符处理
  }
  if (header !== PDF_MAGIC) return MESSAGES.DOC_FILE_TYPE_INVALID
  if (file.size > LIMITS.fileBytesMax) return MESSAGES.DOC_FILE_TOO_LARGE
  return ''
}

// 当前登录角色（GET /auth/me）。同一令牌只请求一次，供侧栏入口与页面的角色判断共用；失败不缓存。
let roleCache = { token: null, promise: null }
export function fetchMyRole() {
  const token = localStorage.getItem(TOKEN_KEY)
  if (roleCache.token !== token || !roleCache.promise) {
    const promise = fetchMe().then((me) => me?.role ?? null)
    roleCache = { token, promise }
    promise.catch(() => {
      if (roleCache.promise === promise) roleCache = { token: null, promise: null }
    })
  }
  return roleCache.promise
}

/** GET /documents → { items, total, pageNo, pageSize }；keyword 为空时不传（CSO 管理页不传） */
export function fetchDocuments({ keyword = '', pageNo = 1 } = {}) {
  const params = new URLSearchParams({ pageNo: String(pageNo), pageSize: String(PAGE_SIZE) })
  if (keyword) params.set('keyword', keyword)
  return request(`/documents?${params}`, { auth: true })
}

/** POST /documents（multipart：file、title、description）。返回 { promise, abort } */
export function uploadDocument({ file, title, description }, { onProgress } = {}) {
  const body = new FormData()
  body.append('file', file)
  body.append('title', title)
  body.append('description', description)
  return uploadWithProgress('/documents', body, { onProgress, idleTimeout: UPLOAD_IDLE_TIMEOUT_MS })
}

/** PUT /documents/{documentId} → 文件对象 */
export function updateDocument(documentId, { title, description }) {
  return request(`/documents/${encodeURIComponent(documentId)}`, { method: 'PUT', body: { title, description }, auth: true })
}

/** POST /documents/{documentId}/take-down → 文件对象 */
export function takeDownDocument(documentId) {
  return request(`/documents/${encodeURIComponent(documentId)}/take-down`, { method: 'POST', auth: true })
}

/** GET /documents/{documentId}/file-url → { url, expiresAt } */
export function fetchFileUrl(documentId) {
  return request(`/documents/${encodeURIComponent(documentId)}/file-url`, { auth: true })
}

// 只接受同源路径（接口返回以 /defect-service 开头的路径，原样使用，D14）；blob: 仅 MSW mock 产生
function isAllowedFileUrl(url) {
  if (typeof url !== 'string') return false
  if (url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\')) return true
  return url.startsWith(`blob:${location.origin}/`)
}

/**
 * 在新标签页打开文件（AC-015，API 第 7 章，D15）：先同步打开空白标签页（避免被拦截），再取签名地址。
 * 任何失败都关闭该标签页。地址不缓存、不展示、不记日志。
 * 返回 { message, reload }：message 为要提示的文案（成功或 401 已回登录页时为空）；
 * reload 为 true 时调用方须重新加载列表（DOC_NOT_FOUND，AC-009）。
 */
export async function openDocumentFile(documentId) {
  const tab = window.open('', '_blank')
  if (!tab) return { message: MESSAGES.network, reload: false }
  try {
    tab.opener = null
  } catch {
    // 忽略
  }
  try {
    const res = await fetchFileUrl(documentId)
    if (!isAllowedFileUrl(res?.url)) throw new ApiError(null)
    tab.location.replace(res.url)
    return { message: '', reload: false }
  } catch (err) {
    tab.close()
    const code = err instanceof ApiError ? err.code : null
    if (code === ERROR_CODES.AUTH_UNAUTHENTICATED) return { message: '', reload: false }
    if (code === ERROR_CODES.DOC_NOT_FOUND) return { message: MESSAGES.DOC_NOT_FOUND, reload: true }
    if (code === ERROR_CODES.AUTH_FORBIDDEN) return { message: MESSAGES.AUTH_FORBIDDEN, reload: false }
    return { message: MESSAGES.network, reload: false }
  }
}
