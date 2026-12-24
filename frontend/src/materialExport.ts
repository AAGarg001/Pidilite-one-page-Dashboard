import logo from './assets/pidilite-official.jpg'
import { download } from './dashboardExport'

export type MaterialColumns = readonly (readonly [string, string])[]
type MaterialRecord = Record<string, string | number>

export async function exportMaterials(
  type: 'excel' | 'pdf',
  filename: string,
  subtitle: string,
  columns: MaterialColumns,
  records: MaterialRecord[],
  title = 'Material Details',
  downloadTitle = title,
) {
  if (type === 'excel') {
    const { default: ExcelJS } = await import('exceljs')
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet(title.replace(/[\\/*?:\[\]]/g, '-').slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] })
    sheet.columns = columns.map(([key, header]) => ({
      key, header, width: key === 'materialDescription' || key === 'vendor' ? 52 : Math.max(15, header.length + 4),
    }))
    sheet.getRow(1).font = { bold: true }
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } }
    for (const record of records) {
      sheet.addRow(columns.map(([key]) => {
        const value = record[key] ?? ''
        return key === 'grQuantity' && typeof value === 'string' && value.trim() && Number.isFinite(Number(value)) ? Number(value) : value
      }))
    }
    const bytes = await workbook.xlsx.writeBuffer()
    download(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename + '.xlsx', downloadTitle)
    return
  }

  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'landscape', format: 'a4', unit: 'mm', compress: true })
  const image = new Image()
  image.src = logo
  await image.decode()
  const margin = 10
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageEnd = pdf.internal.pageSize.getHeight() - margin - 5
  const width = pageWidth - margin * 2
  const weights = columns.map(([key]) => ({ materialDescription: 3.4, materialGroupDescription: 2.4, materialCode: 1.8, grNumber: 1.4, vendor: 2 })[key] ?? 1)
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0)
  const widths = weights.map(weight => width * weight / weightSum)
  const lineHeight = 3.6
  let y = 0

  function wrap(values: string[]): string[][] {
    return values.map((value, index) => pdf.splitTextToSize(value, widths[index] - 4))
  }
  const rowHeight = (cells: string[][]) => Math.max(1, ...cells.map(cell => cell.length)) * lineHeight + 3
  function row(cells: string[][], height: number, fill: string) {
    pdf.setFillColor(fill)
    pdf.rect(margin, y, width, height, 'F')
    let x = margin
    cells.forEach((cell, index) => {
      pdf.text(cell, x + 2, y + 4, { lineHeightFactor: lineHeight * pdf.internal.scaleFactor / pdf.getFontSize() })
      x += widths[index]
    })
    y += height
  }
  function pageHeader() {
    const logoHeight = 26 * image.naturalHeight / image.naturalWidth
    pdf.addImage(image, 'JPEG', margin, margin, 26, logoHeight, 'pidilite')
    pdf.setTextColor('#172d4d')
    pdf.setFont('helvetica', 'bold').setFontSize(14).text(title, margin + 30, margin + 5)
    pdf.setFont('helvetica', 'normal').setFontSize(9)
    const details: string[] = pdf.splitTextToSize(subtitle, width - 30)
    pdf.text(details, margin + 30, margin + 10)
    y = Math.max(margin + logoHeight, margin + 10 + details.length * lineHeight) + 3
    pdf.setFont('helvetica', 'bold').setFontSize(9)
    const headings = wrap(columns.map(([, heading]) => heading))
    row(headings, rowHeight(headings), '#e8f0fa')
    pdf.setFont('helvetica', 'normal')
  }

  pageHeader()
  records.forEach((record, index) => {
    const cells = wrap(columns.map(([key]) => String(record[key] ?? '')))
    const fill = index % 2 ? '#f5f8fc' : '#ffffff'
    if (y + rowHeight(cells) > pageEnd) {
      pdf.addPage()
      pageHeader()
    }
    // Continue exceptionally long cell text on a new page without clipping it.
    let offset = 0
    const lines = Math.max(1, ...cells.map(cell => cell.length))
    while (offset < lines) {
      const capacity = Math.floor((pageEnd - y - 3) / lineHeight)
      const chunk = cells.map(cell => cell.slice(offset, offset + capacity))
      row(chunk, rowHeight(chunk), fill)
      offset += capacity
      if (offset < lines) {
        pdf.addPage()
        pageHeader()
      }
    }
  })
  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page).setFontSize(8).setTextColor('#52647d')
    pdf.text(`${page} / ${pages}`, pageWidth - margin, pageEnd + 8, { align: 'right' })
  }
  download(pdf.output('blob'), filename + '.pdf', downloadTitle)
}
