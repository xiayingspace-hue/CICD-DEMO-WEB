// 本机登录态与退出登录（REQ-004，CONTEXT outputs/api/API-auth-004-admin.md 第 1 章）。
// 不引用 router，避免与 router/index.js 循环依赖；跳转用的 router 由调用方传入。
import { TOKEN_KEY } from './http'

export function hasToken() {
  return !!localStorage.getItem(TOKEN_KEY)
}

// 页面注册的离开提示（REQ-002 AC-023 的站内确认与 beforeunload），退出时先统一关闭
const leavePromptDisablers = new Set()

/**
 * 注册「关闭离开提示」的回调，返回注销函数。页面卸载时务必注销。
 * @param {() => void} disable
 */
export function registerLeavePrompt(disable) {
  leavePromptDisablers.add(disable)
  return () => leavePromptDisablers.delete(disable)
}

/**
 * 三个角色共用的退出处理（REQ-004 第 5 章，AC-002、AC-003）：
 * 1. 关闭 REQ-002 的离开提示；2. 只移除 token（不 clear）；3. router.replace 到登录路由（按 base 生成）。
 * 不调接口、不弹确认、登录页不带提示。登录态失效（401）时同样使用。
 */
export function logout(router) {
  for (const disable of [...leavePromptDisablers]) {
    try {
      disable()
    } catch {
      // 单个页面出错不影响退出
    }
  }
  localStorage.removeItem(TOKEN_KEY)
  return router.replace({ name: 'login' })
}
