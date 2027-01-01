import { Monitor, ZoomIn, Clapperboard } from 'lucide-react'
import { indexAt, clamp, type Timeline as Track } from '../src/model'
import { type Frames } from './video'
import { timecode } from './Inspector'
import type { PointerEvent } from 'react'

export function Timeline({
  frames,
  track,
  time,
  seek,
  zoom,
}: {
  frames: Frames
  track: Track
  time: number
  seek: (t: number) => void
  zoom: number
}) {
  const { duration, actions } = track
  const inc =
    [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].find(
      (v) => duration <= v * 11000,
    ) ?? 3600
  const ticks = Array.from({ length: Math.ceil(duration / (inc * 1000)) }, (_, i) =>
    Number((i * inc).toFixed(1)),
  )
  function scrub(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    seek(clamp((e.clientX - r.left) / r.width) * duration)
  }
  return (
    <div className="timeline">
      <div className="labels">
        <div className="track-title">
          <Clapperboard size={15} />
        </div>
        <div>
          <Monitor size={16} />
          Screen
        </div>
        <div>
          <ZoomIn size={16} />
          Zoom
        </div>
      </div>
      <div
        className="tracks"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          scrub(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e)
        }}
      >
        <div className="ruler">
          {ticks.map((v) => (
            <div
              key={v}
              style={{
                left: (v * 100000) / duration + '%',
                width: (inc * 100000) / duration + '%',
              }}
            >
              <span>{v}s</span>
              <i />
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>
        <div className="film">
          {Array.from({ length: 14 }, (_, i) => {
            const key =
              track.frames[Math.max(0, indexAt(track.frames, (duration * (i + 0.5)) / 14))].key
            return <img key={i} draggable="false" alt="" src={frames.url(key)} />
          })}
        </div>
        <div className="zooms">
          {zoom > 1 &&
            actions
              .filter((a) => a.at >= 0 && a.at <= duration)
              .map(({ at }, i, visible) => {
                const start = Math.max(0, at - 640, (at + (visible[i - 1]?.at ?? -Infinity)) / 2)
                const end = Math.min(
                  duration,
                  at + 790,
                  (at + (visible[i + 1]?.at ?? Infinity)) / 2,
                )
                return (
                  <button
                    key={i}
                    title={'Zoom at ' + timecode(at)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => seek(at)}
                    style={{
                      left: (100 * start) / duration + '%',
                      width: 'calc(' + (100 * (end - start)) / duration + '% - 4px)',
                    }}
                  >
                    <ZoomIn size={14} />
                    {zoom}×
                  </button>
                )
              })}
        </div>
        <div className="head" style={{ left: clamp(time / duration) * 100 + '%' }} />
        <input
          type="range"
          className="sr"
          aria-label="Playhead"
          min="0"
          max={duration}
          value={time}
          onChange={(e) => seek(+e.target.value)}
        />
      </div>
    </div>
  )
}
