import { useT } from '../../i18n'
import { MapView } from '../map/MapView'
import { shade } from '../map/palette'
import { SharedBadge } from '../projects/SharedBadge'
import { BrandMark, PlusIcon } from '../shell/icons'
import { SAMPLE_CONNECTIONS, SAMPLE_PINS, SAMPLE_PROJECTS } from './sampleTrip'

/**
 * A faded, read-only picture of the app behind the sign-in card: the header, the side panel with a few projects and the
 * sample trip on the real map. Static fixture, no request to the API; hidden from assistive technology and from focus.
 */
export default function SamplePreview() {
  const t = useT()
  return (
    <div
      aria-hidden="true"
      inert
      className="bg-bg pointer-events-none fixed inset-0 flex flex-col overflow-hidden opacity-35 blur-[2px] select-none motion-reduce:blur-none [@media(prefers-reduced-transparency:reduce)]:hidden"
    >
      <div className="bg-surface border-line flex h-14 shrink-0 items-center gap-2 border-b px-4 font-semibold">
        <BrandMark />
        Pin-map
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="bg-surface border-line hidden w-64 shrink-0 flex-col gap-0.5 border-r p-2 md:flex">
          {SAMPLE_PROJECTS.map((project) => (
            <div
              key={project.name}
              className={`flex min-h-11 items-center gap-2 rounded-lg px-2 ${project.current ? 'bg-accent-soft font-semibold' : ''}`}
            >
              <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: shade(project.color) }} />
              <span className="min-w-0 flex-1 truncate">{project.name}</span>
              {project.shared && <SharedBadge />}
            </div>
          ))}
          <div className="flex min-h-11 items-center gap-2 px-2">
            <PlusIcon />
            {t('projects.new')}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <MapView pins={SAMPLE_PINS} connections={SAMPLE_CONNECTIONS} color="red" />
        </div>
      </div>
    </div>
  )
}
