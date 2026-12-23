import { Router } from 'express'
import { z } from 'zod'
import { db } from './db.mjs'

export const reports = Router()

const salesSource = `
  WITH fiscal_years AS (
    SELECT DISTINCT trim(cells->>'U') fy FROM "Footprint Packaging"
    WHERE sheet='BOM' AND row_no>3 AND trim(cells->>'U') ~ '^FY [0-9]{4}'
  ), period AS (
    SELECT max(fy) fy, count(*) year_count FROM fiscal_years
  ), all_bom AS MATERIALIZED (
    SELECT row_no, cells, trim(cells->>'A') code, trim(cells->>'B') description,
      trim(cells->>'N') category,
      CASE WHEN jsonb_typeof(cells->'R')='number' THEN (cells->>'R')::numeric END fp
    FROM "Footprint Packaging"
    WHERE sheet='BOM' AND row_no>3 AND trim(cells->>'U')=(SELECT fy FROM period)
  ), bom AS (
    SELECT * FROM all_bom WHERE category IN ('I','II','III')
  ), fg AS (
    SELECT code, max(description) description, sum(fp) total,
      sum(fp) FILTER (WHERE category='I') AS first,
      sum(fp) FILTER (WHERE category='II') AS second,
      sum(fp) FILTER (WHERE category='III') AS third
    FROM bom WHERE code<>'' GROUP BY code
  ), sales_state AS MATERIALIZED (
    SELECT trim(cells->>'A') code, cells->>'B' description, cells->>'C' state,
      (cells->>'D')::numeric qty,
      (cells->>'J')::numeric small, (cells->>'K')::numeric medium, (cells->>'L')::numeric large,
      (cells->>'M')::numeric AS second, (cells->>'N')::numeric AS third
    FROM "Footprint Packaging"
    WHERE sheet='Sales Statewise' AND row_no>2 AND jsonb_typeof(cells->'D')='number'
      AND (SELECT year_count FROM period)=1
  ), sales_fg AS (
    SELECT code, max(description) description, sum(qty) qty FROM sales_state
    WHERE code<>'' GROUP BY code
  ), bom_codes AS (
    SELECT DISTINCT code FROM all_bom WHERE code<>''
  ), availability AS (
    SELECT s.*, coalesce(f.total<>0,false) matched FROM sales_fg s LEFT JOIN fg f USING (code)
  ), state_totals AS (
    SELECT state, sum(small) small, sum(medium) medium, sum(large) large,
      sum(second) AS second, sum(third) AS third
    FROM sales_state WHERE state IS NOT NULL GROUP BY state
  )
`

const procurementSource = `
  WITH period AS (
    SELECT id, (SELECT max(value::int) FROM jsonb_array_elements_text(metadata->'years')) fy
    FROM procurement."Procured Data metadata" WHERE active
  ), grn AS (
    SELECT p.* FROM procurement."Procured Data" p JOIN period ON p.dataset_id=period.id AND p.fy=period.fy
  )
`

const catColumns = ['Category I (MT)', 'Category II (MT)', 'Category III (MT)']
const bomColumns = [
  ['A','FG Code'], ['B','FG Description'], ['C','Base Quantity'], ['D','Family Code'], ['E','Family Description'],
  ['F','Packing Material Code'], ['G','Parent Code'], ['H','Material Description'], ['I','UOM'], ['J','Pack Quantity'],
  ['K','Sales Quantity'], ['L','Plastic / Non Plastic'], ['M','Category Band'], ['N','Category Final'],
  ['O','SKU Weight (g)'], ['P','Volume / Weight'], ['Q','MOC'], ['R','Footprint (MT)'], ['S','Divided'],
  ['T','Packaging Format'], ['U','Financial Year'], ['V','Business Code'],
]
const grnColumns = [
  ['grn_date','GRN Date'], ['vendor','Vendor Name'], ['code','Vendor Code'], ['number','Vendor Number'],
  ["material->>'grNumber'",'GR Number'], ["material->>'materialCode'",'Material Code'],
  ["material->>'materialDescription'",'Material Description'], ["material->>'plant'",'Plant'],
  ["material->>'uom'",'UOM'], ["material->>'grQuantity'",'GR Quantity'],
  ["material->>'materialGroupDescription'",'Material Group Description'], ["material->>'pmCategory'",'PM Category'],
  ['category_raw','Category'], ['plastic','Plastic Quantity (MT)'], ['recycled','Recycled Quantity (MT)'],
]

const salesSheets = [
  { id:'bom', name:'BOM', columns:bomColumns.map(([,title])=>title),
    sql:`SELECT jsonb_build_array(${bomColumns.map(([key])=>`cells->'${key}'`).join(',')}) data FROM bom ORDER BY row_no` },
  { id:'category', name:'Category wise', columns:['Category','Footprint (MT)','% of Total'],
    sql:`SELECT jsonb_build_array(CASE WHEN GROUPING(category)=1 THEN 'Grand Total' ELSE 'Category '||category END,
        sum(fp), sum(fp)/nullif((SELECT sum(fp) FROM bom),0)) data
      FROM bom GROUP BY GROUPING SETS ((category), ()) ORDER BY GROUPING(category),category` },
  { id:'state-category', name:'Statewise Category', columns:['State',...catColumns],
    sql:`SELECT jsonb_build_array(CASE WHEN GROUPING(state)=1 THEN 'Grand Total' ELSE state END,
        sum(coalesce(small,0)+coalesce(medium,0)+coalesce(large,0)),sum(second),sum(third)) data
      FROM state_totals GROUP BY GROUPING SETS ((state), ()) HAVING count(*)>0 ORDER BY GROUPING(state),state` },
  { id:'state-breakdown', name:'State Wise-Cat Breakdown Pivot',
    columns:['State','I <0.9 (MT)','I >4.9 (MT)','I 0.9–4.9 (MT)','II (MT)','III (MT)','Total (MT)'],
    sql:`SELECT jsonb_build_array(CASE WHEN GROUPING(state)=1 THEN 'Grand Total' ELSE state END,
        sum(small),sum(large),sum(medium),sum(second),sum(third),
        sum(coalesce(small,0)+coalesce(medium,0)+coalesce(large,0)+coalesce(second,0)+coalesce(third,0))) data
      FROM state_totals GROUP BY GROUPING SETS ((state), ()) HAVING count(*)>0 ORDER BY GROUPING(state),state` },
  { id:'portal', name:'Sales Wise- PIL (Portal) Format',
    columns:['S. No.','State','Category Type','Pre-consumer Quantity (TPA)','Pre-consumer Recycled (%)','Post-consumer Quantity (TPA)',
      'Post-consumer Recycled (%)','Export Quantity (TPA)','Export Recycled (%)','PCR Used (MT)','FY 22–23 Quantity','Variance'],
    sql:`SELECT jsonb_build_array(dense_rank() OVER (ORDER BY state),state,part.label,null,null,part.fp,null,null,null,null,null,null) data
      FROM state_totals CROSS JOIN LATERAL (VALUES
        (1,'Rigid Plastic (Cat I)',coalesce(small,0)+coalesce(medium,0)+coalesce(large,0)),
        (2,'Flexible Plastics (Cat II)',second),(3,'MLP (Cat III)',third)) part(idx,label,fp)
      ORDER BY state,part.idx` },
  { id:'fg-pivot', name:'FG wise Pivot', columns:['FG Code','FG Description','Sales Quantity',...catColumns,'Total Footprint (MT)'],
    sql:`SELECT jsonb_build_array(s.code,coalesce(f.description,s.description),s.qty,f.first,f.second,f.third,f.total) data
      FROM sales_fg s LEFT JOIN fg f USING (code) ORDER BY f.total DESC NULLS LAST,s.code` },
  { id:'sales-pivot', name:'Sales Pivot', columns:['FG Code','FG Description','Sales Quantity','Availability'],
    sql:`SELECT jsonb_build_array(code,description,qty,CASE WHEN matched THEN 'Available' ELSE 'Not Available' END) data
      FROM availability ORDER BY qty DESC NULLS LAST,code` },
]

const procuredSheets = [
  { id:'grn', name:'GRN Dump', columns:grnColumns.map(([,title])=>title),
    sql:`SELECT jsonb_build_array(${grnColumns.map(([field])=>field).join(',')}) data FROM grn ORDER BY line` },
  { id:'category', name:'Category level', columns:['Category','Plastic Quantity (MT)','% of Total'],
    sql:`SELECT jsonb_build_array(CASE WHEN GROUPING(category_raw)=1 THEN 'Grand Total' ELSE coalesce(category_raw,'Unspecified') END,
        sum(plastic), sum(plastic)/nullif((SELECT sum(plastic) FROM grn),0)) data
      FROM grn GROUP BY GROUPING SETS ((category_raw), ()) HAVING count(*)>0 ORDER BY GROUPING(category_raw),category_raw` },
  { id:'vendor', name:'Vendor wise', columns:['Vendor',...catColumns,'Other (MT)','Total Plastic (MT)'],
    sql:`SELECT jsonb_build_array(CASE WHEN GROUPING(vendor)=1 THEN 'Grand Total' ELSE coalesce(vendor,'Unspecified') END,
        sum(plastic) FILTER (WHERE category='Category I'),sum(plastic) FILTER (WHERE category='Category II'),
        sum(plastic) FILTER (WHERE category='Category III'),
        sum(plastic) FILTER (WHERE category NOT IN ('Category I','Category II','Category III') OR category IS NULL),sum(plastic)) data
      FROM grn GROUP BY GROUPING SETS ((vendor), ()) HAVING count(*)>0
      ORDER BY GROUPING(vendor),sum(plastic) DESC NULLS LAST,vendor` },
]

const sections = {
  sales: {
    sheets:salesSheets, source:salesSource,
    summary:`SELECT fy,
      (SELECT sum(fp)::float8 FROM bom) footprint,
      CASE WHEN year_count=1 THEN (SELECT count(*)::int FROM availability WHERE matched) END matched,
      CASE WHEN year_count=1 THEN (SELECT count(*)::int FROM availability WHERE NOT matched) END unmatched,
      CASE WHEN year_count=1 THEN (SELECT count(*)::int FROM availability) END "totalCodes",
      CASE WHEN EXISTS (SELECT 1 FROM fiscal_years f WHERE substring(f.fy,4,4)::int=substring(period.fy,4,4)::int-1)
        THEN (SELECT count(*)::int FROM (
          SELECT code FROM bom_codes
          EXCEPT
          SELECT trim(cells->>'A') FROM "Footprint Packaging"
          WHERE sheet='BOM' AND row_no>3
            AND substring(trim(cells->>'U'),4,4)=CAST(substring(period.fy,4,4)::int-1 AS text)
        ) new_codes) END "newCodes",
      (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY matched DESC),'[]'::jsonb) FROM (
        SELECT matched,count(*)::int codes,sum(qty)::float8 quantity FROM availability GROUP BY matched
      ) s) availability
      FROM period`,
  },
  procured: {
    sheets:procuredSheets, source:procurementSource,
    summary:`SELECT (SELECT 'FY '||fy||'-'||right((fy+1)::text,2) FROM period) fy,
      sum(plastic)::float8 total,
      sum(plastic) FILTER (WHERE category='Category I')::float8 AS first,
      sum(plastic) FILTER (WHERE category='Category II')::float8 AS second,
      sum(plastic) FILTER (WHERE category='Category III')::float8 AS third,
      count(DISTINCT nullif(trim(vendor),''))::int vendors FROM grn`,
  },
}

const kind = z.enum(['sales','procured'])
const pageFields = z.object({
  page:z.coerce.number().int().min(0).max(100000).default(0),
  search:z.string().trim().max(160).default(''),
  pageSize:z.coerce.number().int().min(1).max(1500).default(50),
})

reports.get('/:kind', async (req, res) => {
  const section = sections[kind.parse(req.params.kind)]
  const { rows: [summary] } = await db().query(section.source + section.summary)
  res.json({ summary, sheets: section.sheets.map(({id,name})=>({id,name})) })
})

reports.get('/:kind/:sheet', async (req, res) => {
  const section = sections[kind.parse(req.params.kind)]
  const sheet = section.sheets.find(item => item.id === req.params.sheet)
  if (!sheet) return res.status(404).json({ error: 'Report sheet unavailable.' })
  const { page, search, pageSize } = pageFields.parse(req.query)
  const { rows: [result] } = await db().query(`${section.source},
    report_rows AS MATERIALIZED (
      SELECT data, row_number() OVER () position FROM (${sheet.sql}) sheet_rows
    ), matches AS MATERIALIZED (
      SELECT * FROM report_rows WHERE $1='' OR strpos(lower(data::text),lower($1))>0
    )
    SELECT (SELECT count(*)::int FROM matches) total,
      coalesce((SELECT jsonb_agg(data ORDER BY position) FROM (
        SELECT data,position FROM matches ORDER BY position LIMIT $2 OFFSET $3
      ) paged),'[]'::jsonb) rows
  `, [search,pageSize,page*pageSize])
  res.json({ columns:sheet.columns, pageSize, ...result })
})
