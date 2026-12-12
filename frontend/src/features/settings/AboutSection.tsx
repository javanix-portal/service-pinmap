import { AboutGroup, labelsByLocale } from '@javanix-portal/widgets'
import { useLocale, useT } from '../../i18n'
import { useAppsUrl } from '../shell/usePortal'
import { useServerInfo } from './queries'

/** Where the source code of the app is published (the licence asks for a pointer to it). */
export const SOURCE_URL = 'https://github.com/davydov-vyacheslav/javanix-pinmap'

/** AGPL section 13: whoever uses the app over the network is told where its source is. */
export function AboutSection() {
  const t = useT()
  const locale = useLocale()
  const info = useServerInfo()
  const appsUrl = useAppsUrl(true)
  return (
    <AboutGroup
      title={t('about.title')}
      appName="Pin-map"
      version={import.meta.env.VITE_APP_VERSION || 'dev'}
      serverVersion={info.data?.version}
      serverState={info.data ? undefined : info.isError ? 'unavailable' : 'loading'}
      licence="AGPL-3.0-or-later"
      sourceUrl={SOURCE_URL}
      appsUrl={appsUrl}
      labels={labelsByLocale[locale]}
    />
  )
}
