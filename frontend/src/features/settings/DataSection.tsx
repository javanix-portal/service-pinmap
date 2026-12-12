import { AccountDataSection, CSRF_COOKIE, CSRF_HEADER, readCookie, safeRedirect } from '@javanix-portal/widgets'
import { api } from '../../api/client'
import { ApiError, errorKey } from '../../api/problems'
import { useT } from '../../i18n'

/** Served by the shared identity library: deletes the identity at the identity service, then answers `{redirect}`. */
export const ACCOUNT_DELETE_PATH = '/account/delete'

/** The deletion did not happen (any non-2xx answer or no answer): nothing was deleted. */
class DeleteFailed extends Error {}

/** The name the server gives the file, else a plain one. */
export function exportFileName(disposition: string | null): string {
  return /filename="?([^";]+)"?/.exec(disposition ?? '')?.[1] ?? 'pinmap-export.json'
}

/**
 * Export of the user's data and deletion of the account: the flow is the widgets `AccountDataSection`, the calls and the texts
 * are ours. Deleting an account is portal-wide and the dialog is the only confirmation: the app posts to its own
 * `/account/delete`, which the shared identity library forwards to the identity service. A 200 means the identity is already
 * erased (the app's data follows by back-channel, not by a call from here) and the answer says where to go; anything else
 * means nothing was deleted, and the dialog stays open with an error.
 */
export function DataSection() {
  const t = useT()

  async function exportData() {
    const { data, error, response } = await api.GET('/api/v1/me/export', { parseAs: 'blob' })
    if (error !== undefined) throw new ApiError(error, response.status)
    const url = URL.createObjectURL(data as Blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportFileName(response.headers.get('Content-Disposition'))
    link.click()
    URL.revokeObjectURL(url)
  }

  async function deleteAccount(): Promise<void> {
    let redirect: unknown
    try {
      const token = readCookie(CSRF_COOKIE)
      const response = await fetch(ACCOUNT_DELETE_PATH, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...(token ? { [CSRF_HEADER]: token } : {}) },
      })
      if (!response.ok) throw new DeleteFailed()
      // a 200 means the identity is gone: an unreadable body is not a failure, it only loses the redirect
      redirect = ((await response.json().catch(() => null)) as { redirect?: unknown } | null)?.redirect
    } catch {
      throw new DeleteFailed()
    }
    window.location.assign(typeof redirect === 'string' && redirect !== '' ? safeRedirect(redirect) : '/')
    // never settles: the page unloads, and the dialog stays busy so that a second tap does nothing
    return new Promise<void>(() => {})
  }

  return (
    <AccountDataSection
      labels={{
        cancel: t('common.cancel'),
        dataTitle: t('data.title'),
        exportData: t('data.export'),
        exporting: t('data.exporting'),
        deleteAccount: t('data.delete'),
        deleteAccountTitle: t('data.deleteTitle'),
        deleteAccountConfirm: t('data.deleteConfirm'),
      }}
      deleteBody={t('data.deleteBody')}
      errorText={(e) => t(e instanceof DeleteFailed ? 'data.deleteFailed' : errorKey(e))}
      onExport={exportData}
      onDelete={deleteAccount}
    />
  )
}
