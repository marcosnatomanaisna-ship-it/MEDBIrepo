import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Bold, Italic, Underline, List, ListOrdered, AlignLeft,
  AlignCenter, AlignRight, Undo2, Redo2, Download, Save, Printer,
  Type, FileText
} from 'lucide-react'

type Props = {
  dark: boolean
  documentId: string
  onBack: () => void
  onSaved?: (id: string, title: string) => void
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
    setSaved(true)
  }, [documentId])

  function saveDocument(titleToSave = title) {
    const data: StoredDocument = {
      title: titleToSave.trim() || 'Documento sem título',
      content: editorRef.current?.innerHTML || ''
    }

    try {
      localStorage.setItem(getDocumentKey(documentId), JSON.stringify(data))
      onSaved?.(documentId, data.title)
      setSaved(true)
    } catch (error) {
      console.error('Não foi possível guardar o documento:', error)
      setSaved(false)
    }
  }

  function scheduleSave(titleToSave = title) {
    setSaved(false)
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveDocument(titleToSave)
      saveTimer.current = null
    }, 650)
  }

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  function command(name: string, value?: string) {
    editorRef.current?.focus()
    document.execCommand(name, false, value)
    scheduleSave()
  }

  function handleBack() {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    saveDocument()
    onBack()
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
          <span className="save-state">{saved ? 'Guardado neste dispositivo' : 'A guardar…'}</span>
          <button className="writer-action" onClick={() => {
            if (saveTimer.current) {
              clearTimeout(saveTimer.current)
              saveTimer.current = null
            }
            saveDocument()
          }}>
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
            scheduleSave(nextTitle)
          }}
        />
      </div>

      <div className="writer-toolbar">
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
        <button title="Negrito" onClick={() => command('bold')}><Bold size={17} /></button>
        <button title="Itálico" onClick={() => command('italic')}><Italic size={17} /></button>
        <button title="Sublinhado" onClick={() => command('underline')}><Underline size={17} /></button>
        <span className="tool-separator" />
        <button title="Lista" onClick={() => command('insertUnorderedList')}><List size={17} /></button>
        <button title="Lista numerada" onClick={() => command('insertOrderedList')}><ListOrdered size={17} /></button>
        <span className="tool-separator" />
        <button title="Alinhar à esquerda" onClick={() => command('justifyLeft')}><AlignLeft size={17} /></button>
        <button title="Centralizar" onClick={() => command('justifyCenter')}><AlignCenter size={17} /></button>
        <button title="Alinhar à direita" onClick={() => command('justifyRight')}><AlignRight size={17} /></button>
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
        <span><Type size={14} /> MEDBI Writer</span>
        <span>{saved ? 'Guardado neste dispositivo' : 'A guardar automaticamente…'}</span>
      </footer>
    </div>
  )
}
