// REQ-005 交房文件接口 mock。路径、字段、code、HTTP 状态、校验顺序取自
// CONTEXT outputs/api/API-doc-005-admin.md 与需求第 7、8 章；演示数据参照原型 doc-005-admin-pc.data.js。
// 仅供本地开发；E2E 连 dev 后端（QA 文档「测试手段」）。签名地址无法 mock：file-url 返回 blob: 地址。
import { http, HttpResponse, delay } from 'msw'
import { ACCOUNTS, isEnabled } from './accounts'
import { parseToken } from './token'

const BASE = import.meta.env.VITE_API_BASE
const LATENCY_MS = 500
const UPLOAD_LATENCY_MS = 1500
const MAX_FILE_BYTES = 20 * 1024 * 1024
const LIMITS = { title: 100, description: 500, keyword: 50 }
const MSG = {
  fileRequired: '请选择文件',
  titleRequired: '请输入标题',
  titleTooLong: '标题不能超过 100 个字符',
  descriptionTooLong: '说明不能超过 500 个字符',
  keywordTooLong: '关键字不能超过 50 个字符',
  pageNo: '页码不正确',
  pageSize: '每页条数不正确',
}

const len = (s) => Array.from(s).length
const nowIso = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 23) + '+08:00'

const json = (body, status = 200) => HttpResponse.json(body, { status })
const err = (code, message, status, extra = {}) => json({ code, message, ...extra }, status)
const unauthenticated = () => err('AUTH_UNAUTHENTICATED', '未登录', 401)
const forbidden = () => err('AUTH_FORBIDDEN', '无权限执行此操作', 403)
const notFound = () => err('DOC_NOT_FOUND', '文件不存在或已下架', 404)
const takenDown = () => err('DOC_TAKEN_DOWN', '文件已下架', 409)
const invalid = (fieldErrors) => err('DOC_VALIDATION_FAILED', '提交内容有误，请检查后重试', 400, { fieldErrors })

// 401 → 403（角色）。通过时返回 { account, role }，否则返回应直接响应的 Response
function authenticate(request, roles) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '')
  const parsed = parseToken(token)
  if (!parsed || !Object.hasOwn(ACCOUNTS, parsed.account) || !isEnabled(parsed.account)) return { res: unauthenticated() }
  const { role } = ACCOUNTS[parsed.account]
  if (!roles.includes(role)) return { res: forbidden() }
  return { account: parsed.account, role }
}

let seq = 0
const docs = new Map() // documentId → { ...文件对象, blob? }

function mk(title, description, fileSize, uploadedAt, status = 'PUBLISHED', uploadedBy = 'CSO 01', blob = null) {
  const documentId = `doc-${String(++seq).padStart(4, '0')}`
  docs.set(documentId, {
    documentId,
    title,
    description,
    fileSize,
    uploadedAt,
    updatedAt: uploadedAt,
    status,
    uploadedBy,
    visibility: 'ALL_OWNERS',
    blob,
    seq,
  })
}

function seed() {
  docs.clear()
  seq = 0
  for (let i = 14; i >= 1; i--) {
    const d = String(i + 10).padStart(2, '0')
    mk(`设备说明书 ${i}`, `第 ${i} 份设备说明书`, 600000 + i * 50000, `2026-09-${d}T09:00:00+08:00`)
  }
  mk('旧版交房须知', '已被新版替代', 1740800, '2026-09-20T10:00:00+08:00', 'TAKEN_DOWN', 'CSO 02')
  mk('临时停水通知', '', 88000, '2026-09-25T15:00:00+08:00', 'TAKEN_DOWN')
  mk('交房须知', '收楼当天的流程、需携带的证件与注意事项', 1843200, '2026-10-08T10:15:00+08:00')
  mk('房屋使用手册', '各房间设施的使用与日常保养', 9646899, '2026-10-08T10:20:00+08:00')
  mk('保修条款（Warranty Terms）', 'DLP 内各类缺陷的保修范围与期限', 512000, '2026-10-09T09:00:00+08:00')
  mk('空调使用说明书', '', 1047552, '2026-10-09T14:30:00+08:00')
  mk('热水器使用说明书', '型号 A-200\n请先阅读安全须知', 1048575, '2026-10-10T11:05:00+08:00')
  mk('装修申请流程', '装修前须向物业提交的申请与押金说明', 734003, '2026-10-12T16:40:00+08:00')
  mk('<script>alert(1)</script> 测试标题', '说明含 <b>标签</b> 与 emoji 🏠，按文字显示', 204800, '2026-10-13T09:10:00+08:00')
  mk('长'.repeat(100), '标题 100 个字符，列表中单行省略', 1048576, '2026-10-14T10:00:00+08:00')
  mk('折扣 100% 说明_v2', '关键字含 % 或 _ 时按普通字符匹配', 99000, '2026-10-15T10:00:00+08:00')
}
seed()

// 上传时间从新到旧；相同时后创建的在前
const sorted = (rows) =>
  rows.sort((a, b) => (a.uploadedAt !== b.uploadedAt ? (a.uploadedAt < b.uploadedAt ? 1 : -1) : b.seq - a.seq))

function view(role, d) {
  const o = { documentId: d.documentId, title: d.title, description: d.description, fileSize: d.fileSize, uploadedAt: d.uploadedAt }
  if (role === 'CSO') Object.assign(o, { status: d.status, uploadedBy: d.uploadedBy, updatedAt: d.updatedAt, visibility: d.visibility })
  return o
}

function validateText(title, description) {
  const fe = []
  const t = typeof title === 'string' ? title.trim() : ''
  const ds = typeof description === 'string' ? description.trim() : ''
  if (!t) fe.push({ field: 'title', message: MSG.titleRequired })
  else if (len(t) > LIMITS.title) fe.push({ field: 'title', message: MSG.titleTooLong })
  if (len(ds) > LIMITS.description) fe.push({ field: 'description', message: MSG.descriptionTooLong })
  return { fe, title: t, description: ds }
}

// 不存在的种子文件内容：生成一份最小 PDF，正文为标题的 ASCII 部分
function seedPdf(d) {
  const text = `Mock PDF ${d.documentId}`
  const body = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${44 + text.length}>>stream\nBT /F1 14 Tf 20 60 Td (${text}) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`
  return new Blob([body], { type: 'application/pdf' })
}

export const docHandlers = [
  // 接口 1：列表。校验顺序：401 → 403 → 400
  http.get(`${BASE}/documents`, async ({ request }) => {
    await delay(LATENCY_MS)
    const a = authenticate(request, ['OWNER', 'CSO'])
    if (a.res) return a.res
    const q = new URL(request.url).searchParams
    const fe = []
    const keyword = (q.get('keyword') ?? '').trim()
    if (len(keyword) > LIMITS.keyword) fe.push({ field: 'keyword', message: MSG.keywordTooLong })
    const pageNo = q.has('pageNo') ? Number(q.get('pageNo')) : 1
    const pageSize = q.has('pageSize') ? Number(q.get('pageSize')) : 20
    if (!Number.isInteger(pageNo) || pageNo < 1) fe.push({ field: 'pageNo', message: MSG.pageNo })
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) fe.push({ field: 'pageSize', message: MSG.pageSize })
    if (fe.length) return invalid(fe)

    let rows = [...docs.values()].filter((d) => a.role === 'CSO' || (d.status === 'PUBLISHED' && d.visibility === 'ALL_OWNERS'))
    if (keyword) {
      const k = keyword.toLowerCase()
      rows = rows.filter((d) => d.title.toLowerCase().includes(k) || d.description.toLowerCase().includes(k))
    }
    rows = sorted(rows)
    const start = (pageNo - 1) * pageSize
    return json({ items: rows.slice(start, start + pageSize).map((d) => view(a.role, d)), total: rows.length, pageNo, pageSize })
  }),

  // 接口 2：上传。401 → 403 → 文件错误（类型先于大小）→ 字段错误
  http.post(`${BASE}/documents`, async ({ request }) => {
    await delay(UPLOAD_LATENCY_MS)
    const a = authenticate(request, ['CSO'])
    if (a.res) return a.res
    let form
    try {
      form = await request.formData()
    } catch {
      return invalid([{ field: 'file', message: MSG.fileRequired }])
    }
    const file = form.get('file')
    const text = validateText(form.get('title'), form.get('description') ?? '')
    if (!(file instanceof Blob)) return invalid([{ field: 'file', message: MSG.fileRequired }, ...text.fe])
    const head = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer())
    if (file.size === 0 || !/\.pdf$/i.test(file.name || '') || head !== '%PDF-') return err('DOC_FILE_TYPE_INVALID', '仅支持 PDF 格式', 400)
    if (file.size > MAX_FILE_BYTES) return err('DOC_FILE_TOO_LARGE', '文件不能超过 20MB', 400)
    if (text.fe.length) return invalid(text.fe)
    mk(text.title, text.description, file.size, nowIso(), 'PUBLISHED', ACCOUNTS[a.account].displayName, file)
    return json(view('CSO', docs.get(`doc-${String(seq).padStart(4, '0')}`)))
  }),

  // 接口 3：修改。401 → 403 → 404 → 409 → 400
  http.put(`${BASE}/documents/:documentId`, async ({ request, params }) => {
    await delay(LATENCY_MS)
    const a = authenticate(request, ['CSO'])
    if (a.res) return a.res
    const d = docs.get(params.documentId)
    if (!d) return notFound()
    if (d.status === 'TAKEN_DOWN') return takenDown()
    let body = null
    try {
      body = await request.json()
    } catch {
      // 按校验不通过处理
    }
    const text = validateText(body?.title, body?.description ?? '')
    if (text.fe.length) return invalid(text.fe)
    Object.assign(d, { title: text.title, description: text.description, updatedAt: nowIso() })
    return json(view('CSO', d))
  }),

  // 接口 4：下架
  http.post(`${BASE}/documents/:documentId/take-down`, async ({ request, params }) => {
    await delay(LATENCY_MS)
    const a = authenticate(request, ['CSO'])
    if (a.res) return a.res
    const d = docs.get(params.documentId)
    if (!d) return notFound()
    if (d.status === 'TAKEN_DOWN') return takenDown()
    d.status = 'TAKEN_DOWN'
    return json(view('CSO', d))
  }),

  // 接口 5：文件地址。OWNER 不能取已下架文件（与不存在不可区分）
  http.get(`${BASE}/documents/:documentId/file-url`, async ({ request, params }) => {
    await delay(LATENCY_MS)
    const a = authenticate(request, ['OWNER', 'CSO'])
    if (a.res) return a.res
    const d = docs.get(params.documentId)
    if (!d || (a.role === 'OWNER' && d.status !== 'PUBLISHED')) return notFound()
    const blob = d.blob ? new Blob([d.blob], { type: 'application/pdf' }) : seedPdf(d)
    return json({ url: URL.createObjectURL(blob), expiresAt: new Date(Date.now() + 600000 + 8 * 3600 * 1000).toISOString().slice(0, 19) + '+08:00' })
  }),
]

// 控制台用：模拟另一位 CSO 下架最新一份已发布文件（AC-021）、清空、恢复演示数据，例如 __mockDoc.takeDownLatest()
export const docMockControls = {
  takeDownLatest() {
    const d = sorted([...docs.values()].filter((x) => x.status === 'PUBLISHED'))[0]
    if (d) d.status = 'TAKEN_DOWN'
    return d?.documentId ?? null
  },
  clear: () => docs.clear(),
  reset: seed,
}
