import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Bold, Italic, Underline, List, ListOrdered, AlignLeft,
  AlignCenter, AlignRight, Undo2, Redo2, Download, Save, Printer,
  Type, FileText, AlignJustify, Link2, ImagePlus, Table2
} from 'lucide-react'

type Props = {
  dark: boolean
  documentId: string
  onBack: () => void
  onSaved?: (id: string, title: string, hasContent: boolean) => void
}

type StoredDocument = {
  title: string
  content: string
}

const getDocumentKey = (id: string) => `medbi-docz-document-${id}`

export default function Writer({ dark, documentId, onBack, onSaved }: Props) {
  const editorRef = useRef<HTMLDivElement>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [title, setTitle] = useState('Documento sem título')
  const [saved, setSaved] = useState(true)
  const [failed, setFailed] = useState(false)
  const [count, setCount] = useState({ words: 0, chars: 0 })
  const titleRef = useRef(title)
  const dirty = useRef(false)
  const range = useRef<Range | null>(null)
  const flushRef = useRef(() => {})

  // Cada instância carrega exclusivamente o conteúdo associado ao seu documentId.
  useEffect(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }

    let stored: StoredDocument | null = null
    try {
      const raw = localStorage.getItem(getDocumentKey(documentId))
      if (raw) stored = JSON.parse(raw) as StoredDocument
    } catch {
      stored = null
    }

    setTitle(stored?.title || 'Documento sem título')
    if (editorRef.current) {
      editorRef.current.innerHTML = stored?.content || ''
    }
    titleRef.current = stored?.title || 'Documento sem título'
    dirty.current = false
    updateCount()
    setSaved(true)
  }, [documentId])

  function updateCount() {
    const text = (editorRef.current?.innerText || '').replace(/\u200B/g, '').trim()
    setCount({ words: text ? text.split(/\s+/).length : 0, chars: text.replace(/\n/g, '').length })
  }

  // Só grava se houve alterações. Um documento vazio é retirado do armazenamento e das listas.
  function saveDocument(): boolean {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
    const editor = editorRef.current
    if (!editor || !dirty.current) return true
    const name = titleRef.current.trim() || 'Documento sem título'
    const hasContent = !!editor.textContent?.replace(/[\s\u200B]/g, '') || !!editor.querySelector('img, table')
    try {
      if (hasContent) {
        localStorage.setItem(getDocumentKey(documentId), JSON.stringify({ title: name, content: editor.innerHTML }))
      } else {
        localStorage.removeItem(getDocumentKey(documentId))
      }
      onSaved?.(documentId, name, hasContent)
      dirty.current = false
      setSaved(true)
      setFailed(false)
      return true
    } catch (error) {
      console.error('Não foi possível guardar o documento:', error)
      setFailed(true)
      return false
    }
  }
  flushRef.current = saveDocument

  function scheduleSave() {
    dirty.current = true
    setSaved(false)
    updateCount()
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => flushRef.current(), 650)
  }

  useEffect(() => {
    const flush = () => flushRef.current()
    const remember = () => {
      const selection = window.getSelection()
      if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
        range.current = selection.getRangeAt(0).cloneRange()
      }
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('selectionchange', remember)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('selectionchange', remember)
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  function command(name: string, value?: string) {
    editorRef.current?.focus()
    const selection = window.getSelection()
    if (range.current && selection) {
      selection.removeAllRanges()
      selection.addRange(range.current)
    }
    document.execCommand(name, false, value)
    scheduleSave()
  }

  function insertLink() {
    const url = window.prompt('Endereço da hiperligação', 'https://')?.trim()
    if (!url || !/^(https?:\/\/|mailto:)\S+/i.test(url) || url === 'https://') return
    if (range.current && !range.current.collapsed) return command('createLink', url)
    const link = document.createElement('a')
    link.href = url
    link.textContent = url
    command('insertHTML', link.outerHTML)
  }

  function insertTable() {
    const cell = '<td style="border:1px solid #999;padding:6px"><br></td>'
    const row = `<tr>${cell.repeat(3)}</tr>`
    command('insertHTML', `<table style="border-collapse:collapse;width:100%">${row.repeat(3)}</table><p><br></p>`)
  }

  // Reduz a imagem para não esgotar o armazenamento local.
  async function insertImage(file?: File) {
    if (!file) return
    try {
      const bitmap = await createImageBitmap(file)
      const scale = Math.min(1, 1000 / bitmap.width)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bitmap.width * scale)
      canvas.height = Math.round(bitmap.height * scale)
      const context = canvas.getContext('2d')!
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      command('insertHTML', `<img src="${canvas.toDataURL('image/jpeg', 0.8)}" alt="" style="max-width:100%">`)
    } catch {
      window.alert('Não foi possível abrir esta imagem.')
    }
  }

  function handleBack() {
    if (saveDocument() || window.confirm('Não foi possível guardar. Sair e perder as alterações?')) onBack()
  }

  function exportDocument() {
    const body = editorRef.current?.innerHTML || ''
    const safeTitle = title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'documento'
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title></head><body>${body}</body></html>`
    const blob = new Blob([html], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${safeTitle}.doc`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={dark ? 'app dark writer-app' : 'app writer-app'}>
      <header className="writer-top">
        <button className="writer-back" onClick={handleBack}>
          <ArrowLeft size={19} /> Voltar
        </button>
        <div className="writer-brand">
          <span className="writer-mark">M</span>
          <b>MEDBI <span>Writer</span></b>
        </div>
        <div className="writer-actions">
          <span className="save-state">{failed ? 'Erro ao guardar' : saved ? 'Guardado neste dispositivo' : 'A guardar…'}</span>
          <button className="writer-action" onClick={() => saveDocument()}>
            <Save size={16} /> Guardar
          </button>
          <button className="writer-action primary" onClick={exportDocument}>
            <Download size={16} /> Exportar
          </button>
        </div>
      </header>

      <div className="writer-titlebar">
        <FileText size={18} />
        <input
          aria-label="Nome do documento"
          value={title}
          onChange={(event) => {
            const nextTitle = event.target.value
            setTitle(nextTitle)
            titleRef.current = nextTitle
            scheduleSave()
          }}
        />
      </div>

      <div className="writer-toolbar" onMouseDown={(event) => { if ((event.target as HTMLElement).closest('button')) event.preventDefault() }}>
        <button title="Desfazer" onClick={() => command('undo')}><Undo2 size={17} /></button>
        <button title="Refazer" onClick={() => command('redo')}><Redo2 size={17} /></button>
        <span className="tool-separator" />
        <select aria-label="Estilo do texto" defaultValue="p" onChange={(event) => command('formatBlock', event.target.value)}>
          <option value="p">Texto normal</option>
          <option value="h1">Título 1</option>
          <option value="h2">Título 2</option>
          <option value="h3">Título 3</option>
        </select>
        <span className="tool-separator" />
        <select aria-label="Tipo de letra" defaultValue="Arial" onChange={(event) => command('fontName', event.target.value)}>
          {['Arial', 'Calibri', 'Georgia', 'Times New Roman', 'Verdana', 'Courier New'].map((font) => <option key={font}>{font}</option>)}
        </select>
        <select aria-label="Tamanho da letra" defaultValue="3" onChange={(event) => command('fontSize', event.target.value)}>
          {[['1', '8'], ['2', '10'], ['3', '12'], ['4', '14'], ['5', '18'], ['6', '24'], ['7', '36']].map(([value, size]) => <option key={value} value={value}>{size}</option>)}
        </select>
        <button title="Negrito" onClick={() => command('bold')}><Bold size={17} /></button>
        <button title="Itálico" onClick={() => command('italic')}><Italic size={17} /></button>
        <button title="Sublinhado" onClick={() => command('underline')}><Underline size={17} /></button>
        <label className="tool-color" title="Cor da letra">A<input type="color" defaultValue="#c00000" onChange={(event) => command('foreColor', event.target.value)} /></label>
        <label className="tool-color" title="Realce">Realce<input type="color" defaultValue="#ffff00" onChange={(event) => command('hiliteColor', event.target.value)} /></label>
        <span className="tool-separator" />
        <button title="Lista" onClick={() => command('insertUnorderedList')}><List size={17} /></button>
        <button title="Lista numerada" onClick={() => command('insertOrderedList')}><ListOrdered size={17} /></button>
        <span className="tool-separator" />
        <button title="Alinhar à esquerda" onClick={() => command('justifyLeft')}><AlignLeft size={17} /></button>
        <button title="Centralizar" onClick={() => command('justifyCenter')}><AlignCenter size={17} /></button>
        <button title="Alinhar à direita" onClick={() => command('justifyRight')}><AlignRight size={17} /></button>
        <button title="Justificar" onClick={() => command('justifyFull')}><AlignJustify size={17} /></button>
        <span className="tool-separator" />
        <button title="Hiperligação" onClick={insertLink}><Link2 size={17} /></button>
        <button title="Tabela 3×3" onClick={insertTable}><Table2 size={17} /></button>
        <label className="tool-color" title="Imagem"><ImagePlus size={17} /><input type="file" accept="image/*" hidden onChange={(event) => { insertImage(event.target.files?.[0]); event.target.value = '' }} /></label>
        <span className="tool-separator" />
        <button title="Imprimir" onClick={() => window.print()}><Printer size={17} /></button>
      </div>

      <main className="writer-workspace">
        <div className="paper">
          <div
            ref={editorRef}
            className="writer-editor"
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-label="Área de edição do documento"
            aria-multiline="true"
            onInput={() => scheduleSave()}
          />
        </div>
      </main>

      <footer className="writer-status">
        <span><Type size={14} /> {count.words} palavras, {count.chars} caracteres</span>
        <span>{failed ? 'Erro ao guardar: armazenamento cheio ou indisponível' : saved ? 'Guardado neste dispositivo' : 'A guardar automaticamente…'}</span>
      </footer>
    </div>
  )
}
