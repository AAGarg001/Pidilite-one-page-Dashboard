import { motion, useReducedMotion } from 'motion/react'
import './mobile-navigation.css'
import logo from './assets/pidilite-official.jpg'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CloudUpload, FileSpreadsheet, UsersRound, Package, Gauge, Recycle, ShoppingCart, ChevronDown, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react'
import { Button } from './components/ui/button'

const packagingRoutes = ['#packaging', '#consumption', '#procured']

function LiquidRail({ active }: { active: string }) {
  const indicator = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 761px)')
    function realign() {
      const rail = indicator.current
      const target = rail?.parentElement?.querySelector<HTMLElement>(':scope > [data-rail-active]')
      if (desktop.matches && rail && target) {
        rail.getAnimations().forEach(animation => animation.cancel())
        rail.style.top = target.offsetTop + 'px'
      }
    }
    desktop.addEventListener('change', realign)
    return () => desktop.removeEventListener('change', realign)
  }, [])
  useLayoutEffect(() => {
    const rail = indicator.current
    const target = rail?.parentElement?.querySelector<HTMLElement>(':scope > [data-rail-active]')
    if (!rail || !target) return
    const top = target.offsetTop
    // Sample the live shape before cancelling so quick switches start mid-flight.
    const previous = rail.getBoundingClientRect()
    const placed = rail.style.top !== ''
    rail.getAnimations().forEach(animation => animation.cancel())
    rail.style.top = top + 'px'
    const next = rail.getBoundingClientRect()
    if (!placed || !next.height || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const delta = previous.top - next.top
    const stretch = Math.min(44, Math.abs(delta) * .48)
    rail.animate([
      { transform: `translateY(${delta}px)`, height: previous.height + 'px' },
      { transform: `translateY(${(delta - stretch) / 2}px) scaleX(.83)`, height: next.height + stretch + 'px', borderRadius: '22px', offset: .46 },
      { transform: `translateY(${-Math.sign(delta) * 2}px) scaleX(1.04)`, height: next.height - 2 + 'px', offset: .83 },
      { transform: 'translateY(0) scaleX(1)', height: next.height + 'px' },
    ], { duration: 470, easing: 'cubic-bezier(.42,0,.2,1)' })
  }, [active])
  return <span className="liquid-rail" ref={indicator} aria-hidden="true" />
}

export function Sidebar({ active, collapsed, toggle }: { active: string; collapsed: boolean; toggle: () => void }) {
  const [expanded, setExpanded] = useState(packagingRoutes.includes(active))
  function navigation() {
    const compact = collapsed
    const open = expanded && !compact
    function link(href: string, label: string, icon: React.ReactNode) {
      return <a className="nav-dashboard" href={href} title={label} aria-label={label}
        data-rail-active={compact && active === href ? '' : undefined}
        aria-current={active === href ? 'page' : undefined} onClick={() => {
          window.scrollTo({ top: 0 })
        }}>{icon}<span>{label}</span></a>
    }
    return <nav aria-label="Main navigation">
      {compact && <LiquidRail active={active} />}
      {link('#dashboard', 'Dashboard', <span className="dashboard-glyph" aria-hidden="true"><i /><i /><i /><i /></span>)}
      <button className="nav-dashboard packaging-toggle" title="Plastic Packaging" aria-label="Plastic Packaging" aria-expanded={open}
        data-rail-active={compact && packagingRoutes.includes(active) ? '' : undefined}
        onClick={() => {
          if (compact) toggle()
          setExpanded(!open)
        }}>
        <Package /><span>Plastic Packaging</span><ChevronDown className="nav-chevron" />
      </button>
      <div className="packaging-links" inert={!open}>
        <div>
          {link('#packaging', 'Dashboard', <Gauge />)}
          {link('#consumption', 'Plastic Packaging Consumption', <Recycle />)}
          {link('#procured', 'Plastic Packaging Procured', <ShoppingCart />)}
        </div>
      </div>
      {link('#upload', 'Data Upload', <CloudUpload />)}
      {link('#report', 'Report', <FileSpreadsheet />)}
      {link('#users', 'Users', <UsersRound />)}
    </nav>
  }
  return <>
    <aside className="dashboard-sidebar">
      <div className="sidebar-brand"><a href="/dashboard" className="brand" aria-label="Pidilite dashboard"><img className="brand-logo" src={logo} alt="" /></a></div>
      {navigation()}
      <Button className="rail-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={toggle}>{collapsed ? <ChevronRight /> : <ChevronLeft />}</Button>
    </aside>
    <MobileNavigation active={active}/>
  </>
}

const mobileTabs = [
  {href:'#dashboard', label:'Dashboard', icon:LayoutGrid},
  {href:'#packaging', label:'Plastic Packaging', icon:Package},
  {href:'#upload', label:'Data Upload', icon:CloudUpload},
  {href:'#report', label:'Report', icon:FileSpreadsheet},
  {href:'#users', label:'Users', icon:UsersRound},
]
const packagingLinks = [
  {href:'#packaging', label:'Dashboard', icon:Gauge},
  {href:'#consumption', label:'Plastic Packaging Consumption', icon:Recycle},
  {href:'#procured', label:'Plastic Packaging Procured', icon:ShoppingCart},
]

function MobileNavigation({active}:{active:string}) {
  const [open,setOpen]=useState(false)
  const nav=useRef<HTMLElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const reduced=useReducedMotion()
  const current=packagingRoutes.includes(active)?1:mobileTabs.findIndex(tab=>tab.href===active)
  const index=open?1:current

  useEffect(()=>{
    if(!open) return
    function dismiss(event:Event){
      if(!nav.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event:KeyboardEvent){
      if(event.key==='Escape'){
        setOpen(false)
        trigger.current?.focus()
      }
    }
    const desktop=window.matchMedia('(min-width: 761px)')
    const close=()=>setOpen(false)
    desktop.addEventListener('change',close)
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('focusin',dismiss)
    document.addEventListener('keydown',escape)
    window.addEventListener('hashchange',close)
    return ()=>{
      desktop.removeEventListener('change',close)
      document.removeEventListener('pointerdown',dismiss)
      document.removeEventListener('focusin',dismiss)
      document.removeEventListener('keydown',escape)
      window.removeEventListener('hashchange',close)
    }
  },[open])

  function navigate(){
    setOpen(false)
    window.scrollTo({top:0})
  }
  return <nav className="mobile-dock" ref={nav} aria-label="Main navigation">
    {index>=0&&<motion.div className="dock-rail" aria-hidden="true" initial={false}
      animate={{x:index*100+'%'}} transition={reduced?{duration:0}:{type:'spring',stiffness:355,damping:30,mass:.9}}>
      <span key={index}/>
    </motion.div>}
    {mobileTabs.map(({href,label,icon:Icon},i)=>{
      const content=<><Icon aria-hidden="true"/><span>{label}</span></>
      return i===1?<div key={href} className="dock-group">
        <button className="dock-tab" ref={trigger} data-raised={index===i} aria-expanded={open}
          aria-controls="plastic-menu" onClick={()=>setOpen(!open)}>{content}</button>
        <div className="dock-choices" id="plastic-menu" inert={!open} data-open={open}>
          {packagingLinks.map(link=><a key={link.href} href={link.href} onClick={navigate}
            aria-current={link.href===active?'page':undefined}><link.icon aria-hidden="true"/>{link.label}</a>)}
        </div>
      </div>:<a className="dock-tab" key={href} href={href} onClick={navigate}
        data-raised={index===i} aria-current={current===i?'page':undefined}>{content}</a>
    })}
  </nav>
}
