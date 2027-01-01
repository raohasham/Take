import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutGrid,
  Upload,
  Download,
  Undo2,
  Redo2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Maximize,
  Minimize,
  Repeat2,
  ChevronDown,
  PenLine,
  RotateCcw,
  FileDown,
  FileArchive,
  X,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/400.css'
import './style.css'
import { openArchive } from './open'
import { maxBytes, saveProject } from '../src/trace'
import { clamp, defaults, dimensions, inCut, settings, timeline, type Settings } from '../src/model'
import { download, Frames, renderer } from './video'
import { Inspector, timecode, Select } from './Inspector'
import { Examples, examples } from './Examples'
import { Timeline } from './Timeline'
import { Help, Import, Export, Dialog } from './Dialogs'

type Project = { frames: Frames; name: string }
type Modal = 'examples' | 'import' | 'export' | 'help' | 'rename'
const fresh = { past: [] as Settings[], config: defaults, future: [] as Settings[] }
function App() {
  const [tab, setTab] = useState('Style')
  const [shot, setShot] = useState(0)
  const [project, setProject] = useState<Project>()
  const [modal, setModal] = useState<Modal>()
  const [error, setError] = useState('')
  const [menu, setMenu] = useState(false)
  const [history, setHistory] = useState(fresh)
  const last = useRef({ key: '', at: 0 })
  const { past, config, future } = history
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [rate, setRate] = useState(1)
  const screen = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const preset = useRef<HTMLInputElement>(null)
  const frames = project?.frames
  const track = useMemo(() => frames && timeline(frames.source, config), [frames, config])
  const duration = track?.duration ?? 1
  const size = frames ? dimensions(frames.source, config, 1280) : { width: 1280, height: 720 }
  const request = useRef<AbortController | null>(null)
  const [opening, setOpening] = useState(false)
  function update(patch: Partial<Settings>, group?: string) {
    const next = settings({ ...config, ...patch })
    if (JSON.stringify(next) === JSON.stringify(config)) return
    const key = group ?? Object.keys(patch).join()
    const now = performance.now()
    const merge =
      key === last.current.key &&
      now - last.current.at < 400 &&
      (group !== undefined || typeof Object.values(patch)[0] === 'number')
    last.current = { key, at: now }
    setHistory({ past: merge ? past : [...past.slice(-79), config], config: next, future: [] })
  }
  function undo() {
    last.current.key = ''
    if (past.length)
      setHistory({ past: past.slice(0, -1), config: past.at(-1)!, future: [config, ...future] })
  }
  function redo() {
    last.current.key = ''
    if (future.length)
      setHistory({ past: [...past, config], config: future[0], future: future.slice(1) })
  }
  function seek(t: number) {
    setPlaying(false)
    setTime(clamp(t, 0, duration))
  }
  function selectShot(i: number) {
    const action = track?.actions[i]
    if (!action) return
    setShot(i)
    setTab('Motion')
    const until = track.actions[i + 1]?.at ?? duration
    seek(action.at + Math.min(260, (until - action.at) / 2))
  }
  function toggle() {
    if (time >= duration) setTime(0)
    setPlaying(!playing)
  }
  function jump(dir: number) {
    const points =
      track?.actions.filter((a) => inCut(a.at, duration, config)).map((a) => a.at) ?? []
    seek(
      dir < 0
        ? (points.filter((p) => p < time - 50).at(-1) ?? 0)
        : (points.find((p) => p > time + 50) ?? duration),
    )
  }
  function open(m: Modal) {
    setPlaying(false)
    setMenu(false)
    setModal(m)
  }
  function close() {
    setModal(undefined)
  }
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Could not open the file')
  async function load(file?: File, example = examples[0]) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setOpening(true)
    if (modal !== 'examples') close()
    setPlaying(false)
    setError('')
    try {
      if (file && file.size > maxBytes) throw new Error('Trace is larger than 128 MiB')
      const input = file ?? (await fetch('./' + example.id + '.zip', { signal }))
      if (input instanceof Response && !input.ok)
        throw new Error('Could not open this example. Please try again.')
      const bytes = await input.arrayBuffer()
      const src = await openArchive(bytes, signal)
      const frames = new Frames(src)
      try {
        await frames.get(src.frames[0].key)
      } catch {
        frames.dispose()
        throw new Error('Unable to decode the first screenshot.')
      }
      if (signal.aborted) {
        frames.dispose()
        return
      }
      if (modal === 'examples') close()
      setProject({
        frames,
        name: file?.name.replace(/(?:\.take)?\.zip$/i, '') || example.name,
      })
      setHistory({ ...fresh, config: src.config ?? defaults })
      last.current.key = ''
      setTime(file ? 0 : 580)
      setTab('Style')
      setShot(0)
      setExpanded(false)
    } catch (e) {
      if (!signal.aborted) {
        if (modal === 'examples') close()
        fail(e)
      }
    } finally {
      if (request.current === controller) setOpening(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])
  useEffect(() => () => frames?.dispose(), [frames])
  useEffect(() => {
    setTime((t) => Math.min(t, duration))
  }, [duration])
  const draw = useRef<ReturnType<typeof renderer> | undefined>(undefined)
  useEffect(() => {
    if (frames && track && screen.current)
      draw.current = renderer(screen.current, frames, track, config)
  }, [frames, track, config])
  useEffect(() => {
    draw.current?.(time).catch(fail)
  }, [time, track])
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let raf = 0
    let t = time
    function frame(now: number) {
      t += (now - last) * rate
      last = now
      if (t >= duration) {
        if (!loop) {
          seek(duration)
          return
        }
        t %= duration
      }
      setTime(t)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing, duration, rate, loop])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setExpanded(false)
        setMenu(false)
      }
      if (
        modal ||
        !project ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        toggle()
      } else if (e.key === 'ArrowLeft') seek(time - 100)
      else if (e.key === 'ArrowRight') seek(time + 100)
      else if (e.key === 'Home') seek(0)
      else if (e.key === 'End') seek(duration)
      else if (e.key === '?') open('help')
      else if (e.key === 'f' && !e.metaKey && !e.ctrlKey) setExpanded(!expanded)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function choose() {
    input.current?.click()
  }
  return (
    <div
      className={'app' + (expanded ? ' expanded' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        if (!modal) setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const file = e.dataTransfer.files[0]
        if (file && (!modal || modal === 'import')) void load(file)
      }}
    >
      <input
        hidden
        type="file"
        accept=".zip"
        ref={input}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void load(file)
          e.target.value = ''
        }}
      />
      <input
        hidden
        type="file"
        accept=".json"
        ref={preset}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file)
            try {
              const patch = JSON.parse(await file.text())
              settings(patch)
              update(patch)
            } catch (e) {
              fail(e)
            }
        }}
      />
      <header>
        <div className="brand">
          <img src="./take.svg" alt="" />
          Take
        </div>
        {project && (
          <div className="project">
            <button className="title" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <span>{project.name}</span>
              <ChevronDown size={15} />
            </button>
            {menu && (
              <>
                <div className="dismiss" onClick={() => setMenu(false)} />
                <div className="menu">
                  <button onClick={() => open('rename')}>
                    <PenLine />
                    Rename project
                  </button>
                  <button
                    onClick={() => {
                      try {
                        const zip = saveProject(project.frames.source, config)
                        download(
                          new Blob([zip], { type: 'application/zip' }),
                          project.name + '.take.zip',
                        )
                      } catch (e) {
                        fail(e)
                      }
                      setMenu(false)
                    }}
                  >
                    <FileArchive />
                    Save project
                  </button>
                  <button
                    onClick={() => {
                      download(
                        new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }),
                        project.name + '.json',
                      )
                      setMenu(false)
                    }}
                  >
                    <FileDown />
                    Save settings
                  </button>
                  <button
                    onClick={() => {
                      update(project.frames.source.config ?? defaults)
                      setMenu(false)
                    }}
                  >
                    <RotateCcw />
                    Reset edits
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        <div className="actions">
          <div className="history">
            <button
              className="icon"
              title="Undo"
              aria-label="Undo"
              disabled={!past.length}
              onClick={undo}
            >
              <Undo2 size={18} />
            </button>
            <button
              className="icon"
              title="Redo"
              aria-label="Redo"
              disabled={!future.length}
              onClick={redo}
            >
              <Redo2 size={18} />
            </button>
          </div>
          <button
            className="secondary"
            aria-label="Examples"
            title="Example projects"
            onClick={() => open('examples')}
          >
            <LayoutGrid size={16} />
            <span>Examples</span>
          </button>
          <button
            className="secondary"
            title="Import trace"
            aria-label="Import trace"
            onClick={() => open('import')}
          >
            <Upload size={16} />
            <span>Import trace</span>
          </button>
          <button
            className="primary"
            aria-label="Export video"
            disabled={!project}
            onClick={() => open('export')}
          >
            <Download size={16} />
            <span>Export</span>
          </button>
        </div>
      </header>
      {project && frames && track ? (
        <>
          <main>
            <div className="viewer">
              <div className="stage">
                <canvas
                  aria-label="Video preview"
                  ref={screen}
                  {...size}
                  style={{ width: 'min(100cqw,' + (size.width / size.height) * 100 + 'cqh)' }}
                  onClick={toggle}
                />
              </div>
              <div className="transport">
                <div className="clock">
                  <strong>{timecode(time)}</strong>
                  <span>/</span>
                  {timecode(duration)}
                </div>
                <div className="player">
                  <button
                    className="icon"
                    aria-label="Previous action"
                    title="Previous action"
                    onClick={() => jump(-1)}
                  >
                    <SkipBack size={17} fill="currentColor" />
                  </button>
                  <button className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
                    {playing ? (
                      <Pause size={17} fill="currentColor" />
                    ) : (
                      <Play size={17} fill="currentColor" />
                    )}
                  </button>
                  <button
                    className="icon"
                    aria-label="Next action"
                    title="Next action"
                    onClick={() => jump(1)}
                  >
                    <SkipForward size={17} fill="currentColor" />
                  </button>
                </div>
                <div className="view-tools">
                  <button
                    className="icon"
                    title="Loop playback"
                    aria-label="Loop playback"
                    aria-pressed={loop}
                    onClick={() => setLoop(!loop)}
                  >
                    <Repeat2 size={18} />
                  </button>
                  <Select
                    label="Preview speed"
                    items={['0.5×', '1×', '1.5×', '2×']}
                    value={rate + '×'}
                    onChange={(v) => setRate(parseFloat(v))}
                  />
                  <button
                    className="icon"
                    title="Expand preview (F)"
                    aria-label={expanded ? 'Exit expanded view' : 'Expand preview'}
                    onClick={() => setExpanded(!expanded)}
                  >
                    {expanded ? <Minimize size={17} /> : <Maximize size={17} />}
                  </button>
                </div>
              </div>
            </div>
            <Timeline
              track={track}
              frames={frames}
              time={time}
              seek={seek}
              config={config}
              selected={tab === 'Motion' ? shot : -1}
              select={selectShot}
            />
          </main>
          <Inspector
            tab={tab}
            setTab={setTab}
            actions={track.actions}
            shot={shot}
            selectShot={selectShot}
            config={config}
            update={update}
            help={() => open('help')}
            load={() => preset.current?.click()}
            duration={duration}
            name={project.name}
          />
          {modal === 'export' && (
            <Export
              time={time}
              setQuality={(quality) => update({ quality })}
              name={project.name}
              config={config}
              frames={frames}
              track={track}
              close={close}
            />
          )}
          {modal === 'rename' && (
            <Dialog title="Rename project" close={close}>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const name = String(new FormData(e.currentTarget).get('name')).trim()
                  if (name) {
                    setProject({ ...project, name })
                    close()
                  }
                }}
              >
                <input
                  aria-label="Project name"
                  name="name"
                  defaultValue={project.name}
                  maxLength={80}
                  required
                />
                <button className="primary wide">Save</button>
              </form>
            </Dialog>
          )}
        </>
      ) : (
        <div className="empty">
          {error ? (
            <button className="secondary" onClick={choose}>
              Choose a trace
            </button>
          ) : (
            'Opening example…'
          )}
        </div>
      )}
      {modal === 'import' && <Import close={close} open={choose} sample={() => open('examples')} />}
      {modal === 'examples' && (
        <Examples
          pending={opening}
          close={() => {
            request.current?.abort()
            close()
          }}
          load={(example) => load(undefined, example)}
        />
      )}
      {modal === 'help' && <Help close={close} />}
      {opening && project && (
        <div className="toast" role="status">
          Opening trace…
          <button className="secondary" onClick={() => request.current?.abort()}>
            Cancel
          </button>
        </div>
      )}
      {dragging && <div className="drag">Drop your Playwright trace</div>}
      {error && (
        <div className="toast" role="alert">
          {error}
          <button aria-label="Dismiss" className="icon" onClick={() => setError('')}>
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
