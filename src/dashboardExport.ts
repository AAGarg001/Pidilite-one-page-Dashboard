import logo from './assets/pidilite-official.jpg'

function download(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}

export async function exportDashboard(element: HTMLElement, fy: number, type: 'pdf' | 'png') {
  const { default: capture } = await import('html2canvas-pro')
  await document.fonts.ready
  const scale = Math.min(2, 8000 / Math.max(element.scrollHeight, element.scrollWidth))
  let sections: number[] = []
  const canvas = await capture(element, {
    scale,
    backgroundColor: '#f5f7fb',
    onclone: async document => {
      const main = document.getElementById(element.id)!
      main.querySelectorAll('[data-export-hide], details:not([open])').forEach(node => node.remove())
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
      sections = Array.from(main.querySelectorAll<HTMLElement>(':scope > section, :scope > .distribution'),
        node => Math.round((node.getBoundingClientRect().top - top) * scale))
    },
  })
  const filename = 'pidilite-dashboard-FY' + fy
  if (type === 'png') {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
    if (!blob) throw new Error('Image could not be encoded.')
    download(blob, filename + '.png')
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
    const end = limit === canvas.height ? limit : sections.filter(start => start > offset + step * .65 && start <= limit).at(-1) ?? limit
    if (offset) pdf.addPage()
    const slice = document.createElement('canvas')
    slice.width = canvas.width
    slice.height = end - offset
    const ctx = slice.getContext('2d')!
    ctx.drawImage(canvas, 0, offset, slice.width, slice.height, 0, 0, slice.width, slice.height)
    pdf.addImage(slice.toDataURL('image/jpeg', .94), 'JPEG', margin, margin, width, slice.height / slice.width * width)
    offset = end
  }
  pdf.save(filename + '.pdf')
}
