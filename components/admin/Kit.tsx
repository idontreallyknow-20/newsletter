'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Glide from '../kit/Glide'
import Heart from '../kit/Heart'
import Hold from '../kit/Hold'
import Magnetic from '../kit/Magnetic'
import Menu from '../kit/Menu'
import Progress from '../kit/Progress'
import Search from '../kit/Search'
import Skeleton from '../kit/Skeleton'
import Switch from '../kit/Switch'
import Tilt from '../kit/Tilt'

/** One interaction, every state it has, and where the site uses it. */
function Item({ name, where, children }: { name: string; where: string; children: ReactNode }) {
  return <section className="kit"><div><h2>{name}</h2><p className="when">{where}</p></div><div className="kit-show">{children}</div></section>
}
const State = ({ is, children }: { is: string; children: ReactNode }) => <div className="kit-state"><p className="when">{is}</p>{children}</div>

export default function Kit() {
  const [slowed, setSlowed] = useState<'1' | '4' | '10'>('1'), [reduced, setReduced] = useState(false), [light, setLight] = useState(false)
  const [on, setOn] = useState(true), [day, setDay] = useState<'all' | 'daily' | 'long'>('all'), [work, setWork] = useState<'idle' | 'busy' | 'done'>('idle')
  const [held, setHeld] = useState(0), [liked, setLiked] = useState(false), [q, setQ] = useState(''), [ready, setReady] = useState(true)
  useEffect(() => {
    if (work === 'idle') return
    const t = setTimeout(() => setWork(work === 'busy' ? 'done' : 'idle'), work === 'busy' ? 1500 * Number(slowed) : 2000)
    return () => clearTimeout(t)
  }, [work, slowed])
  useEffect(() => { if (ready) return; const t = setTimeout(() => setReady(true), 1800); return () => clearTimeout(t) }, [ready])

  return (
    <div className={light ? 'kit-page kit-light' : 'kit-page'} data-motion={reduced ? 'reduced' : undefined} style={{ ['--slow' as string]: slowed }}>
      <h1 className="desk-h">Kit</h1>
      <p className="now-line">The ten interactions the site is built from, in every state. Slow them down to check the middle of each move.</p>
      <div className="kit-controls">
        <Glide label="Speed" value={slowed} onChange={setSlowed} options={[{ value: '1', label: 'Full speed' }, { value: '4', label: '4× slower' }, { value: '10', label: '10× slower' }]} />
        <Switch label="Reduced motion" checked={reduced} onChange={setReduced} />
        <Switch label="Daylight colours" checked={light} onChange={setLight} />
      </div>

      <Item name="Hold" where="Stopping, sending and erasing in the dashboard">
        <State is="Try it"><Hold onConfirm={() => setHeld(n => n + 1)}>Hold to send</Hold></State>
        <State is="Confirmed"><p role="status">{held === 0 ? 'Not yet' : held === 1 ? 'Once' : `${held} times`}</p></State>
        <State is="Unavailable"><Hold disabled onConfirm={() => {}}>Hold to send</Hold></State>
      </Item>
      <Item name="Glide" where="Daily or weekly, archive filters, languages">
        <State is="Try it, or use the arrow keys"><Glide label="Show" value={day} onChange={setDay} options={[{ value: 'all', label: 'All' }, { value: 'daily', label: 'Daily' }, { value: 'long', label: 'Explainers' }]} /></State>
      </Item>
      <Item name="Switch" where="The Chinese edition on the sign-up form, sending on or off">
        <State is="Try it"><Switch label={on ? 'On' : 'Off'} checked={on} onChange={setOn} /></State>
        <State is="Unavailable, off"><Switch label="Off" checked={false} disabled /></State>
        <State is="Unavailable, on"><Switch label="On" checked disabled /></State>
      </Item>
      <Item name="Progress" where="Subscribe, save, send a test">
        <State is="Try it"><Progress type="button" className="btn--sun" state={work} busy="Adding you" done="You’re on the list" onClick={() => setWork('busy')}>Subscribe</Progress></State>
        <State is="Working"><Progress type="button" state="busy" busy="Saving" done="Saved">Save</Progress></State>
        <State is="Finished"><Progress type="button" state="done" busy="Saving" done="Saved">Save</Progress></State>
        <State is="Unavailable"><Progress type="button" state="idle" busy="Saving" done="Saved" disabled>Save</Progress></State>
      </Item>
      <Item name="Magnetic" where="The Subscribe button on the front page">
        <State is="Bring a mouse near it"><Magnetic><button type="button" className="btn btn--sun">Subscribe</button></Magnetic></State>
      </Item>
      <Item name="Menu" where="Share on an issue, drafts in Write">
        <State is="Opens where there’s room"><Menu label="Share"><button type="button">Copy the link</button><button type="button">Email it</button><button type="button">LinkedIn</button></Menu></State>
      </Item>
      <Item name="Search" where="The archive, the reader list">
        <State is="Try it"><Search value={q} onChange={setQ} label="Search" text="Search" clear="Clear" /></State>
        <State is="Holding text"><Search value="tariffs" onChange={() => {}} label="Search, filled in" text="Search" clear="Clear" /></State>
      </Item>
      <Item name="Heart" where="Keep, on every issue">
        <State is="Try it"><Heart on={liked} onChange={setLiked} label="Keep" onLabel="Kept" /></State>
        <State is="Kept"><Heart on onChange={() => {}} label="Keep" onLabel="Kept" /></State>
      </Item>
      <Item name="Tilt" where="Today’s front page and the explainers">
        <State is="Move a mouse across it"><Tilt><div className="kit-sheet"><b>Daily<span className="dot" />Brief</b><p>Swings with how fast you go, then settles.</p></div></Tilt></State>
      </Item>
      <Item name="Skeleton" where="Every dashboard page while it loads">
        <State is="Loaded, then loading"><button type="button" className="btn" disabled={!ready} onClick={() => setReady(false)}>Load it again</button></State>
        <div className="kit-bones"><Skeleton ready={ready} rows={3}><ul>{['It holds the shape of the page', 'Then hands over in place', 'So nothing jumps'].map(x => <li key={x}>{x}</li>)}</ul></Skeleton></div>
      </Item>
    </div>
  )
}
