import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import { useInView, useReducedMotion } from 'motion/react'

export const IntroFinished = createContext(true)

export function KpiNumber({value,places,delay=0}:{value:number;places?:number;delay?:number}){
  const ref=useRef<HTMLSpanElement>(null)
  const previous=useRef(0)
  const ready=useContext(IntroFinished)
  const visible=useInView(ref,{once:true,amount:0.5})
  const reduced=useReducedMotion()
  const label=value.toLocaleString('en-US',{minimumFractionDigits:places??0,maximumFractionDigits:places??3})
  useLayoutEffect(()=>{
    const node=ref.current
    if(!node) return
    const from=previous.current
    if(reduced || from===value){
      node.textContent=label
      previous.current=value
      return
    }
    const formatter=new Intl.NumberFormat('en-US',{minimumFractionDigits:places??0,maximumFractionDigits:places??3})
    node.textContent=formatter.format(from)
    if(!ready||!visible) return
    const start=performance.now()+delay
    const duration=from===0?1150:650
    const reveal=node.animate([
      {filter:'blur(4px)',opacity:.28,transform:'translateY(4px)'},
      {filter:'blur(0)',opacity:1,transform:'translateY(0)'}
    ],{duration:480,delay,easing:'ease-out',fill:'backwards'})
    let frame=0
    function tick(now:number){
      const t=Math.min(1,Math.max(0,(now-start)/duration))
      previous.current=t===1?value:from+(value-from)*(1-(1-t)**4)
      if(node) node.textContent=formatter.format(previous.current)
      if(t<1) frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>{cancelAnimationFrame(frame);reveal.cancel()}
  },[ready,visible,reduced,value,delay,places,label])
  return <span className="kpi-count" role="img" aria-label={label} ref={ref}/>
}
