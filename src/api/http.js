// 请求封装：统一基础路径、令牌、超时与错误形态。
// 业务错误抛 ApiError（带接口清单里的 code）；网络失败、超时、无法解析的响应抛 code 为空的 ApiError。

const BASE = import.meta.env.VITE_API_BASE

// 需求第 9 章：登录接口响应超过 10 秒视为网络异常；auth/me 超过 10 秒视为超时，按未登录处理（AC-013）
export const TIMEOUT_MS = 10000

export const TOKEN_KEY = 'token'

export class ApiError extends Error {
  constructor(code, status, body) {
    super(code || 'NETWORK_ERROR')
    this.code = code || null
    this.status = status ?? null
    // 校验失败时接口附带的逐字段提示（API-defect-002-user：DEFECT_VALIDATION_FAILED）
    this.fieldErrors = Array.isArray(body?.fieldErrors) ? body.fieldErrors : []
  }
}

// 带登录态的请求收到 AUTH_UNAUTHENTICATED 时的统一处理（回登录页），由 main.js 注册
let unauthenticatedHandler = null
export function setUnauthenticatedHandler(fn) {
  unauthenticatedHandler = fn
}

export async function request(path, { method = 'GET', body, auth = false, timeout = TIMEOUT_MS } = {}) {
  const headers = { Accept: 'application/json' }
  // FormData 由浏览器自行带 multipart 边界，不手动设 Content-Type
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (auth) {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) headers.Authorization = `Bearer ${token}`
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  let res
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined || isForm ? body : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch {
    throw new ApiError(null)
  } finally {
    clearTimeout(timer)
  }

  let data = null
  try {
    data = await res.json()
  } catch {
    // 响应体不是 JSON
  }

  if (res.ok && data) return data
  const err = new ApiError(data && typeof data.code === 'string' ? data.code : null, res.status, data)
  // /auth/me 的 401 由登录页自行处理（按未登录），不在此跳转
  if (auth && err.code === 'AUTH_UNAUTHENTICATED' && path !== '/auth/me') unauthenticatedHandler?.()
  throw err
}

/**
 * 带进度、可取消的 multipart 上传（fetch 不能报告上传进度，REQ-005 API 第 7 章）。
 * - 不限总时长；连续 idleTimeout 毫秒没有任何进度即中止并按失败处理，
 *   进度到 100% 后等待响应的时间同样计入（PR #17 Q2 b、D16）。
 * - 成功：resolve 响应 JSON；业务错误、网络失败、无进度超时：reject ApiError（超时 err.timeout = true）；
 *   调用 abort() 后：reject ApiError，err.aborted = true。
 * - 401 AUTH_UNAUTHENTICATED 与 request() 一样交给统一处理（回登录页）。
 * @returns {{ promise: Promise<any>, abort: () => void }}
 */
export function uploadWithProgress(path, formData, { onProgress, idleTimeout = 60000 } = {}) {
  const xhr = new XMLHttpRequest()
  let timer = null
  let settled = false
  let aborted = false
  let timedOut = false

  const promise = new Promise((resolve, reject) => {
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(value)
    }
    const fail = (extra = {}) => finish(reject, Object.assign(new ApiError(null), extra))
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        timedOut = true
        xhr.abort()
      }, idleTimeout)
    }

    xhr.open('POST', `${BASE}${path}`)
    xhr.setRequestHeader('Accept', 'application/json')
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)

    xhr.upload.onprogress = (e) => {
      arm()
      if (e.lengthComputable && e.total > 0) onProgress?.(Math.min(100, Math.round((e.loaded / e.total) * 100)))
    }
    // 响应下载过程中也算有进度
    xhr.onprogress = arm
    xhr.onerror = () => fail()
    xhr.onabort = () => (timedOut ? fail({ timeout: true }) : fail({ aborted }))
    xhr.onload = () => {
      let data = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        // 响应体不是 JSON
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) return finish(resolve, data)
      const err = new ApiError(data && typeof data.code === 'string' ? data.code : null, xhr.status || null, data)
      if (err.code === 'AUTH_UNAUTHENTICATED') unauthenticatedHandler?.()
      finish(reject, err)
    }

    arm()
    xhr.send(formData)
  })

  return {
    promise,
    abort() {
      if (settled) return
      aborted = true
      xhr.abort()
    },
  }
}
