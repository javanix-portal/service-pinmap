import { AccountDataSection } from '@javanix-portal/widgets'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import { ApiError, errorKey } from '../../api/problems'
import { useT } from '../../i18n'
import { ME_KEY } from '../identity/queries'
import { PROJECTS_KEY } from '../projects/queries'
import { SETTINGS_KEY } from './queries'

/** The name the server gives the file, else a plain one. */
export function exportFileName(disposition: string | null): string {
  return /filename="?([^";]+)"?/.exec(disposition ?? '')?.[1] ?? 'pinmap-export.json'
}

/** Export of the user's data and deletion of the account: the flow is the widgets `AccountDataSection`, the calls and the texts are ours. */
export function DataSection() {
  const t = useT()
  const qc = useQueryClient()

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

  async function deleteAccount() {
    const { error, response } = await api.DELETE('/api/v1/me')
    if (error !== undefined) throw new ApiError(error, response.status)
    // the session is gone with the account: forget everything of it and show the sign-in screen
    qc.removeQueries({ queryKey: SETTINGS_KEY })
    qc.removeQueries({ queryKey: PROJECTS_KEY })
    qc.removeQueries({ queryKey: ['project'] })
    qc.setQueryData(ME_KEY, null)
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
      errorText={(e) => t(errorKey(e))}
      onExport={exportData}
      onDelete={deleteAccount}
    />
  )
}
