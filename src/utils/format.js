// 需求第 9 章：所有时间按新加坡时间展示，格式 DD/MM/YYYY HH:mm

const sgFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Singapore',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function formatDateTime(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso ?? ''
  const p = Object.fromEntries(sgFormat.formatToParts(d).map((x) => [x.type, x.value]))
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`
}

/** YYYY-MM-DD → DD/MM/YYYY */
export function formatDate(date) {
  const [y, m, d] = String(date).split('-')
  return y && m && d ? `${d}/${m}/${y}` : date
}

/** 描述字数按 Unicode 码点计（需求第 7 章；与后端口径一致） */
export function charLength(s) {
  return Array.from(s).length
}

const MB = 1048576

/**
 * 文件大小（REQ-005 需求第 9 章，PR #17 Q3 a）：小于 1MB（1048576 字节）显示 KB 整数，否则 MB 一位小数；均四舍五入。
 * 1048575 → `1024 KB`，1048576 → `1.0 MB`。按整数运算，避免 toFixed 的二进制舍入误差。
 */
export function formatFileSize(bytes) {
  const b = Number(bytes)
  if (!Number.isFinite(b) || b < 0) return ''
  if (b < MB) return `${Math.floor((b * 2 + 1024) / 2048)} KB`
  const tenths = Math.floor((b * 20 + MB) / (MB * 2))
  return `${Math.floor(tenths / 10)}.${tenths % 10} MB`
}
