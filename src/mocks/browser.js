import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'
import { setDisabled, resetOverrides } from './accounts'
import { defectMockControls } from './defects'
import { docMockControls } from './docs'

export const worker = setupWorker(...handlers)

// 控制台 / E2E 用：模拟账号被停用（TC-029），例如 __mockAuth.disable('owner-revoke')
window.__mockAuth = {
  disable: (account) => setDisabled(account, true),
  enable: (account) => setDisabled(account, false),
  reset: resetOverrides,
}

// 控制台 / E2E 用：模拟派单、改 DLP 截止日，例如 __mockDefect.setStatus('seed-pending', 'DISPATCHED')
window.__mockDefect = defectMockControls

// 控制台用：交房文件（REQ-005），例如 __mockDoc.takeDownLatest() 模拟另一位 CSO 刚下架、__mockDoc.clear() 看空状态
window.__mockDoc = docMockControls

export function startMock() {
  return worker.start({
    onUnhandledRequest: 'bypass',
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  })
}
