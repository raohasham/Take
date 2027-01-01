import { Dialog } from './Dialogs'
import { ArrowUpRight } from 'lucide-react'

export const examples = [
  {
    id: 'forma',
    name: 'Forma headphones',
    category: 'Storefront',
    duration: '0:11',
    summary: 'Try three finishes and add a pair to the bag.',
  },
  {
    id: 'metrics',
    name: 'Orbit analytics',
    category: 'Dashboard',
    duration: '0:11',
    summary: 'Compare revenue and inspect a peak in the chart.',
  },
  {
    id: 'roam',
    name: 'Dolomites trip',
    category: 'Travel',
    duration: '0:10',
    summary: 'Explore a three-day itinerary and save a trip.',
  },
]

export function Examples({
  pending,
  load,
  close,
}: {
  pending: boolean
  load: (example: (typeof examples)[number]) => void
  close: () => void
}) {
  return (
    <Dialog title={pending ? 'Opening example…' : 'Example projects'} close={close}>
      <div className="gallery">
        {examples.map((example) => (
          <button
            className="example"
            disabled={pending}
            key={example.id}
            onClick={() => load(example)}
          >
            <div className="thumbnail">
              <img src={'./' + example.id + '.jpg'} alt="" />
              <time>{example.duration}</time>
            </div>
            <div className="description">
              <small>{example.category}</small>
              <strong>
                {example.name} <ArrowUpRight size={16} />
              </strong>
              <span>{example.summary}</span>
            </div>
          </button>
        ))}
      </div>
      <p>
        Each example is editable. Save your current project from the title menu before switching.
      </p>
    </Dialog>
  )
}
