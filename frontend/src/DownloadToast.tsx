import { useEffect, useRef, useState } from 'react'
import { FileSpreadsheet, FileText, ImageDown, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { downloadEvent } from './dashboardExport'
import './download-toast.css'

type Notice = { filename: string; title: string; host: HTMLElement }

export function DownloadToast() {
  const [notice, setNotice] = useState<Notice | null>(null)
  const popover = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const receive = (event: Event) => setNotice({
      ...(event as CustomEvent<Omit<Notice, 'host'>>).detail,
      host: document.querySelector('dialog[open]') ?? document.body,
    })
    window.addEventListener(downloadEvent, receive)
    return () => window.removeEventListener(downloadEvent, receive)
  }, [])

  useEffect(() => {
    const element = popover.current
    if (!element) return
    if (!notice) {
      if (element.matches(':popover-open')) element.hidePopover()
      return
    }
    if (element.matches(':popover-open')) element.hidePopover()
    element.showPopover()
    const timeout = window.setTimeout(() => setNotice(null), 2500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const format = notice?.filename.endsWith('.xlsx') ? 'Excel' : notice?.filename.endsWith('.pdf') ? 'PDF' : 'PNG'
  const Icon = format === 'Excel' ? FileSpreadsheet : format === 'PDF' ? FileText : ImageDown
  return createPortal(<div ref={popover} popover="manual" className="download-toast" data-format={format.toLowerCase()}>
    {notice && <>
      <span className="download-toast-icon"><Icon aria-hidden="true" /></span>
      <div role="status"><strong>Your {format} {notice.title} is downloaded.</strong></div>
      <button type="button" aria-label="Dismiss download notification" onClick={() => setNotice(null)}><X aria-hidden="true" /></button>
    </>}
  </div>, notice?.host ?? document.body)
}
