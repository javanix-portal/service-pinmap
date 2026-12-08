import { SelectRow, SettingsAction, SettingsGroup, SettingsMessage } from '@javanix-portal/widgets'
import { errorKey } from '../../api/problems'
import { LANGUAGE_NAMES, LOCALES, useT, type Locale } from '../../i18n'
import { useUpdateSettings, type UserSettings } from './queries'
import { deviceTimeZone, timeZoneOptions } from './timezone'

/** Language and timezone, both stored in the user's settings record (the server validates the zone). */
export function PrefsSection({ settings }: { settings: UserSettings }) {
  const t = useT()
  const update = useUpdateSettings()
  const device = deviceTimeZone()
  return (
    <SettingsGroup title={t('prefs.title')}>
      <SelectRow
        label={t('prefs.language')}
        value={settings.locale}
        onChange={(v) => update.mutate({ locale: v as Locale })}
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANGUAGE_NAMES[l]}
          </option>
        ))}
      </SelectRow>
      <SelectRow
        label={t('prefs.timezone')}
        value={settings.timezone}
        onChange={(timezone) => update.mutate({ timezone })}
      >
        {timeZoneOptions(settings.timezone).map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </SelectRow>
      {device !== settings.timezone && (
        <SettingsAction onClick={() => update.mutate({ timezone: device })}>
          {t('prefs.useDevice', { zone: device })}
        </SettingsAction>
      )}
      {update.isError && <SettingsMessage>{t(errorKey(update.error))}</SettingsMessage>}
    </SettingsGroup>
  )
}
