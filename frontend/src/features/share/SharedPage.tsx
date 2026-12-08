import { SIGN_IN_PATH } from '@javanix-portal/widgets'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { errorKey } from '../../api/problems'
import { Link } from '../../components/Link'
import { Loading } from '../../components/Loading'
import { SAFE_SCREEN, UNDER_HEADER } from '../../components/screen'
import { buttonClass, primaryClass } from '../../components/Section'
import { useT } from '../../i18n'
import { navigate, projectPath } from '../../router'
import { newId } from '../projects/ids'
import { copyName } from '../projects/names'
import { BrandMark } from '../shell/icons'
import { useShell } from '../shell/useShell'
import { rememberPendingClone } from './pendingClone'
import { useCloneShared, useSharedProject } from './queries'

// the map code is loaded when a shared project is opened, not with the rest of the app
const ProjectView = lazy(() => import('../project/ProjectView').then((m) => ({ default: m.ProjectView })))

/** The name of the app above the messages of a link that cannot be shown, so that the screen says where the visitor is. */
function Brand() {
  return (
    <p className="flex items-center gap-2 text-xl font-semibold">
      <BrandMark />
      Pin-map
    </p>
  )
}

interface Props {
  token: string
  signedIn: boolean
  /** The way back from the IdP asks to run the clone the visitor started before signing in. */
  autoClone: boolean
}

/** A project opened through its share link: read only, no sign-in needed; a signed-in visitor can clone it. */
export function SharedPage({ token, signedIn, autoClone }: Props) {
  const t = useT()
  const shared = useSharedProject(token)
  const clone = useCloneShared(token)
  const started = useRef(false)
  const shell = useShell()
  const name = shared.data?.project.name

  function cloneNow() {
    clone.mutate(
      { newProjectId: newId(), name: name ? copyName((n) => t('clone.copyOf', { name: n }), name) : undefined },
      { onSuccess: (copy) => navigate(projectPath(copy.id), true) },
    )
  }

  function onClone() {
    if (signedIn) return cloneNow()
    rememberPendingClone(token)
    window.location.assign(SIGN_IN_PATH)
  }

  useEffect(() => {
    if (autoClone && signedIn && shared.data && !started.current) {
      started.current = true
      clone.mutate(
        {
          newProjectId: newId(),
          name: copyName((n) => t('clone.copyOf', { name: n }), shared.data.project.name),
        },
        { onSuccess: (copy) => navigate(projectPath(copy.id), true) },
      )
    }
  }, [autoClone, signedIn, shared.data, clone, t])

  if (shared.isPending) return <Loading />
  if (shared.isError)
    return (
      <main className="safe-pad mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-3 p-4">
        <Brand />
        <p role="alert" className="text-danger">
          {t(errorKey(shared.error))}
        </p>
        <button type="button" className={buttonClass} onClick={() => void shared.refetch()}>
          {t('common.retry')}
        </button>
      </main>
    )
  if (shared.data === null)
    return (
      <main className="safe-pad mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 p-4">
        <Brand />
        <p role="alert" className="text-lg">
          {t('shared.unavailable')}
        </p>
        <Link to="/" className={`${buttonClass} flex items-center justify-center`}>
          {t('shared.open')}
        </Link>
      </main>
    )

  return (
    // signed in the page sits in the app frame (under the header, or in the padded phone frame); signed out it pads itself
    <div className={`flex flex-col ${signedIn ? (shell ? UNDER_HEADER : SAFE_SCREEN) : 'safe-pad h-dvh'}`}>
      <div className="bg-accent-soft border-line flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <p role="status" className="font-medium">
          {t('shared.banner')}
        </p>
        <div className="flex items-center gap-2">
          {clone.isError && (
            <span role="alert" className="text-danger text-sm">
              {t('shared.cloneFailed')}
            </span>
          )}
          <button type="button" className={primaryClass} disabled={clone.isPending} onClick={onClone}>
            {signedIn ? t('shared.clone') : t('shared.signInToClone')}
          </button>
          {signedIn && (
            <Link to="/" className={`${buttonClass} flex items-center`}>
              {t('nav.projects')}
            </Link>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <Suspense fallback={<Loading className="h-full" />}>
          <ProjectView data={shared.data} readOnly />
        </Suspense>
      </div>
    </div>
  )
}
