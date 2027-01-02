import { subtitles, cues } from '../src/subtitles'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Download, UploadCloud, FileArchive, Film, Check } from 'lucide-react'
import { choices, dimensions, type Settings, type Timeline } from '../src/model'
import { download, encode, snapshot, type Frames } from './video'
import { Select, timecode } from './Inspector'

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    el.current?.showModal()
  }, [])
  return (
    <dialog
      ref={el}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="dialog">
        <h2>
          {title}
          <button className="icon" aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </h2>
        {children}
      </div>
    </dialog>
  )
}

export function Import({
  close,
  open,
  sample,
}: {
  close: () => void
  open: () => void
  sample: () => void
}) {
  return (
    <Dialog title="Import trace" close={close}>
      <button className="drop" onClick={open}>
        <UploadCloud size={30} />
        <b>Choose a trace or drop it here</b>
        <span>Playwright or Take ZIP · Up to 128 MiB</span>
      </button>
      <p>
        Run this in your Playwright project. Find the ZIP inside <code>test-results/</code>.
      </p>
      <pre>npx playwright test --trace on</pre>
      <p>
        <FileArchive size={15} /> Files stay in this tab. Opening a trace replaces your current
        edit.
      </p>
      <button className="secondary wide" onClick={sample}>
        <Film size={16} />
        Browse examples
      </button>
    </Dialog>
  )
}
export function Help({ close }: { close: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" close={close}>
      {Object.entries({
        'Play or pause': 'Space',
        'Nudge 0.1s': '← / →',
        'Jump to start or end': 'Home / End',
        Undo: '⌘ / Ctrl + Z',
        Redo: '⌘ / Ctrl + Shift + Z',
        'Expand preview': 'F',
        Shortcuts: '?',
      }).map(([a, b]) => (
        <div key={a} className="row">
          {a}
          <kbd>{b}</kbd>
        </div>
      ))}
    </Dialog>
  )
}

export function Export({
  setQuality,
  time,
  close,
  name,
  frames,
  config,
  track,
}: {
  close: () => void
  name: string
  frames: Frames
  setQuality: (level: Settings['quality']) => void
  config: Settings
  time: number
  track: Timeline
}) {
  const [format, setFormat] = useState<'mp4' | 'webm' | 'gif' | 'png'>('mp4')
  const quality = config.quality
  const [size, setSize] = useState(1280)
  const [fps, setFps] = useState(30)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [file, setFile] = useState<Blob>()
  const job = useRef<AbortController | null>(null)
  const { width, height } = dimensions(frames.source, config, size)
  const gif = format === 'gif'
  async function run() {
    const controller = new AbortController()
    job.current = controller
    setError('')
    setProgress(0)
    try {
      const data =
        format === 'png'
          ? await snapshot(frames, track, config, size, time)
          : await encode(frames, track, config, format, size, fps, setProgress, controller.signal)
      if (!controller.signal.aborted) {
        setFile(data)
        download(data, name + '.' + format)
      }
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message)
    } finally {
      setProgress(null)
    }
  }
  const cancel = () => {
    job.current?.abort()
    close()
  }
  return (
    <Dialog title={file ? 'Export complete' : 'Export video'} close={cancel}>
      {file ? (
        <>
          <div className="success">
            <Check size={32} />
            <b>
              {name}.{format}
            </b>
            <span>
              {(file.size / 1048576).toFixed(1)} MB · {width} × {height}
            </span>
          </div>
          <button className="secondary wide" onClick={() => download(file, name + '.' + format)}>
            Download again
          </button>
        </>
      ) : progress !== null ? (
        <>
          <p>
            Rendering {format.toUpperCase()} on this device · {Math.floor(progress * 100)}%
          </p>
          <progress max={1} value={progress} />
          <button className="secondary wide" onClick={cancel}>
            Cancel
          </button>
        </>
      ) : (
        <>
          <div className="formats">
            {(['mp4', 'webm', 'gif', 'png'] as const).map((v) => (
              <button
                key={v}
                aria-pressed={format === v}
                onClick={() => {
                  setFormat(v)
                  setSize(v === 'gif' ? 640 : 1280)
                  setFps(v === 'gif' ? 10 : 30)
                  setError('')
                }}
              >
                {v === 'webm' ? 'WebM' : v.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="row">
            Longest edge
            <Select
              label="Longest edge"
              value={size + 'px'}
              items={(gif ? [480, 640, 800] : [854, 1280, 1920]).map((n) => n + 'px')}
              onChange={(v) => setSize(parseInt(v))}
            />
          </div>
          {format !== 'png' && (
            <div className="row">
              Frame rate
              <Select
                label="Frame rate"
                value={fps + ' fps'}
                items={(gif ? [10, 12, 15] : [24, 30, 60]).map((n) => n + ' fps')}
                onChange={(v) => setFps(parseInt(v))}
              />
            </div>
          )}
          {(format === 'mp4' || format === 'webm') && (
            <div className="row">
              Quality
              <Select
                label="Quality"
                items={[...choices.quality]}
                value={quality}
                onChange={(v) => setQuality(v as Settings['quality'])}
              />
            </div>
          )}
          <p>
            {width} × {height} ·{' '}
            {format === 'png'
              ? 'Current frame at ' + timecode(time)
              : (track.duration / 1000).toFixed(1) +
                's · ' +
                (gif ? 'Looping GIF' : format === 'webm' ? 'VP9 video' : 'H.264 video')}
          </p>
          {cues(track, config).length > 0 && (
            <div className="row">
              Subtitles
              <div className="actions">
                {(['srt', 'vtt'] as const).map((ext) => (
                  <button
                    type="button"
                    className="secondary"
                    key={ext}
                    aria-label={'Download ' + ext.toUpperCase()}
                    onClick={() => {
                      const file = new Blob([subtitles(track, config, ext)], {
                        type: ext === 'vtt' ? 'text/vtt' : 'application/x-subrip',
                      })
                      download(file, name + '.' + ext)
                    }}
                  >
                    <Download size={14} />
                    {ext.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary wide" onClick={run}>
            <Download size={16} />
            Export {format === 'webm' ? 'WebM' : format.toUpperCase()}
          </button>
        </>
      )}
    </Dialog>
  )
}
