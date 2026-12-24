import logo from './assets/pidilite-official.jpg'

export const downloadEvent = 'pidilite:download'

export function download(blob: Blob, filename: string, title = filename) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  link.click()
  window.dispatchEvent(new CustomEvent(downloadEvent, { detail: { filename, title } }))
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}

export async function exportDashboard(element: HTMLElement, page: number | string, type: 'pdf' | 'png') {
  const { default: capture } = await import('html2canvas-pro')
  await document.fonts.ready
  const scrollAreas = '.report-table-scroll, .formula-content, .consumption-moc-plot'
  const extraHeight = Array.from(element.querySelectorAll(scrollAreas))
    .reduce((height, node) => height + Math.max(0, node.scrollHeight - node.clientHeight), 0)
  const scale = Math.min(2, 10000 / Math.max(element.scrollHeight + extraHeight, element.scrollWidth))
  let sections: number[] = []
  const canvas = await capture(element, {
    scale,
    backgroundColor: '#f5f7fb',
    onclone: async document => {
      const main = document.getElementById(element.id)!
      main.querySelectorAll('[data-export-hide], details:not([open])').forEach(node => node.remove())
      main.querySelectorAll<HTMLElement>(scrollAreas).forEach(node => {
        node.style.maxHeight = 'none'
        node.style.overflowY = 'visible'
      })
      const style = document.createElement('style')
      style.textContent = `
        #${element.id} *, #${element.id} *::before, #${element.id} *::after {
          animation: none !important;
          transition: none !important;
          letter-spacing: normal !important;
        }
        #dashboard-report .donut-total { opacity: 1 !important; }
      `
      document.head.append(style)
      if (type === 'pdf') {
        main.querySelectorAll('footer, .controls, .segmented, .chips, .explorer-picker, .explorer-supplier, .pivot-footer button, .chart-values summary').forEach(node => node.remove())
        const filters = main.querySelector<HTMLElement>('.pivot-tools')
        if (filters) {
          const applied = document.createElement('p')
          applied.className = 'pivot-note'
          applied.textContent = filters.dataset.exportFilters ?? ''
          filters.replaceWith(applied)
        }
        const heatmap = main.querySelector('.heatmap')
        const toggle = heatmap?.querySelector('.heatmap-toggle')
        if (toggle?.getAttribute('aria-expanded') === 'true') {
          const heading = document.createElement('h2')
          heading.textContent = 'Vendor activity'
          toggle.replaceWith(heading)
        } else {
          heatmap?.remove()
        }
        style.textContent += `
          #dashboard-report .explorer { grid-template-columns: minmax(0, 1fr); }
        `
      }
      const header = document.createElement('div')
      header.style.cssText = 'display:flex;align-items:center;margin-bottom:16px'
      const image = document.createElement('img')
      image.src = logo
      image.alt = 'Pidilite'
      image.style.cssText = 'width:132px;height:auto;display:block'
      header.append(image)
      main.prepend(header)
      await image.decode()
      const top = main.getBoundingClientRect().top
      sections = Array.from(main.querySelectorAll<HTMLElement>('section, :scope > .distribution'),
        node => Math.round((node.getBoundingClientRect().top - top) * scale))
    },
  })
  const filename = typeof page === 'number' ? 'pidilite-dashboard-FY' + page : 'pidilite-' + page
  const title = element.querySelector('h1')?.textContent?.trim() || filename
  if (type === 'png') {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
    if (!blob) throw new Error('Image could not be encoded.')
    download(blob, filename + '.png', title)
    return
  }
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
  const margin = 8
  const width = pdf.internal.pageSize.getWidth() - margin * 2
  const height = pdf.internal.pageSize.getHeight() - margin * 2
  const step = Math.floor(height / width * canvas.width)
  for (let offset = 0; offset < canvas.height;) {
    const limit = Math.min(offset + step, canvas.height)
    const pagesLeft = Math.ceil((canvas.height - offset) / step)
    const earliestBreak = Math.max(offset + step * .65, canvas.height - (pagesLeft - 1) * step)
    const end = limit === canvas.height ? limit : sections.filter(start => start >= earliestBreak && start <= limit).at(-1) ?? limit
    if (offset) pdf.addPage()
    const slice = document.createElement('canvas')
    slice.width = canvas.width
    slice.height = end - offset
    const ctx = slice.getContext('2d')!
    ctx.drawImage(canvas, 0, offset, slice.width, slice.height, 0, 0, slice.width, slice.height)
    pdf.addImage(slice.toDataURL('image/jpeg', .94), 'JPEG', margin, margin, width, slice.height / slice.width * width)
    offset = end
  }
  download(pdf.output('blob'), filename + '.pdf', title)
}
