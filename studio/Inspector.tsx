import { useState, type ReactNode } from 'react'
import {
  Palette,
  MousePointer2,
  Scissors,
  Check,
  RotateCcw,
  ChevronDown,
  RectangleHorizontal,
  Keyboard,
  ShieldCheck,
  FileDown,
  FileUp,
} from 'lucide-react'
import { aspectRatios, defaults, themes, type Settings } from '../src/model'
import { download } from './video'

export const timecode = (t: number) => {
  const ms = Math.max(0, Math.floor(t / 10))
  const [minutes, seconds, hundredths] = [
    Math.floor(ms / 6000),
    Math.floor(ms / 100) % 60,
    ms % 100,
  ].map((n) => String(n).padStart(2, '0'))

  return minutes + ':' + seconds + '.' + hundredths
}
export function Select({
  label,
  value,
  items,
  onChange,
  icon,
}: {
  label: string
  value: string
  items: string[]
  onChange: (s: string) => void
  icon?: ReactNode
}) {
  return (
    <div className="select">
      {icon}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <ChevronDown size={14} />
    </div>
  )
}
function Toggle({
  label,
  on,
  change,
}: {
  label: string
  on: boolean
  change: (on: boolean) => void
}) {
  return (
    <button className="row toggle" role="switch" aria-checked={on} onClick={() => change(!on)}>
      {label}
      <i />
    </button>
  )
}
function Slider({
  label,
  value,
  min = 0,
  max,
  step = 1,
  unit = '',
  display,
  change,
}: {
  label: string
  value: number
  min?: number
  max: number
  step?: number
  unit?: string
  display?: string
  change: (n: number) => void
}) {
  const p = ((value - min) / (max - min)) * 100
  return (
    <label className="row slider">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(+e.target.value)}
        style={{
          background: 'linear-gradient(to right, var(--green) ' + p + '%, #414145 ' + p + '%)',
        }}
      />
      <output>{display ?? value + unit}</output>
    </label>
  )
}

type Props = {
  config: Settings
  update: (patch: Partial<Settings>) => void
  help: () => void
  load: () => void
  duration: number
  name: string
}
export function Inspector({ config: s, update, help, load, duration, name }: Props) {
  const [tab, setTab] = useState('Style')
  const tabs = [
    ['Style', Palette],
    ['Motion', MousePointer2],
    ['Timing', Scissors],
  ] as const
  const length = duration / (s.end - s.start)
  function reset(keys: (keyof Settings)[]) {
    return (
      <button
        title="Reset section"
        aria-label="Reset section"
        className="icon"
        onClick={() => update(Object.fromEntries(keys.map((k) => [k, defaults[k]])))}
      >
        <RotateCcw size={14} />
      </button>
    )
  }
  return (
    <aside>
      <div className="tabs">
        {tabs.map(([title, Icon]) => (
          <button key={title} aria-pressed={title === tab} onClick={() => setTab(title)}>
            <Icon size={16} />
            {title}
          </button>
        ))}
      </div>
      <div className="inspector">
        {tab === 'Style' ? (
          <>
            <section>
              <h3>Canvas{reset(['aspect', 'theme'])}</h3>
              <div className="row">
                Aspect ratio
                <Select
                  label="Aspect ratio"
                  value={s.aspect}
                  items={[...aspectRatios]}
                  icon={<RectangleHorizontal size={17} />}
                  onChange={(v) => update({ aspect: v as Settings['aspect'] })}
                />
              </div>
              <div className="row bg-label">Background</div>
              <div className="swatches">
                {Object.entries(themes).map(([key, colors]) => (
                  <button
                    title={key}
                    aria-label={key + ' background'}
                    aria-pressed={s.theme === key}
                    key={key}
                    onClick={() => update({ theme: key as Settings['theme'] })}
                    style={{ background: 'linear-gradient(42deg, ' + colors.join(',') + ')' }}
                  >
                    {s.theme === key && <Check size={17} strokeWidth={3} />}
                  </button>
                ))}
                <button
                  aria-label="Black background"
                  aria-pressed={s.theme === '#101012'}
                  style={{ background: '#101012' }}
                  onClick={() => update({ theme: '#101012' })}
                >
                  {s.theme === '#101012' && <Check size={17} />}
                </button>
                <label
                  className="custom"
                  title="Custom color"
                  style={
                    s.theme.startsWith('#') && s.theme !== '#101012'
                      ? { background: s.theme, outline: '2px solid var(--green)' }
                      : {}
                  }
                >
                  <span>+</span>
                  <input
                    type="color"
                    aria-label="Custom color"
                    value={s.theme.startsWith('#') ? s.theme : '#5355db'}
                    onChange={(e) => update({ theme: e.target.value as Settings['theme'] })}
                  />
                </label>
              </div>
            </section>
            <section>
              <h3>Window{reset(['chrome', 'padding', 'radius', 'shadow'])}</h3>
              <Toggle label="Browser frame" on={s.chrome} change={(chrome) => update({ chrome })} />
              <Slider
                label="Padding"
                value={s.padding}
                max={30}
                unit="%"
                change={(padding) => update({ padding })}
              />
              <Slider
                label="Corners"
                value={s.radius}
                max={48}
                unit="px"
                change={(radius) => update({ radius })}
              />
              <Slider
                label="Shadow"
                value={s.shadow}
                max={100}
                unit="%"
                change={(shadow) => update({ shadow })}
              />
            </section>
            <section>
              <h3>Cursor{reset(['cursor', 'ripple'])}</h3>
              <Toggle label="Show cursor" on={s.cursor} change={(cursor) => update({ cursor })} />
              <Toggle label="Click ripple" on={s.ripple} change={(ripple) => update({ ripple })} />
            </section>
          </>
        ) : tab === 'Motion' ? (
          <>
            <section>
              <h3>Camera{reset(['zoom'])}</h3>
              <Toggle
                label="Auto zoom"
                on={s.zoom > 1}
                change={(on) => update({ zoom: on ? defaults.zoom : 1 })}
              />
              <Slider
                label="Zoom"
                min={1}
                max={2.5}
                step={0.05}
                unit="×"
                value={s.zoom}
                change={(zoom) => update({ zoom })}
              />
              <p>
                Follow clicks and focus changes. Select a zoom on the timeline to preview the
                movement.
              </p>
            </section>
            <section>
              <h3>Cursor{reset(['cursor', 'ripple', 'cursorSize'])}</h3>
              <Toggle label="Show cursor" on={s.cursor} change={(cursor) => update({ cursor })} />
              <Slider
                label="Size"
                min={0.5}
                max={2}
                step={0.1}
                unit="×"
                value={s.cursorSize}
                change={(cursorSize) => update({ cursorSize })}
              />
              <Toggle label="Click ripple" on={s.ripple} change={(ripple) => update({ ripple })} />
            </section>
          </>
        ) : (
          <>
            <section>
              <h3>Playback{reset(['speed', 'maxPause'])}</h3>
              <Slider
                label="Speed"
                min={0.25}
                max={3}
                step={0.25}
                value={s.speed}
                unit="×"
                change={(speed) => update({ speed })}
              />
              <Slider
                label="Max pause"
                max={15}
                step={0.5}
                value={s.maxPause}
                display={s.maxPause ? s.maxPause + 's' : 'Off'}
                change={(maxPause) => update({ maxPause })}
              />
              <p>Shorten waits between interactions. Set to zero to keep long pauses.</p>
            </section>
            <section className="trim">
              <h3>Trim{reset(['start', 'end'])}</h3>
              <Slider
                label="Start"
                value={s.start}
                max={1}
                step={0.001}
                display={timecode(s.start * length)}
                change={(start) => update({ start: Math.max(0, Math.min(start, s.end - 0.01)) })}
              />
              <Slider
                label="End"
                value={s.end}
                max={1}
                step={0.001}
                display={timecode(s.end * length)}
                change={(end) => update({ end: Math.min(1, Math.max(end, s.start + 0.01)) })}
              />
              <div className="row">
                Duration<code>{timecode(duration)}</code>
              </div>
            </section>
          </>
        )}
        <section>
          <h3>Settings</h3>
          <div className="actions">
            <button className="secondary" onClick={load}>
              <FileUp size={15} />
              Load
            </button>
            <button
              className="secondary"
              onClick={() =>
                download(
                  new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }),
                  name + '.json',
                )
              }
            >
              <FileDown size={15} />
              Save JSON
            </button>
          </div>
        </section>
      </div>
      <footer>
        <span>
          <ShieldCheck size={15} />
          Processed locally
        </span>
        <button
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="icon"
          onClick={help}
        >
          <Keyboard size={18} />
        </button>
      </footer>
    </aside>
  )
}
