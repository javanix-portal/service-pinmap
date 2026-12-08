import { Dialog } from '@javanix-portal/widgets'
import { useState } from 'react'
import { errorKey } from '../../api/problems'
import { fieldClass } from '../../components/formFields'
import { buttonClass } from '../../components/Section'
import { useT } from '../../i18n'
import type { TransportMode } from '../map/mapData'
import { TransportIcon } from '../map/TransportIcon'
import { TRANSPORT_ORDER } from '../map/transportIcons'
import type { Pin } from '../projects/queries'

interface Props {
  /** The pin the connection starts from. */
  from: Pin
  /** The pins that may take the connection (never `from`, never a pin it is already connected to). */
  targets: readonly Pin[]
  busy?: boolean
  error?: unknown
  /** Choosing the transport is the last step: the connection is made with it at once. */
  onChoose: (toId: string, mode: TransportMode) => void
  onClose: () => void
}

const row = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-base disabled:opacity-50'

/** "Connect to…": a searchable list of the pins that can take the connection, then the transport. The map is not involved. */
export function ConnectToDialog({ from, targets, busy = false, error, onChoose, onClose }: Props) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Pin | null>(null)
  const needle = query.trim().toLocaleLowerCase()
  const shown = needle
    ? targets.filter((p) => `${p.place.name} ${p.place.countryCode ?? ''}`.toLocaleLowerCase().includes(needle))
    : targets

  return (
    <Dialog
      title={
        picked
          ? t('conn.ends', { a: from.place.name, b: picked.place.name })
          : t('connect.title', { name: from.place.name })
      }
      onClose={onClose}
    >
      {picked ? (
        <>
          <p className="text-muted mb-2 text-sm font-medium">{t('connect.mode')}</p>
          <div role="group" aria-label={t('connect.mode')} className="flex flex-col">
            {TRANSPORT_ORDER.map((mode) => (
              <button
                key={mode}
                type="button"
                disabled={busy}
                className={`${row} hover:bg-accent-soft`}
                onClick={() => onChoose(picked.id, mode)}
              >
                <TransportIcon mode={mode} />
                {t(`transport.${mode}`)}
              </button>
            ))}
          </div>
          <div className="mt-4 flex justify-between gap-2">
            <button type="button" className={buttonClass} disabled={busy} onClick={() => setPicked(null)}>
              {t('common.back')}
            </button>
            <button type="button" className={buttonClass} onClick={onClose}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="block text-sm font-medium">
            {t('connect.search')}
            <input
              className={fieldClass}
              type="search"
              autoFocus
              value={query}
              maxLength={120}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {shown.length === 0 ? (
            <p role="status" className="text-muted mt-3">
              {t('connect.none')}
            </p>
          ) : (
            <ul className="mt-2 max-h-[50dvh] overflow-y-auto">
              {shown.map((pin) => (
                <li key={pin.id}>
                  <button type="button" className={`${row} hover:bg-accent-soft`} onClick={() => setPicked(pin)}>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{pin.place.name}</span>
                    {pin.place.countryCode && <span className="text-muted text-sm">{pin.place.countryCode}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {error != null && (
            <p role="alert" className="text-danger mt-3">
              {t(errorKey(error))}
            </p>
          )}
          <div className="mt-4 flex justify-end">
            <button type="button" className={buttonClass} onClick={onClose}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      )}
      {picked && error != null && (
        <p role="alert" className="text-danger mt-3">
          {t(errorKey(error))}
        </p>
      )}
    </Dialog>
  )
}
