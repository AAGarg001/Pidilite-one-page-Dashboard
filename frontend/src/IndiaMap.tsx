import { KpiNumber } from './KpiNumber'
import { Box, MapPin, ChartColumnIncreasing, ChartPie, X } from 'lucide-react'
import { FootprintDonut } from './ConsumptionCharts'
import { useLayoutEffect, useRef, useState } from 'react'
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
const materialColors=['#07448e','#258add','#78b8fa']
const categoryColors=['#07448e','#0874d7','#55a9f2','#89a9ce']
const share=(value:number,total:number)=>total?100*value/total:0
const percent=(value:number)=>value.toFixed(1)+'%'

const bands=[10,5,2,1,0]
const bandColor=(band:number)=>'var(--map-level-'+(5-band)+')'
type MaterialFootprint = StateValue & {estimated:boolean}
type Breakdown = { materials: MaterialFootprint[]; categories: StateValue[]; components: MaterialFootprint[] }

function StateOutline({code,name}:{code:string;name:string}){
  const svg=useRef<SVGSVGElement>(null)
  const path=useRef<SVGPathElement>(null)
  const outline=regions.find(region=>region.code===code)?.d
  useLayoutEffect(()=>{
    if(!path.current||!svg.current) return
    const {x,y,width,height}=path.current.getBBox()
    if(width>0&&height>0){
      const padding=Math.max(width,height)*.08
      svg.current.setAttribute('viewBox',`${x-padding} ${y-padding} ${width+padding*2} ${height+padding*2}`)
    }
  },[outline])
  if(!outline) return null
  return <svg ref={svg} className="im-state-outline" role="img" aria-label={name+' map outline'}>
    <path ref={path} d={outline}/>
  </svg>
}

export function IndiaMap({states,material,breakdown}:{states:StateValue[];material:string;breakdown:(name:string)=>Breakdown}){
  const [hover,setHover]=useState('')
  const [pin,setPin]=useState('')
  const total=states.reduce((n,s)=>n+s.fp,0)
  const points=states.map(({name,fp},i)=>{
    const code=codes[name]
    const [x,y]=regions.find(r=>r.code===code)?.point??[0,0]
    return {band:bands.findIndex(min=>100*fp/total>=min),code,sourceName:name,name:labels[code]||name,fp,rank:i+1,share:(100*fp/total).toFixed(2)+'%',
      weight:Math.sqrt(Math.max(0,fp/states[0].fp)),x:(x-60)/8.8,y:(y-35)/9.65}
  })
  const active=points.find(p=>p.code&&p.code===(hover||pin))
  const leader=points.find(p=>p.code)??points[0]
  const selected=active??leader
  const detail=breakdown(selected.sourceName)
  const allMaterials=material==='All materials'
  const showPlasticCategories=allMaterials||material==='Plastic'
  const visibleMaterials=detail.materials
    .map((row,index)=>({...row,color:materialColors[index]}))
    .filter(row=>allMaterials||row.name===material)
  const materialTotal=visibleMaterials.reduce((sum,row)=>sum+row.fp,0)
  const plasticTotal=detail.materials[0].fp
  const standardCategories=['Cat I','Cat II','Cat III','PWM-NA']
  const categoryTotals=new Map(detail.categories.map(row=>[row.name,row.fp]))
  const categories=[...new Set([...standardCategories,...categoryTotals.keys()])]
  const plasticCategories=categories.map((name,index)=>({
    name,fp:categoryTotals.get(name)??0,estimated:false,color:categoryColors[index%categoryColors.length],
  }))
  const components=detail.components.map((row,index)=>({...row,color:materialColors[index]}))
  const chartRows=components.length?components:visibleMaterials
  const detailRows=showPlasticCategories?plasticCategories:components
  const popupRows=allMaterials?visibleMaterials:detailRows
  const breakdownTitle=showPlasticCategories?'Plastic by Category':material+' share'
  const breakdownTotal=showPlasticCategories?plasticTotal:materialTotal
  const clearSelection=()=>{setHover('');setPin('')}
  function events(code:string){
    return {
      onPointerEnter:(e:React.PointerEvent)=>{if(e.pointerType==='mouse')setHover(code)},
      onPointerLeave:()=>setHover(''),
      onFocus:(e:React.FocusEvent)=>{if(e.currentTarget.matches(':focus-visible'))setHover(code)},
      onBlur:()=>setHover(''),
      onClick:()=>{setHover('');setPin(code)},
      'aria-pressed':pin===code
    }
  }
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
  <div className="im-layout"  onKeyDown={e=>{if(e.key==='Escape')clearSelection()}}>
    <div className="im-map">
      <div className="fp-head">
        <div><h3>India | {material} footprint</h3>
        <small>{material==='Plastic'?'Sales Statewise':material==='All materials'?'Sales Statewise · Includes material estimates':'Estimated from plastic shares'}</small></div>
        <span className="im-badge"><MapPin/>{points.length} locations </span>
      </div>
      <div className="im-canvas">
        <div className="im-legend"><b>Share</b>
          {bands.map((min,i)=><span key={min}><i style={{background:bandColor(i)}}/>{i===0?'10%+':i===4?'Under 1%':min+' to <'+bands[i-1]+'%'}</span>)}
        </div>
      <div className="im-plot">
        <svg viewBox="60 35 880 965" aria-hidden="true" onClick={clearSelection}>
          {regions.map(({code,d})=>{
            const point=points.find(p=>p.code===code)
            const highlight=selected.code===code
            return d&&<path key={code} d={d} strokeWidth={highlight?4:2} strokeLinejoin="round"
              fill={point?bandColor(point.band):'var(--background)'}
              stroke={highlight?'var(--brand-yellow)':'white'}
              onPointerEnter={e=>{if(point&&e.pointerType==='mouse')setHover(code)}} onPointerLeave={()=>setHover('')}
              onClick={point?e=>{e.stopPropagation();setPin(code);setHover('')}:undefined}/>
          })}
        </svg>
        {points.filter(p=>p.code).map(p=><button key={p.code} type="button" className="im-dot"
          aria-label={p.name+', '+tonnes(p.fp)+', '+p.share} {...events(p.code)}
          data-active={selected.code===p.code}
          style={{left:p.x+'%',top:p.y+'%',width:3.25+p.weight+'%'}}>
          <span style={{width:55+45*p.weight+'%'}}/>
        </button>)}
        {active&&<svg className="im-link" key={'link-'+active.code}
          viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="im-link-side" pathLength="1"
            d={`M ${active.x} ${active.y} C ${active.x*.55} ${active.y}, 18 50, 0 50`}/>

        </svg>}
        {active&&<div className="im-pop" role="status" key={active.code}>
          <div>
            <small>#{active.rank} · {material}</small>
            <b>{active.name}</b>
            <strong>{tonnes(active.fp)}</strong>
            <small>{active.share} of filtered total</small>
            <dl className="im-pop-materials" aria-label="Material footprint">
              {popupRows.map(({ name, fp, estimated }) => <div key={name}>
                <dt>{name}{estimated && <small>Estimate</small>}</dt>
                <dd>{tonnes(fp)}</dd>
              </div>)}
            </dl>
          </div>
        </div>}
        {!active&&<div className="im-guide"><MapPin size={18}/>Select a state to see its breakdown</div>}
      </div>
      <a href="https://simplemaps.com/svg/country/in" target="_blank" rel="noreferrer">Map · Simplemaps</a>
    </div>
    </div>
    <aside className="im-side im-detail" aria-label="State footprint details">
      <div className="im-state-content" key={selected.sourceName}>
        <div className="im-state-heading">
          <div><small>State footprint</small><h3>{selected.name}</h3></div>
          <div className="im-state-total"><small>Total footprint</small><strong>{tonnes(materialTotal)}</strong></div>
          <StateOutline code={selected.code} name={selected.name}/>
          {pin&&<button type="button" aria-label="Reset to highest-footprint state" onClick={clearSelection}><X size={17}/></button>}
        </div>
        <section className="im-detail-card" aria-label="Material footprint by category">
          <h4>{components.length?material+' breakdown':'Material Footprint by Category'}</h4>
          <div className="im-material-layout">
            <div className="fp-donut im-material-donut">
              <FootprintDonut rows={chartRows} title={selected.name+' material footprint donut'} colors={chartRows.map(row=>row.color)}
                height={142} animation={false} />
              <div><strong>{materialTotal.toLocaleString('en-US',{maximumFractionDigits:1})}</strong><small>Total (t)</small></div>
            </div>
            <dl className="im-materials">
              {chartRows.map(({name,fp,estimated,color})=><div key={name}>
                <i aria-hidden="true" style={{background:color}}/>
                <dt>{name}{estimated&&<small>Estimate</small>}</dt><dd>{tonnes(fp)}</dd>
                <dd className="im-material-share">{percent(share(fp,materialTotal))}</dd>
              </div>)}
            </dl>
          </div>
        </section>
        <section className="im-detail-card" aria-label={breakdownTitle}>
          <h4>{breakdownTitle}</h4>
          <ul className="im-categories">
            {detailRows.map(({name,fp,color})=>{
              const portion=share(fp,breakdownTotal)
              return <li key={name}>
                <span>{name}</span>
                <i aria-hidden="true"><span style={{width:Math.min(100,Math.max(0,portion))+'%',background:color}}/></i>
                <strong>{tonnes(fp)}</strong><small>{percent(portion)}</small>
              </li>
            })}
          </ul>
        </section>
      </div>
    </aside>
  </div>
  </>
}
