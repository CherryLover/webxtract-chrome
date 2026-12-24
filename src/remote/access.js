/* ============================================================
 * 「允许命令行控制」这个开关 = 下面这组可选权限
 *
 * 不另存状态：权限在就是开，用户在 Chrome 里收回也立刻算关。
 * ============================================================ */
export const ACCESS = {
  permissions: ['nativeMessaging', 'offscreen', 'alarms'],
  origins: ['http://*/*', 'https://*/*'],
}

export const isAllowed = () => chrome.permissions.contains(ACCESS)
