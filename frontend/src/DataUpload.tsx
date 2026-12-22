import { useRef, useState, type DragEvent } from 'react'
import { ArrowLeft, CheckCircle2, CloudUpload, Database, FileSpreadsheet, FolderOpen, HardDrive, Package, ShoppingCart, X } from 'lucide-react'
import './data-upload.css'

const datasets = [
  { id: 'sales', title: 'Sales Data', description: 'Upload sales data', icon: ShoppingCart },
  { id: 'purchase', title: 'Purchase Data', description: 'Upload purchase data', icon: Package },
  { id: 'master', title: 'Master Data', description: 'Upload master data', icon: Database },
] as const

type Dataset = typeof datasets[number]
const fileSize = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })

function UploadCard({ dataset, file, onSelect }: { dataset: Dataset; file?: File; onSelect: (file?: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const Icon = dataset.icon

  function select(candidate: File | undefined) {
    if (!candidate) return
    if (!/\.(xlsx|csv)$/i.test(candidate.name)) {
      setError('Choose an .xlsx or .csv file.')
      return
    }
    if (!candidate.size) {
      setError('This file is empty. Choose another file.')
      return
    }
    onSelect(candidate)
    setError('')
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (event.dataTransfer.files.length > 1) {
      setError('Choose one file for this data type.')
      return
    }
    select(event.dataTransfer.files[0])
  }

  return <section className="upload-card" data-type={dataset.id} aria-labelledby={'upload-' + dataset.id}>
    <header>
      <span className="upload-type-icon"><Icon aria-hidden="true" /></span>
      <div><h2 id={'upload-' + dataset.id}>{dataset.title}</h2>
        <p>{dataset.description}</p></div>
    </header>
    <div className="upload-drop" data-dragging={dragging} onDragEnter={event => {
      event.preventDefault()
      dragDepth.current += 1
      setDragging(true)
    }} onDragOver={event => event.preventDefault()} onDragLeave={() => {
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (!dragDepth.current) setDragging(false)
    }} onDrop={drop}>
      <span className="upload-drop-icon"><CloudUpload aria-hidden="true" /></span>
      <input ref={input} type="file" accept=".xlsx,.csv" hidden onChange={event => {
        select(event.currentTarget.files?.[0])
        event.currentTarget.value = ''
      }} />
      <strong>{dragging ? 'Drop the file here' : 'Drag & drop your file here'}</strong>
      <span className="upload-choice">or</span>
      <button type="button" aria-label={(file ? 'Replace File for ' : 'Browse File for ') + dataset.title}
        onClick={() => input.current?.click()}><FolderOpen aria-hidden="true" />{file ? 'Replace File' : 'Browse File'}</button>
    </div>
    {file && <div className="upload-selection">
      <FileSpreadsheet size={18} aria-hidden="true" />
      <div><strong role="status">{file.name} selected locally</strong>
        <small>{file.size < 1024 ? fileSize.format(file.size) + ' B' : fileSize.format(file.size / 1024) + ' KB'}</small>
      </div>
      <button type="button" aria-label={'Remove ' + dataset.title + ' file'} onClick={() => { onSelect(); setError('') }}><X size={16} /></button>
    </div>}
    {error && <p className="upload-error" role="alert">{error}</p>}
  </section>
}

export function DataUpload() {
  const [files, setFiles] = useState<Partial<Record<Dataset['id'], File>>>({})
  const selectedCount = Object.values(files).filter(Boolean).length

  return <main className="data-upload" aria-labelledby="data-upload-title">
    <header className="upload-header">
      <div className="upload-header-copy">
        <h1 id="data-upload-title">Data Upload</h1>
        <p>Upload your business data for sales, purchase or master records.</p>
      </div>
      <div className="upload-illustration" aria-hidden="true">
        <span className="upload-sheet"><FileSpreadsheet /></span>
        <span className="upload-cloud"><CloudUpload /></span>
      </div>
    </header>
    <section className="upload-workspace" aria-labelledby="upload-workspace-title">
      <div className="upload-workspace-heading">
        <div><h2 id="upload-workspace-title">Choose Data Type</h2><p>Select a category and choose your files.</p></div>
        <span className="upload-count" aria-live="polite"><CheckCircle2 aria-hidden="true" />{selectedCount} of {datasets.length} files selected</span>
      </div>
      <div className="upload-grid">{datasets.map(dataset => <UploadCard key={dataset.id} dataset={dataset}
        file={files[dataset.id]} onSelect={file => setFiles(current => ({ ...current, [dataset.id]: file }))} />)}</div>
      <footer className="upload-footer">
        <p className="upload-local"><HardDrive aria-hidden="true" />Selected files stay in this browser session.</p>
        <a className="upload-back" href="#dashboard"><ArrowLeft aria-hidden="true" />Back to Dashboard</a>
      </footer>
    </section>
  </main>
}
