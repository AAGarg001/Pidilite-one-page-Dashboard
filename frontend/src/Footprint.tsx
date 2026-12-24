import { FootprintSkeleton } from './FootprintSkeleton'
import { KpiNumber } from './KpiNumber'
import { EprSummary, useEprFees, type CalculationFees } from './EprFees'

import './footprint-theme.css'
import { Dropdown } from './components/ui/dropdown'
import { Map as MapIcon, Recycle, Boxes, Box, Layers, Hexagon } from 'lucide-react'

import { IndiaMap } from './IndiaMap'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Waypoints, MapPin, Funnel, Search, RefreshCw, List } from 'lucide-react'
import { Chart } from './Chart'
import { FootprintBars, FootprintDonut, tooltipCard } from './ConsumptionCharts'
import './dashboard-layout.css'
import { api } from './model'
import './footprint.css'
import './footprint-header.css'

type Dimension = 'category' | 'format' | 'moc'
type Row = Record<Dimension | 'division' | 'state' | 'fy', string> & { fp:number; sales:number }
type Point = { name:string; fp:number; sales:number }
const kpis = [
  {label:'Total Packaging Footprint', icon:Box, theme:'total'},
  {label:'Plastic Packaging Footprint', icon:Recycle, theme:'plastic'},
  {label:'Paper Metal Glass Footprint', icon:Layers, theme:'paper'},
  {label:'Non-Ferrous Footprint', icon:Boxes, theme:'metal'},
  {label:'Other', icon:Box, theme:'other'}
]
const materials = ['Plastic','Paper Metal Glass','Non-Ferrous']
const splits = [[], [['Paper',9600],['Metal',4000],['Glass',2400]], [['Copper',2200],['Zinc',1100],['Aluminum',2200]]] as [string,number][][]
const number = (v:number) => v.toLocaleString('en-US',{maximumFractionDigits:3})
const sum = (rows:{fp:number}[]) => rows.reduce((n,r)=>n+r.fp,0)
const totals = splits.map(list=>list.reduce((n,item)=>n+item[1],0))

function group(rows:Row[], key:Dimension|'division'|'state'){
  const map = new Map<string,Point>()
  for(const row of rows){
    const name = row[key] || 'Unspecified'
    const item = map.get(name) || {name,fp:0,sales:0}
    item.fp += (row.fp || 0)
    item.sales += row.sales || 0
    map.set(name,item)
  }
  return [...map.values()].sort((a,b)=>b.fp-a.fp)
}

function Panel({title,children,material,heading,composition=false,regional=false}:{composition?:boolean;heading?:ReactNode;regional?:boolean;material:number;title:string;children:(m:number)=>ReactNode}){
  const [m,set] = useState(composition ? Math.max(0, material) : material)
  const icons=[Boxes,composition?Recycle:Box,Layers,Hexagon]
  return <section data-material={m} className={regional?'fp-card im-section':composition?'fp-card pc':'fp-card'}>
    <div className="fp-head"><h2>{heading}{regional&&<MapIcon/>}{title}</h2><div className="fp-switch" role="group" aria-label={`${title} material`}>
      {['All',...materials].map((label,i)=>{if(composition && i===0) return null; const Icon=icons[i];return <button key={label} type="button" aria-pressed={m===i-1} onClick={()=>set(i-1)}>{(regional||composition)&&<Icon/>}{label}</button>})}
    </div></div>
    {children(m)}
  </section>
}

const palette = ['#02438f','#3d99cb','#d9a100','#7868b3','#32937f','#c26d49']
const businessBreakdownPalettes = [
  ['#881337', '#A78BFA', '#FDBA74'],
  ['#BE185D', '#2AB7CA', '#FFBF69'],
  ['#b65d35', '#687a9e', '#9d79bf'],
]
const categoryTitle = (name:string) => /^[IV]+$/.test(name) ? 'Cat '+name : name
const pct = (value:number, total:number) => total ? (value/total*100).toFixed(1)+'%' : '0.0%'

const misHeaders = ['UReP Target (%)','Achieved (%)','Gap (%)']
const zeroMisRows = ['Category I','Category II','Category III'].map(name=>({name,values:[0,0,0]}))
const misPercent = new Intl.NumberFormat('en-IN',{style:'percent',maximumFractionDigits:2})
const compact = new Intl.NumberFormat('en',{notation:'compact'})

function Composition({rows,m,calculation,year}:{rows:Row[];m:number;calculation?:CalculationFees;year?:string}){
  const total=sum(rows)
  const labels=m?splits[m].map(([name,fp])=>({name,fp:fp/totals[m]*total}))
    :group(rows,'category').filter(item=>item.fp>0).map(item=>({...item,name:categoryTitle(item.name)}))
  const colors=labels.map((_,index)=>palette[index%palette.length])
  const mis=calculation?.year?.match(/\d{4}/)?.[0]===year?.match(/\d{4}/)?.[0]?calculation?.mis:null
  const headers=mis?.headers??misHeaders
  const misRows=m?zeroMisRows:mis?.rows
  return <div className="fp-composition-layout">
    <div className="fp-composition-chart">
      <h3>Footprint share by {m?'material':'category'}</h3>
      {!!m&&<small>Illustrative material split</small>}
      <div className="fp-composition-content">
        <div className="fp-donut">
          <FootprintDonut rows={labels} title="Packaging footprint donut chart" colors={colors} height={174} animation={false} />
          <div><strong>{total.toLocaleString('en-US',{maximumFractionDigits:1})}</strong><small>Total footprint (t)</small></div>
        </div>
        <ul className="fp-composition-legend" aria-label="Footprint breakdown">
          {labels.map((item,index)=><li className="fp-composition-entry" key={item.name}>
            <i style={{background:colors[index]}}/><span>{item.name}</span><strong>{number(item.fp)} t</strong><small>{pct(item.fp,total)}</small>
          </li>)}
        </ul>
      </div>
    </div>
    <div className="fp-mis">
      <h3>Target vs Achieved</h3>
      {misRows?<>{m>0&&<small>{materials[m]} · Placeholder values</small>}
        <div className="fp-mis-scroll" tabIndex={0} role="region" aria-label="UReP MIS columns">
          <table><thead><tr><th scope="col">Category</th>{headers.map(header=><th scope="col" key={header}>{header}</th>)}</tr></thead>
            <tbody>{misRows.map(row=><tr key={row.name}><th scope="row">{row.name}</th>{row.values.map((value,i)=>
              <td key={headers[i]} className={headers[i]==='Gap (%)' && value!=null && value>0?'fp-positive-gap':undefined}>
                {value==null?'?':misPercent.format(value)}
              </td>)}</tr>)}</tbody>
          </table>
        </div></>:<p role="status">No Calculation MIS for this financial year.</p>}
    </div>
  </div>
}

function BusinessComparison({rows,weights}:{rows:Row[];weights:number[]}){
  const [layout,setLayout]=useState<'stacked'|'grouped'>('stacked')
  const stacked=layout==='stacked'
  const totalWeight=weights.reduce((total,weight)=>total+weight,0)
  const divisions=group(rows,'division')
  const total=sum(divisions)
  const axisWeight=stacked?totalWeight:Math.max(...weights)
  const max=Math.max(...divisions.map(row=>row.fp))*axisWeight
  return <>
    <div className="fp-business-view">
      <p>{rows[0].fy} · Combined footprint (includes estimates) by division</p>
      <div className="fp-switch" role="group" aria-label="Business category chart layout">
        <button type="button" aria-pressed={layout==='stacked'} onClick={()=>setLayout('stacked')}>Stacked</button>
        <button type="button" aria-pressed={layout==='grouped'} onClick={()=>setLayout('grouped')}>Grouped</button>
      </div>
    </div>
    <ul className="fp-business-legend" aria-label="Business footprint materials">
      {materials.map((name,index)=><li key={name}><i style={{background:palette[index]}}/>{name}</li>)}
    </ul>
    <Chart name="Business category horizontal footprint bars" height={Math.max(175,divisions.length*(stacked?33:53)+36)} option={{
      animation:false,
      grid:{top:8,bottom:26,left:88,right:76},
      xAxis:{type:'value',max:max*1.04,splitLine:{lineStyle:{color:'#dce6f0',type:'dashed'}},
        axisLabel:{formatter:(value:number)=>compact.format(value)}},
      yAxis:{type:'category',inverse:true,data:divisions.map(row=>row.name),
        axisTick:{show:false},axisLabel:{interval:0,width:74,overflow:'truncate'}},
      tooltip:{trigger:'axis',confine:true,padding:0,borderWidth:0,formatter:(items:{dataIndex:number}[])=>{
        const row=divisions[items[0]?.dataIndex]
        return row?tooltipCard(row.name,materials.map((name,index)=>({
          label:name+(index?' (estimate)':''),
          value:number(row.fp*weights[index])+' t',color:palette[index],
        })),number(row.fp*totalWeight)+' t',pct(row.fp,total)+' of selected footprint'):''
      }},
      series:materials.map((name,index)=>({type:'bar',name,stack:stacked?'footprint':'',
        data:divisions.map(row=>row.fp*weights[index]),barMaxWidth:stacked?19:12,
        itemStyle:{color:palette[index],borderRadius:stacked&&index!==2?0:[0,3,3,0]},
        label:{show:!stacked||index===2,distance:8,position:'right',color:'#213b60',fontSize:11,
          formatter:({value,dataIndex}:{value:number;dataIndex:number})=>number(stacked?divisions[dataIndex].fp*totalWeight:value)},
      })),
    }}/>
  </>
}

function BusinessBreakdown({rows,m,weight}:{rows:Row[];m:number;weight:number}){
  const colors=businessBreakdownPalettes[m]
  const divisions=group(rows,'division').map(row=>({...row,fp:row.fp*weight}))
  const divisionTotals=new Map(divisions.map(({name,fp})=>[name,fp]))
  const categoryTotals=new Map<string,Map<string,number>>()
  for(const {division,category,fp} of rows){
    const name=division||'Unspecified'
    const values=categoryTotals.get(name)??new Map<string,number>()
    const key=category||'Unspecified'
    values.set(key,(values.get(key)??0)+fp)
    categoryTotals.set(name,values)
  }
  const parts=(m?splits[m].map(([name])=>name):group(rows,'category').map(row=>row.name)).map((name,index)=>({
    label:m?name+' (estimate)':categoryTitle(name),
    color:colors[index%colors.length],
    values:divisions.map(({name:division,fp})=>m
      ?fp*splits[m][index][1]/totals[m]
      :categoryTotals.get(division)?.get(name)??0),
  }))
  return <>
    <div className="fp-business-view"><p>{rows[0].fy} · {m?materials[m]+' estimates':'Plastic footprint by category'}</p></div>
    <ul className="fp-business-legend" aria-label="Business footprint breakdown">
      {parts.map(({label,color})=><li key={label}><i style={{background:color}}/>{label}</li>)}
    </ul>
    <FootprintBars rows={divisions} parts={parts} materialMode="stacked"
      title="Business category horizontal footprint bars" totalFor={name=>divisionTotals.get(name)??0}/>
  </>
}

function States({rows,plasticRows,m,base}:{rows:Row[];plasticRows:Row[];m:number;base:number}){
  const breakdown=(name:string)=>{
    const source=plasticRows.filter(row=>(row.state||'Unspecified')===name)
    const plastic=sum(source)
    const stateMaterials=materials.map((name,index)=>({name,fp:index?totals[index]*plastic/base:plastic,estimated:index>0}))
    return {
      materials:stateMaterials,
      components:m>0?splits[m].map(([name,weight])=>({
        name,fp:stateMaterials[m].fp*weight/totals[m],estimated:true,
      })):[],
    }
  }
  return <IndiaMap states={group(rows,'state')} material={m<0?'All materials':materials[m]} breakdown={breakdown} />
}

const options=(list:string[])=>list.map(value=>({value,label:value}))

export function useFootprint(enabled: boolean){
  return useQuery({queryKey:['footprint'],queryFn:({signal})=>api<Row[]>('footprint',signal),enabled})
}

export function Footprint({query}:{query:ReturnType<typeof useFootprint>}){
  if(query.isPending) return <FootprintSkeleton />
  if(!query.data?.length) return <main role="status">Packaging data unavailable. Check the API and database import.</main>
  return <Report data={query.data}/>
}

const months=['April','May','June','July','August','September','October','November','December','January','February','March']
const quarters=['Q1 · Apr–Jun','Q2 · Jul–Sep','Q3 · Oct–Dec','Q4 · Jan–Mar']
const defaults={search:'',fy:'',period:'Full year',part:0,division:'',state:'',material:-1}

function Report({data}:{data:Row[]}){
  const calculation=useEprFees()
  const [filters,setFilters]=useState(defaults)
  const {search,fy,period,part,division,state,material}=filters
  const [draft,setDraft]=useState(defaults)
  const update=(patch:Partial<typeof defaults>)=>setDraft(old=>({...old,...patch}))
  const reset=()=>{setFilters(defaults);setDraft(defaults)}
  const input=useRef<HTMLInputElement>(null)
  useEffect(()=>{
    function shortcut(event:KeyboardEvent){
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    window.addEventListener('keydown',shortcut)
    return ()=>window.removeEventListener('keydown',shortcut)
  },[])
  const count=[search.trim(),division,state,period!=='Full year',material>=0,fy].filter(Boolean).length
  const choices=(key:'fy'|'division'|'state')=>Array.from(new Set(data.map(r=>r[key]||'Unspecified'))).sort()
  const year=fy||choices('fy').at(-1)
  const annual=data.filter(r=>r.fy===year)
  const terms=search.toLowerCase().trim().split(/\s+/)
  const factor=period==='Full year'?1:period==='Quarterly'?0.25:period==='Month'?1/12:(part+1)/12
  const filterPeriod=(source:Row[])=>source.filter(r=>(!division||division===(r.division||'Unspecified'))&&(!state||state===r.state)&&
    (!search||terms.every(t=>[r.state,r.division,r.category,r.format,r.moc].some(v=>v?.toLowerCase().includes(t)))))
    .map(r=>({...r,fp:r.fp*factor,sales:r.sales*factor}))
  const rows=filterPeriod(annual)
  const base=sum(annual)
  const plastic=sum(rows)
  const weights=[1,totals[1]/base,totals[2]/base]
  const values=[0,plastic,totals[1]*plastic/base,totals[2]*plastic/base,0]
  values[0]=material<0?plastic+values[2]+values[3]:values[material+1]
  const scoped=(m:number)=>m?rows.map(r=>({...r,fp:r.fp*(m<0?1+(totals[1]+totals[2])/base:totals[m]/base)})):rows
  return <main className="fp fp-dashboard">
    <div className="fp-banner">
      <h1>Packaging Footprint Dashboard</h1>
      <form className="fp-card fp-controls" aria-label="Dashboard filters" onSubmit={e=>{e.preventDefault();setFilters(draft)}}>
        <div className="fp-toolbar">
          <div className="fp-intro"><span><Funnel/></span><h2>Filters</h2></div>
          <label className="fp-search"><Search/><input ref={input} type="search" aria-label="Search dashboard" placeholder="Search state, code, format or MOC" value={draft.search} onChange={e=>update({search:e.target.value})}/><kbd>Ctrl + K</kbd></label>
          <button className="fp-apply" type="submit"><Funnel/> Apply Filters</button>
          <button type="button" onClick={reset}><RefreshCw/> Reset</button>
        </div>
        <div className="fp-fields">
          <label><span><CalendarDays/>Financial Year</span>
            <Dropdown limitVisible label="Financial Year" value={draft.fy||choices('fy').at(-1)||''}
              options={options(choices('fy'))} onChange={fy=>update({fy})}/>
          </label>
          <label><span><CalendarDays/>Period</span>
            <Dropdown limitVisible label="Period" value={draft.period} onChange={period=>update({period,part:0})}
              options={['Full year','Month','Quarterly','YTD'].map(value=>({value,label:value==='Full year'?value:value+' · estimate'}))}/>
          </label>
          {draft.period!=='Full year'&&<label>
            <span><CalendarDays/>{draft.period==='YTD'?'Year to date through':draft.period==='Month'?'Month':'Quarter'}</span>
            <Dropdown limitVisible label={draft.period==='Quarterly'?'Quarter':'Month'} value={String(draft.part)}
              options={(draft.period==='Quarterly'?quarters:months).map((label,i)=>({label,value:String(i)}))}
              onChange={value=>update({part:Number(value)})}/>
          </label>}
          {(['division','state'] as const).map(k=><label key={k}>
            <span>{k==='division'?<Waypoints/>:<MapPin/>}{k==='division'?'Business code':'State'}</span>
            <Dropdown limitVisible label={k==='division'?'Business code':'State'} value={draft[k]}
              options={[{value:'',label:k==='division'?'All codes':'All states'},...options(choices(k))]}
              onChange={value=>update({[k]:value})}/>
          </label>)}
        </div>
      <div className="fp-material"><b><List size={16}/> Packaging</b><div className="fp-switch">
        {['All Packaging',...materials].map((v,i)=><button type="button" key={v} aria-pressed={material===i-1} onClick={()=>{update({material:i-1});setFilters(old=>({...old,material:i-1}))}}>{v}</button>)}
      </div><output aria-live="polite">{count} Filter{count===1?'':'s'} Applied</output></div>
      {period!=='Full year'&&<p role="status">Estimated period · No monthly records. Annual figures are spread evenly over April–March ({number(factor*100)}%).</p>}
      </form>
    </div>
    <EprSummary query={calculation} year={year}/>
    {plastic<=0?<section className="fp-card" role="status">No footprint matches these filters. <button onClick={reset}>Clear filters</button></section>:<>
    <div className="fp-kpis" data-single={material>=0}>
      {kpis.map(({label,icon:Icon,theme},i)=>
      material>=0 && i!==material+1 ? null : <div key={theme} className={'fp-metric '+theme}>
        <b><Icon aria-hidden="true"/>{label}</b>
        <strong><KpiNumber value={values[i]}/> <span className="fp-unit">t</span></strong>
        <small>{material>=0?(100*plastic/base).toFixed(2)+"% of annual footprint":i?(100*values[i]/values[0]).toFixed(2)+'% of total':'All materials'}</small>
      </div>)}</div>
    <Panel key={material} composition heading={<Layers/>} material={material} title="Packaging Composition">{m=>
      <Composition key={m} m={m} rows={scoped(m)} calculation={calculation.data} year={year}/>}</Panel>
    <Panel heading={<Layers/>} material={material} key={'business-'+material} title="Business Category Comparison">{m=>
      m<0?<BusinessComparison rows={rows} weights={weights}/>:<BusinessBreakdown rows={rows} m={m} weight={weights[m]}/>}</Panel>
    <Panel key={`states-${material}`} regional material={material} title="Statewise Analysis">{m=>
      <States key={m} rows={scoped(m)} plasticRows={rows} m={m} base={base}/>}</Panel>
    </>}
  </main>
}
