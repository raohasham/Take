import { useRef, useEffect, type ReactNode } from 'react'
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
import {
  aspectRatios,
  defaults,
  themes,
  presets,
  preset,
  choices,
  type Settings,
  type Action,
  type ShotEdit,
} from '../src/model'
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
  update: (patch: Partial<Settings>, group?: string) => void
  tab: string
  setTab: (value: string) => void
  actions: Action[]
  shot: number
  selectShot: (index: number) => void
  help: () => void
  load: () => void
  duration: number
  name: string
}
export function Inspector({
  config: s,
  update,
  help,
  load,
  duration,
  name,
  tab,
  setTab,
  actions,
  shot,
  selectShot,
}: Props) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panel.current?.scrollTo(0, 0)
  }, [tab, shot])
  const action = actions[shot]
  const edit = s.edits[shot] ?? {}
  const applyShot = (patch: ShotEdit) => {
    const edits = { ...s.edits }
    if (Object.keys(patch).length) edits[shot] = { ...edit, ...patch }
    else delete edits[shot]
    update({ edits }, 'shot-' + shot + '-' + Object.keys(patch).join())
  }
  function choice(label: string, key: keyof typeof choices) {
    return (
      <div className="row">
        {label}
        <Select
          label={label}
          items={[...choices[key]]}
          value={s[key]}
          onChange={(v) => update({ [key]: v })}
        />
      </div>
    )
  }
  function color(label: string, key: 'cursorColor' | 'rippleColor') {
    return (
      <label className="row">
        {label}
        <span className="color-field">
          {s[key]}
          <input
            aria-label={label}
            type="color"
            value={s[key]}
            onChange={(e) => update({ [key]: e.target.value })}
          />
        </span>
      </label>
    )
  }
  const selectedPreset = Object.keys(presets).find((name) => {
    const p = preset(name)
    return (Object.keys(p) as (keyof Settings)[]).every((k) => k === 'edits' || s[k] === p[k])
  })
  const tabs = [
    ['Style', Palette],
    ['Motion', MousePointer2],
    ['Timing', Scissors],
  ] as const
  const length = (duration - (s.leadIn + s.leadOut) * 1000) / (s.end - s.start)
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
      <div className="inspector" ref={panel}>
        {tab === 'Style' ? (
          <>
            <section>
              <h3>Canvas{reset(['aspect', 'theme'])}</h3>
              <div className="row">
                Preset
                <Select
                  label="Preset"
                  value={selectedPreset ?? 'Custom'}
                  items={[...(selectedPreset ? [] : ['Custom']), ...Object.keys(presets)]}
                  onChange={(name) => {
                    if (name !== 'Custom') update({ ...preset(name), edits: s.edits })
                  }}
                />
              </div>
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
              <h3>
                Window{reset(['chrome', 'barStyle', 'padding', 'radius', 'shadow', 'border'])}
              </h3>
              <Toggle label="Browser frame" on={s.chrome} change={(chrome) => update({ chrome })} />
              {s.chrome && choice('Bar style', 'barStyle')}
              <Slider
                label="Border"
                value={s.border}
                max={6}
                unit="px"
                change={(border) => update({ border })}
              />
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
          </>
        ) : tab === 'Motion' ? (
          <>
            {action && (
              <section>
                <h3>
                  Shot {shot + 1} of {actions.length}
                  <button
                    className="icon"
                    aria-label="Reset shot"
                    title="Reset shot"
                    onClick={() => applyShot({})}
                  >
                    <RotateCcw size={14} />
                  </button>
                </h3>
                <div className="row">
                  Interaction
                  <Select
                    label="Interaction"
                    items={actions.map((a, i) => i + 1 + ' · ' + a.kind)}
                    value={shot + 1 + ' · ' + action.kind}
                    onChange={(n) => selectShot(parseInt(n) - 1)}
                  />
                </div>
                {action.at < s.leadIn * 1000 || action.at > duration - s.leadOut * 1000 ? (
                  <p>This shot is outside your trim.</p>
                ) : null}
                <input
                  className="caption"
                  aria-label="Shot caption"
                  placeholder="Add a caption…"
                  value={edit.caption ?? ''}
                  maxLength={90}
                  onChange={(e) => applyShot({ caption: e.target.value })}
                />
                {s.zoom > 1 && (
                  <>
                    <Slider
                      label="Shot zoom"
                      min={1}
                      max={2.5}
                      step={0.01}
                      unit="×"
                      value={edit.zoom ?? s.zoom}
                      change={(zoom) => applyShot({ zoom })}
                    />
                    {s.camera !== 'fit' && (
                      <details>
                        <summary>Focus point</summary>
                        <Slider
                          label="Horizontal"
                          value={Math.round(100 * (edit.x ?? action.x))}
                          unit="%"
                          max={100}
                          change={(v) => applyShot({ x: v / 100 })}
                        />
                        <Slider
                          label="Vertical"
                          value={Math.round(100 * (edit.y ?? action.y))}
                          unit="%"
                          max={100}
                          change={(v) => applyShot({ y: v / 100 })}
                        />
                      </details>
                    )}
                  </>
                )}
              </section>
            )}
            <section>
              <h3>Camera{reset(['zoom', 'camera', 'easing', 'zoomIn', 'hold', 'zoomOut'])}</h3>
              {choice('Mode', 'camera')}
              {choice('Easing', 'easing')}
              <Toggle
                label="Auto zoom"
                on={s.zoom > 1}
                change={(on) => update({ zoom: on ? defaults.zoom : 1 })}
              />
              <Slider
                label="Zoom"
                min={1}
                max={2.5}
                step={0.01}
                unit="×"
                value={s.zoom}
                change={(zoom) => update({ zoom })}
              />
              <p>
                {s.camera === 'fit'
                  ? 'Fit limits zoom to keep the whole window visible. Switch to Smart for close-ups.'
                  : s.camera === 'smart'
                    ? 'Nearby actions share a single camera move.'
                    : 'Return to the full view between interactions.'}
              </p>
              <details>
                <summary>Zoom timing</summary>
                <Slider
                  label="Zoom in"
                  min={0.1}
                  max={2.5}
                  step={0.01}
                  value={s.zoomIn}
                  unit="s"
                  change={(zoomIn) => update({ zoomIn })}
                />
                <Slider
                  label="Hold"
                  max={5}
                  step={0.01}
                  value={s.hold}
                  unit="s"
                  change={(hold) => update({ hold })}
                />
                <Slider
                  label="Zoom out"
                  min={0.1}
                  max={2.5}
                  step={0.01}
                  value={s.zoomOut}
                  unit="s"
                  change={(zoomOut) => update({ zoomOut })}
                />
              </details>
            </section>
            <section>
              <h3>
                Cursor
                {reset([
                  'cursor',
                  'cursorStyle',
                  'cursorSize',
                  'cursorColor',
                  'ripple',
                  'rippleColor',
                  'travel',
                  'hideIdle',
                ])}
              </h3>
              {choice('Shape', 'cursorStyle')}
              {color('Pointer color', 'cursorColor')}
              <Toggle label="Show cursor" on={s.cursor} change={(cursor) => update({ cursor })} />
              <Slider
                label="Size"
                min={0.5}
                max={2}
                step={0.01}
                unit="×"
                value={s.cursorSize}
                change={(cursorSize) => update({ cursorSize })}
              />
              <Slider
                label="Travel"
                min={0.1}
                max={2.5}
                step={0.01}
                value={s.travel}
                unit="s"
                change={(travel) => update({ travel })}
              />
              <Slider
                label="Hide idle"
                max={10}
                step={0.01}
                value={s.hideIdle}
                display={s.hideIdle ? s.hideIdle + 's' : 'Off'}
                change={(hideIdle) => update({ hideIdle })}
              />
              <Toggle label="Click ripple" on={s.ripple} change={(ripple) => update({ ripple })} />
              {s.ripple && color('Ring color', 'rippleColor')}
            </section>
          </>
        ) : (
          <>
            <section>
              <h3>Playback{reset(['speed', 'maxPause', 'pacing', 'leadIn', 'leadOut'])}</h3>
              {choice('Pacing', 'pacing')}
              <Slider
                label="Speed"
                min={0.25}
                max={3}
                step={0.25}
                value={s.speed}
                unit="×"
                change={(speed) => update({ speed })}
              />
              {s.pacing === 'guided' && (
                <>
                  <Slider
                    label="Max pause"
                    max={15}
                    step={0.5}
                    value={s.maxPause}
                    display={s.maxPause ? s.maxPause + 's' : 'Off'}
                    change={(maxPause) => update({ maxPause })}
                  />
                  <p>Shorten waits between interactions. Set to zero to keep long pauses.</p>
                </>
              )}
              <Slider
                label="Lead in"
                value={s.leadIn}
                max={10}
                step={0.05}
                unit="s"
                change={(leadIn) => update({ leadIn })}
              />
              <Slider
                label="Lead out"
                value={s.leadOut}
                max={10}
                step={0.05}
                unit="s"
                change={(leadOut) => update({ leadOut })}
              />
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
