import { KpiNumber } from './KpiNumber'
import { Box, MapPin, ChartColumnIncreasing, ChartPie, ArrowRight, Star } from 'lucide-react'
import { useState } from 'react'
import regions from './assets/india.json'
import './india-map.css'

// Simplemaps admin1 geometry and label anchors, adapted to workbook reporting units.
// https://simplemaps.com/svg/country/in
const codes:Record<string,string>={
  'Andaman and Nico.In.':'AN','Andra Pradesh':'AP','Arunachal Pradesh':'AR',
  Assam:'AS',Bihar:'BR',Chandigarh:'CH',Chhaattisgarh:'CT','Dadra und Nagar Hav.':'DH',
  'Daman und Diu':'DD',Delhi:'DL',Goa:'GA',Gujarat:'GJ',Haryana:'HR','Himachal Pradesh':'HP',
  'Jammu und Kashmir':'JK',Jharkhand:'JH',Karnataka:'KA',Kerala:'KL',Ladakh:'LA',
  'Madhya Pradesh':'MP',Maharashtra:'MH',Manipur:'MN',Megalaya:'ML',Mizoram:'MZ',
  Nagaland:'NL',Orissa:'OR',Pondicherry:'PY',Punjab:'PB',Rajasthan:'RJ',Sikkim:'SK',
  'Tamil Nadu':'TN',Telangana:'TG',Tripura:'TR','Uttar Pradesh':'UP',Uttaranchal:'UT','West Bengal':'WB'
}
const labels:Record<string,string>={
  AN:'Andaman & Nicobar Islands',AP:'Andhra Pradesh',CT:'Chhattisgarh',DH:'Dadra & Nagar Haveli',
  DD:'Daman & Diu',JK:'Jammu & Kashmir',ML:'Meghalaya',OR:'Odisha',PY:'Puducherry',UT:'Uttarakhand'
}
const tonnes=(v:number)=>v.toLocaleString('en-US',{maximumFractionDigits:3})+' t'
type StateValue={name:string;fp:number}

const bands=[10,5,2,1,0]
const bandColor=(band:number)=>'var(--map-level-'+(5-band)+')'
export function IndiaMap({states,material}:{states:StateValue[];material:string}){
  const [all,setAll]=useState(false)
  const [hover,setHover]=useState('')
  const [pin,setPin]=useState('')
  const total=states.reduce((n,s)=>n+s.fp,0)
  const points=states.map(({name,fp},i)=>{
    const code=codes[name]
    const [x,y]=regions.find(r=>r.code===code)?.point??[0,0]
    return {band:bands.findIndex(min=>100*fp/total>=min),code,name:labels[code]||name,fp,rank:i+1,share:(100*fp/total).toFixed(2)+'%',
      weight:Math.sqrt(Math.max(0,fp/states[0].fp)),x:(x-60)/8.8,y:(y-35)/9.65}
  })
  const active=points.find(p=>p.code===(hover||pin))
  function events(code:string){
    return {
      onPointerEnter:(e:React.PointerEvent)=>{if(e.pointerType==='mouse')setHover(code)},
      onPointerLeave:()=>setHover(''),
      onFocus:(e:React.FocusEvent)=>{if(e.currentTarget.matches(':focus-visible'))setHover(code)},
      onBlur:()=>setHover(''),
      onClick:()=>{setHover('');setPin(pin===code?'':code)},
      'aria-pressed':pin===code
    }
  }
  const leader=points[0]
  const metrics=[
    {icon:Box,label:'Total footprint',value:<><KpiNumber value={total}/> t</>},
    {icon:MapPin,label:'States & UTs covered',value:<KpiNumber value={points.length} places={0}/>},
    {icon:ChartColumnIncreasing,label:'Top state',value:leader.name},
    {icon:ChartPie,label:'Top state share',value:<><KpiNumber value={leader.fp/total*100} places={2}/>%</>}
  ]
  return <>
  <div className="im-metrics">{metrics.map(({icon:Icon,label,value})=>
    <div key={label}><Icon/><div><small>{label}</small><strong>{value}</strong></div></div>)}
  </div>
  <div className="im-layout"  onKeyDown={e=>{if(e.key==='Escape'){setHover('');setPin('')}}}>
    <div className="im-map">
      <div className="fp-head">
        <div><h3>India | {material} footprint</h3>
        <small>{material==='Plastic'?'Sales Statewise':'Estimated from plastic shares'}</small></div>
        <span className="im-badge"><MapPin/>{points.length} locations <Star/> Top {Math.min(10,points.length)}</span>
      </div>
      <div className="im-canvas">
        <div className="im-legend"><b>Share</b>
          {bands.map((min,i)=><span key={min}><i style={{background:bandColor(i)}}/>{i===0?'10%+':i===4?'Under 1%':min+' to <'+bands[i-1]+'%'}</span>)}
        </div>
      <div className="im-plot">
        <svg viewBox="60 35 880 965" aria-hidden="true" onClick={()=>setPin('')}>
          {regions.map(({code,d})=>{
            const point=points.find(p=>p.code===code)
            const highlight=active?.code===code
            return d&&<path key={code} d={d} strokeWidth={highlight?4:2} strokeLinejoin="round"
              fill={point?bandColor(point.band):'var(--background)'}
              stroke={highlight?'var(--brand-yellow)':'white'}
              onPointerEnter={()=>point&&setHover(code)} onPointerLeave={()=>setHover('')}
              onClick={point?e=>{e.stopPropagation();setPin(pin===code?'':code);setHover('')}:undefined}/>
          })}
        </svg>
        {points.filter(p=>p.code).map(p=><button key={p.code} type="button" className="im-dot"
          aria-label={p.name+', '+tonnes(p.fp)+', '+p.share} {...events(p.code)}
          data-active={active?.code===p.code}
          style={{left:p.x+'%',top:p.y+'%',width:3.25+p.weight+'%'}}>
          <span style={{width:55+45*p.weight+'%'}}/>
        </button>)}
        {active&&<svg className="im-link" key={'link-'+active.code}
          viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="im-link-side" pathLength="1"
            d={`M ${active.x} ${active.y} C ${active.x*.55} ${active.y}, 18 50, 0 50`}/>
          <path className="im-link-bottom" pathLength="1"
            d={`M ${active.x} ${active.y} C ${active.x} ${(active.y+100)/2}, 50 86, 50 100`}/>
        </svg>}
        {active&&<div className="im-pop" role="status" key={active.code}>
          <div><small>#{active.rank} · {material}</small><b>{active.name}</b>
          <strong>{tonnes(active.fp)}</strong><small>{active.share} of filtered total</small></div>
        </div>}
        {!active&&<div className="im-guide"><MapPin size={18}/>Hover or tap a dot for state details</div>}
      </div>
      <a href="https://simplemaps.com/svg/country/in" target="_blank" rel="noreferrer">Map · Simplemaps</a>
    </div>
    </div>
    <div className="im-side">
      <div className="fp-head"><h3>{all?'All locations':'Top '+Math.min(10,points.length)} | {material}</h3>
        {points.length>10&&<button onClick={()=>setAll(!all)}>{all?'Top 10':'View all '+points.length+' states'} <ArrowRight size={14}/></button>}
      </div>
      <div className="im-table">
        <div className="im-cols"><span>#</span><span>State</span><span>Footprint (t)</span><span>Share</span></div>
        <div className="im-list" key={String(all)}>{points.slice(0,all?points.length:10).map(p=>
          <button key={p.name} {...events(p.code)} data-active={active?.code===p.code}>
            <small>{p.rank}</small><b>{p.name}</b>
            <strong>{p.fp.toLocaleString('en-US',{maximumFractionDigits:3})}</strong>
            <span>{p.share}</span><i><span style={{width:p.fp/leader.fp*100+'%'}}/></i>
          </button>)}</div>
      </div>
    </div>
  </div>
  </>
}
