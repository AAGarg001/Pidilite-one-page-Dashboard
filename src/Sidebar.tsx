import logo from './assets/pidilite-official.jpg'
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Menu, X } from 'lucide-react'
import { Button } from './components/ui/button'

export function Sidebar({ collapsed, toggle }: { collapsed: boolean; toggle: () => void }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const [closing, setClosing] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 761px)')
    const closeOnDesktop = () => { if (desktop.matches) drawer.current?.close() }
    desktop.addEventListener('change', closeOnDesktop)
    return () => { desktop.removeEventListener('change', closeOnDesktop); window.clearTimeout(timer.current) }
  }, [])
  function close() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { drawer.current?.close(); return }
    setClosing(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => drawer.current?.close(), 190)
  }
  const link = <a className="nav-dashboard" href="/dashboard" aria-current="page" title="Dashboard" onClick={event => {
    if (drawer.current?.open) { event.preventDefault(); close(); window.scrollTo({ top: 0 }) }
  }}><span className="dashboard-glyph" aria-hidden="true"><i /><i /><i /><i /></span><span>Dashboard</span></a>
  return <>
    <aside className="dashboard-sidebar">
      <div className="sidebar-brand"><a href="/dashboard" className="brand" aria-label="Pidilite dashboard"><img className="brand-logo" src={logo} alt="" /></a></div>
      <nav aria-label="Main navigation">{link}</nav>
      <Button className="rail-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={toggle}>{collapsed ? <ChevronRight /> : <ChevronLeft />}</Button>
    </aside>
    <Button className="mobile-menu" aria-label="Open navigation" onClick={() => drawer.current?.showModal()}><Menu /></Button>
    <dialog aria-label="Main navigation" ref={drawer} className={'nav-drawer' + (closing ? ' closing' : '')} onClose={() => setClosing(false)} onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
      <div className="sidebar-brand"><span className="brand"><img className="brand-logo" src={logo} alt="Pidilite" /></span><Button aria-label="Close navigation" onClick={close}><X /></Button></div>
      <nav aria-label="Main navigation">{link}</nav>
    </dialog>
  </>
}
