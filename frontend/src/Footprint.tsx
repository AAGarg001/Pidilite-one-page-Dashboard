import { FootprintSkeleton } from './FootprintSkeleton'
import { KpiNumber } from './KpiNumber'
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText, ListFilter, LoaderCircle, X } from 'lucide-react'
import { exportMaterials } from './materialExport'

import './footprint-theme.css'
import { Dropdown } from './components/ui/dropdown'
import { ChartColumnIncreasing, Map as MapIcon, Recycle, Boxes, Box, Layers, Hexagon } from 'lucide-react'

import { IndiaMap } from './IndiaMap'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Waypoints, MapPin, Funnel, Search, RefreshCw, List } from 'lucide-react'
import { Chart } from './Chart'
import { api } from './model'
import './footprint.css'
import './footprint-header.css'
import './composition-details.css'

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
const dimensions = {category:'Category',format:'Packaging formats',moc:'MOC'}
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
  const [local,set] = useState(0)
  const m=material<0?local:material
  const icons=[composition?Recycle:Box,Layers,Hexagon]
  return <section data-material={m} className={regional?'fp-card im-section':composition?'fp-card pc':'fp-card'}>
    <div className="fp-head"><h2>{heading}{regional&&<MapIcon/>}{title}</h2>{material>=0?<b className="fp-selected">{materials[m]}</b>:<div className="fp-switch">
      {materials.map((label,i)=>{const Icon=icons[i];return <button key={label} aria-pressed={m===i} onClick={()=>set(i)}>{(regional||composition)&&<Icon/>}{label}</button>})}
    </div>}</div>
    {children(m)}
  </section>
}

function Parcels({count}:{count:number}){
  const boxes=count===3?[[1,30],[42,30],[21,1]]:count===2?[[21,40],[21,1]]:[[21,34]]
  return <svg className="pc-art" viewBox="0 0 84 84" aria-hidden="true">
    {boxes.map(([x,y])=><g key={x+'-'+y} transform={'translate('+x+' '+y+')'}>
      <path fill="currentColor" opacity=".45" d="M0 10 21 0 42 10 21 20Z"/>
      <path fill="currentColor" opacity=".32" d="M0 10 21 20V44L0 34Z"/>
      <path fill="currentColor" opacity=".65" d="M42 10 21 20V44L42 34Z"/>
      <path fill="currentColor" d="M8 14 29 4 34 6 13 16V24L8 22Z"/>
      <path fill="white" opacity=".65" d="M7 7 12 4 34 14 29 17Z"/>
    </g>)}
  </svg>
}

function Composition({rows,m}:{rows:Row[];m:number}){
  const [dim,setDim]=useState<Dimension>('category')
  const [selected,select]=useState('')
  const [browse,setBrowse]=useState(false)
  const [page,setPage]=useState(0)
  const total=sum(rows)
  const items=m?splits[m].map(([name,fp])=>({name,fp:fp/totals[m]*total})).sort((a,b)=>b.fp-a.fp)
    :group(rows,dim).filter(item=>item.fp!==0)
  const first=Math.min(page,Math.floor((items.length-1)/3))*3
  const leader=items[0]
  const category=!m&&dim==='category'
  const details=selected?rows.filter(r=>(r[dim]||'Unspecified')===selected).sort((a,b)=>b.fp-a.fp):[]
  return <>
    <div className="fp-head">
      {m?<p>Illustrative material split &middot; {number(total)} t</p>:
        <div className="fp-switch">
          {(Object.keys(dimensions) as Dimension[]).map(k=><button key={k} aria-pressed={k===dim}
            onClick={()=>{setDim(k);setPage(0)}}>{k==='format'?<Layers/>:<Box/>}{dimensions[k]}</button>)}
        </div>}
      {items.length>3&&<div className="pc-nav">
        <button aria-label="Previous items" disabled={!first} onClick={()=>setPage(first/3-1)}>&larr;</button>
        {first+1}&ndash;{Math.min(first+3,items.length)} of {items.length}
        <button aria-label="Next items" disabled={first+3>=items.length} onClick={()=>setPage(first/3+1)}>&rarr;</button>
        <button className="pc-view-all" aria-haspopup="dialog" onClick={()=>setBrowse(true)}>
          <ListFilter/> View all {items.length}
        </button>
      </div>}
    </div>
    <div className="pc-grid">
      <div className="pc-leader">
        <span><Layers/>Largest share &middot; {m?'Material':dimensions[dim]}</span>
        <strong><KpiNumber value={leader.fp/total*100} places={1}/>%</strong>
        <b>{leader.name} &middot; {number(leader.fp)} t</b>
        <div className="pc-strip">{items.slice(0,3).map((item,i)=><i key={item.name} style={{flex:item.fp,opacity:i?0.48:1}}/>)}
          {items.length>3&&<i style={{flex:sum(items.slice(3)),opacity:.25}}/>}</div>
      </div>
      <div className="pc-items" key={dim+first}>
        {items.slice(first,first+3).map((item,i)=><button className="pc-item" key={item.name}
          disabled={!!m} aria-haspopup={m?undefined:'dialog'} onClick={()=>select(item.name)}>
          <span><em>{category?item.name:first+i+1}</em>{category?'Category':item.name}<Box/></span>
          <strong><KpiNumber value={item.fp}/> t</strong>
          <span>Share <b>{(item.fp/total*100).toFixed(2)}%</b></span>
          <Parcels count={3-i}/>
        </button>)}
      </div>
    </div>
    {browse && <CompositionList items={items} total={total} dimension={dim} onSelect={select} onClose={()=>setBrowse(false)}/>}
    {selected && <CompositionDetails title={category?'CAT-'+selected:selected} records={details} onClose={()=>select('')}/>}
  </>
}

function CompositionList({items,total,dimension,onSelect,onClose}:{
  items:{name:string;fp:number}[]
  total:number
  dimension:Dimension
  onSelect:(name:string)=>void
  onClose:()=>void
}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [query,setQuery]=useState('')
  const [order,setOrder]=useState('high')
  const title=dimensions[dimension]
  const matches=items.map((item,i)=>({...item,rank:i+1}))
    .filter(item=>item.name.toLowerCase().includes(query.trim().toLowerCase()))
  if(order==='low') matches.reverse()
  if(order==='name') matches.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
  const subtotal=sum(matches)
  useEffect(()=>{dialog.current?.showModal()},[])
  return <dialog ref={dialog} className="pc-details pc-browser" aria-labelledby="pc-browser-title"
    onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close()}}>
    <div className="pc-sheet">
      <header>
        <h2 id="pc-browser-title">{title} <small>{items.length}</small></h2>
        <div className="pc-actions"><button className="pc-close" aria-label="Close list" onClick={()=>dialog.current?.close()}><X/></button></div>
      </header>
      <div className="pc-tools">
        <label><Search/><input type="search" aria-label={'Search '+title} placeholder={'Search '+title}
          value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <select aria-label="Sort entries" value={order} onChange={event=>setOrder(event.target.value)}>
          <option value="high">Highest footprint</option>
          <option value="low">Lowest footprint</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>
      <div className="pc-results" key={query+':'+order}>
        <div className="pc-columns"><span>Rank</span><span>{dimension==='format'?'Packaging format':title}</span><span>Footprint (t)</span><span>Share</span></div>
        {matches.map(item=><button key={item.name} className="pc-result" aria-haspopup="dialog" onClick={()=>onSelect(item.name)}>
          <span>{item.rank}</span><b>{item.name}</b><strong>{number(item.fp)}</strong>
          <span>{(item.fp/total*100).toFixed(2)}%</span>
          <i aria-hidden="true"><span style={{width:item.fp/items[0].fp*100+'%'}}/></i><ChevronRight/>
        </button>)}
        {!matches.length&&<div className="pc-empty">No matches <button onClick={()=>setQuery('')}>Clear search</button></div>}
      </div>
      <footer>
        <output aria-live="polite">{matches.length} of {items.length} entries</output>
        <b>{number(subtotal)} t · {(subtotal/total*100).toFixed(2)}% of total</b>
      </footer>
    </div>
  </dialog>
}

function Business({rows,prior,m,yoy}:{rows:Row[];prior:Row[];m:number;yoy:boolean}){
  const current=group(rows,'division')
  const previous=group(prior,'division')
  const sales=!yoy && m===0
  const compare=yoy && previous.length>0
  const share=!sales && !compare
  const total=sum(current)
  // Canvas colours must be resolved before ECharts receives the series.
  const [theme]=useState(()=>{
    const css=getComputedStyle(document.documentElement)
    const token=(name:string)=>css.getPropertyValue('--'+name).trim()
    return {ink:token('text-primary'),accent:token('chart-accent'),bar:token('chart-primary'),
      sky:token('chart-secondary'),grid:token('chart-grid'),border:token('border-color'),
      font:token('fp-font'),surface:token('surface')}
  })
  const {ink,accent,bar}=theme
  const lineLabel=sales?'Sales quantity':share?'Footprint share (%)':prior[0].fy+' (t)'
  const barLabel=yoy?rows[0].fy+' (t)':'Footprint (t)'
  const compact=new Intl.NumberFormat('en',{notation:'compact'})
  const axis={type:'value',splitNumber:5,axisLine:{show:true,lineStyle:{color:theme.border}},
    axisLabel:{color:ink,fontSize:11,formatter:(v:number)=>compact.format(v)},
    splitLine:{lineStyle:{color:theme.grid,type:'dashed'}}}
  return <>
    <p>{rows[0].fy} &middot; {m?'Estimated footprint':sales?'Footprint & sales quantity':'Footprint'} by division
      {!share?'':yoy?' (prior FY unavailable)':' (sales unavailable)'}</p>
    <div className="bc-axis"><span>Footprint (t)</span>{!compare&&<span>{lineLabel}</span>}</div>
    <Chart revealAt={0.4} name={barLabel+' and '+lineLabel+' by division'} height={245} option={{
      textStyle:{fontFamily:theme.font,fontWeight:500,color:ink},
      grid:{top:14,bottom:35,left:42,right:compare?10:45},
      tooltip:{trigger:'axis',renderMode:'richText',valueFormatter:(v:number)=>number(v)},
      xAxis:{type:'category',data:current.map(r=>r.name),axisTick:{show:false},
        axisLine:{lineStyle:{color:theme.border}},axisLabel:{interval:0,color:ink,fontSize:11}},
      yAxis:compare?[axis]:[axis,{...axis,splitLine:{show:false},
        axisLabel:share?{color:ink,fontSize:11,formatter:'{value}%'}:axis.axisLabel}],
      series:[{name:barLabel,type:'bar',barWidth:'67%',barMaxWidth:48,
        animationDuration:800,animationEasing:'cubicOut',animationDelay:(i:number)=>i*34,
        itemStyle:{color:bar,borderRadius:[5,5,0,0]},emphasis:{itemStyle:{color:theme.sky}},data:current.map(r=>r.fp)},
        {type:'line',name:lineLabel,yAxisIndex:compare?0:1,color:accent,
          tooltip:{valueFormatter:(v:number)=>number(v)+(share?'%':'')},
          showAllSymbol:true,smooth:0.16,smoothMonotone:'x',
          animationDuration:1800,animationDelay:180,animationEasing:'linear',
          symbol:'circle',symbolSize:9,lineStyle:{width:3,color:accent,shadowBlur:2,shadowColor:ink+'55'},
          itemStyle:{color:accent,borderColor:ink,borderWidth:1.6},
          areaStyle:{color:{type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[
            {offset:0,color:theme.sky+'40'},{offset:1,color:theme.sky+'04'}]}},
          data:current.map(r=>sales?r.sales:share?100*r.fp/total:previous.find(p=>p.name===r.name)?.fp??null)}]
    }}/>
    <div className="bc-key" style={{'--bar':bar,'--line':accent} as React.CSSProperties}>
      <span>{barLabel}</span><span>{lineLabel}</span>
    </div>
  </>
}

function States({rows,m}:{rows:Row[];m:number}){
  return <IndiaMap states={group(rows,'state')} material={materials[m]} />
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
  const startYear=(label:string)=>Number(label.match(/\d{4}/)?.[0])
  const prior=filterPeriod(data.filter(r=>startYear(r.fy)===startYear(year||'')-1))
  const base=sum(annual)
  const plastic=sum(rows)
  const values=[0,plastic,totals[1]*plastic/base,totals[2]*plastic/base,0]
  values[0]=material<0?plastic+values[2]+values[3]:values[material+1]
  const scoped=(m:number)=>m?rows.map(r=>({...r,fp:r.fp*totals[m]/base})):rows
  return <main className="fp">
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
      <div className="fp-material"><b><List size={16}/> Material</b><div className="fp-switch">
        {['All materials',...materials].map((v,i)=><button type="button" key={v} aria-pressed={material===i-1} onClick={()=>{update({material:i-1});setFilters(old=>({...old,material:i-1}))}}>{v}</button>)}
      </div><output aria-live="polite">{count} Filter{count===1?'':'s'} Applied</output></div>
      {period!=='Full year'&&<p role="status">Estimated period · No monthly records. Annual figures are spread evenly over April–March ({number(factor*100)}%).</p>}
      </form>
    </div>
    {plastic<=0?<section className="fp-card" role="status">No footprint matches these filters. <button onClick={reset}>Clear filters</button></section>:<>
    <div className="fp-kpis" data-single={material>=0}>
      {kpis.map(({label,icon:Icon,theme},i)=>
      material>=0 && i!==material+1 ? null : <div key={theme} className={'fp-metric '+theme}>
        <b><Icon aria-hidden="true"/>{label}</b>
        <strong><KpiNumber value={values[i]}/> <span className="fp-unit">t</span></strong>
        <small>{material>=0?(100*plastic/base).toFixed(2)+"% of annual footprint":i?(100*values[i]/values[0]).toFixed(2)+'% of total':'All materials'}</small>
      </div>)}</div>
    <Panel composition heading={<Layers/>} material={material} title="Packaging Composition">{m=><Composition key={m} m={m} rows={scoped(m)}/>}</Panel>
    <div className="fp-pair">{[false,true].map(yoy=><Panel heading={yoy?<ChartColumnIncreasing/>:<Layers/>} material={material} key={String(yoy)} title={yoy?'Business Category — Year over Year':'Business Category Comparison'}>{m=><Business prior={yoy&&!m?prior:[]} key={m} rows={scoped(m)} m={m} yoy={yoy}/>}</Panel>)}</div>
    <Panel regional material={material} title="Statewise Analysis">{m=><States rows={scoped(m)} m={m}/>}</Panel>
    </>}
  </main>
}

const detailColumns = [
  ['category','Category'], ['format','Packaging format'], ['moc','MOC'],
  ['division','Division'], ['state','State'], ['fp','Footprint (t)']
] as const
const pageSize = 25

function CompositionDetails({title,records,onClose}:{title:string;records:Row[];onClose:()=>void}){
  const [page,setPage]=useState(1)
  const [busy,setBusy]=useState<'excel'|'pdf'|null>(null)
  const [error,setError]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const last=Math.ceil(records.length/pageSize)
  const start=(page-1)*pageSize
  const total=number(sum(records))+' t'
  const firstMiddle=Math.max(2,Math.min(page-1,last-4))
  const pages=Array.from({length:last},(_,i)=>i+1)
    .filter(i=>i===1||i===last||(i>=firstMiddle&&i<firstMiddle+4))
  useEffect(()=>{dialog.current?.showModal()},[])
  async function save(type:'excel'|'pdf'){
    setBusy(type)
    setError(false)
    try{
      const data=type==='excel'?records:records.map(r=>({...r,fp:number(r.fp)}))
      await exportMaterials(type,'Packaging-'+title.replace(/[^a-z0-9-]+/gi,'-'),
        [title,total,number(records.length)+' records'].join('  |  '),detailColumns,data,'Packaging Composition')
    }catch{
      setError(true)
    }finally{
      setBusy(null)
    }
  }
  return <dialog className="pc-details" ref={dialog} aria-labelledby="pc-title" onClose={onClose}
    onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
    <div className="pc-sheet">
      <header>
        <h2 id="pc-title"><span>{title}</span><strong>{total}</strong></h2>
        <div className="pc-actions">
          {(['excel','pdf'] as const).map(type=>{
            const Icon=busy===type?LoaderCircle:type==='excel'?FileSpreadsheet:FileText
            const label=type==='excel'?'Excel':'PDF'
            return <button key={type} className={'pc-'+type} disabled={!!busy} onClick={()=>save(type)}
              title={'Download all records as '+label} aria-label={'Download '+label} aria-busy={busy===type}>
              <Icon aria-hidden="true"/><span>{label}</span>
            </button>
          })}
          <button className="pc-close" aria-label="Close composition details" onClick={()=>dialog.current?.close()}><X/></button>
        </div>
      </header>
      {error&&<p role="alert">Download failed. Please try again.</p>}
      <div className="pc-scroll" key={page} tabIndex={0} aria-label="Composition records">
        <table>
          <thead><tr>{detailColumns.map(([key,label])=><th key={key} scope="col">{label}</th>)}</tr></thead>
          <tbody>{records.slice(start,start+pageSize).map((row,i)=><tr key={i}>
            {detailColumns.map(([key])=><td key={key}>{key==='fp'?number(row.fp):row[key]||'Unspecified'}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <footer>
        <output aria-live="polite">{number(start+1)}–{number(Math.min(start+pageSize,records.length))} of {number(records.length)} records</output>
        <nav aria-label="Composition pages">
          <button aria-label="Previous page" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft/></button>
          {pages.map((n,i)=><span key={n}>
            {i>0&&n>pages[i-1]+1&&<span aria-hidden="true">…</span>}
            <button aria-label={'Page '+n} aria-current={page===n?'page':undefined} onClick={()=>setPage(n)}>{n}</button>
          </span>)}
          <button aria-label="Next page" disabled={page===last} onClick={()=>setPage(page+1)}><ChevronRight/></button>
        </nav>
      </footer>
    </div>
  </dialog>
}
