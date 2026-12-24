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

type StoredDocument = { title: string; content: string }

export default function Writer({ dark, documentId, onBack, onSaved }: Props) {
  const editorRef = useRef<HTMLDivElement>(null)
  const loadedRef = useRef(false)
  const onSavedRef = useRef(onSaved)
  const [title, setTitle] = useState('Documento sem título')
  const [content, setContent] = useState('')
  const [saved, setSaved] = useState(true)

  useEffect(() => { onSavedRef.current = onSaved }, [onSaved])

  // Carrega apenas o conteúdo pertencente ao ID deste documento.
  useEffect(() => {
    loadedRef.current = false
    setSaved(true)
    setTitle('Documento sem título')
    const raw = localStorage.getItem(`medbi-docz-document-${documentId}`)
    let nextTitle = 'Documento sem título'
    let nextContent = ''
    if (raw) {
      try {
        const doc = JSON.parse(raw) as Partial<StoredDocument>
        nextTitle = doc.title || nextTitle
        nextContent = doc.content || ''
      } catch {
        // Se um registo estiver danificado, abre um documento vazio em vez de mostrar texto antigo.
      }
    }
    setTitle(nextTitle)
    setContent(nextContent)
    if (editorRef.current) editorRef.current.innerHTML = nextContent
    loadedRef.current = true
  }, [documentId])

  // Guarda automaticamente depois de uma breve pausa na escrita.
  useEffect(() => {
    if (!loadedRef.current) return
    const timer = window.setTimeout(() => {
      const cleanTitle = title.trim() || 'Documento sem título'
      const payload: StoredDocument = { title: cleanTitle, content }
      try {
        localStorage.setItem(`medbi-docz-document-${documentId}`, JSON.stringify(payload))
        onSavedRef.current?.(documentId, cleanTitle)
        setSaved(true)
      } catch {
        setSaved(false)
      }
    }, 700)
    return () => window.clearTimeout(timer)
  }, [content, title, documentId])

  function command(name: string, value?: string) {
    editorRef.current?.focus()
    document.execCommand(name, false, value)
    if (editorRef.current) {
      setContent(editorRef.current.innerHTML)
      setSaved(false)
    }
  }

  function saveDocument() {
    const currentContent = editorRef.current?.innerHTML ?? content
    const cleanTitle = title.trim() || 'Documento sem título'
    const payload: StoredDocument = { title: cleanTitle, content: currentContent }
    try {
      localStorage.setItem(`medbi-docz-document-${documentId}`, JSON.stringify(payload))
      setTitle(cleanTitle)
      setContent(currentContent)
      onSavedRef.current?.(documentId, cleanTitle)
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }

  function exportDocument() {
    const body = editorRef.current?.innerHTML ?? content
    const safeTitle = title.trim() || 'Documento sem título'
    const html = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle.replace(/[&<>"]/g, '')}</title></head><body>${body}</body></html>`
    const blob = new Blob([html], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${safeTitle.replace(/[\/:*?"<>|]/g, '-').trim() || 'documento'}.doc`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className={dark ? 'app dark writer-app' : 'app writer-app'}>
      <header className="writer-top">
        <button className="writer-back" onClick={() => { saveDocument(); onBack() }} aria-label="Voltar"><ArrowLeft size={19} /> Voltar</button>
        <div className="writer-brand"><span className="writer-mark">M</span><b>MEDBI <span>Writer</span></b></div>
        <div className="writer-actions">
          <span className="save-state" aria-live="polite">{saved ? 'Guardado neste dispositivo' : 'A guardar alterações…'}</span>
          <button className="writer-action" onClick={saveDocument}><Save size={16}/> Guardar</button>
          <button className="writer-action primary" onClick={exportDocument}><Download size={16}/> Exportar</button>
        </div>
      </header>
      <div className="writer-titlebar">
        <FileText size={18}/>
        <input aria-label="Nome do documento" value={title} onChange={(e) => { setTitle(e.target.value); setSaved(false) }} />
      </div>
      <div className="writer-toolbar">
        <button title="Desfazer" onClick={() => command('undo')}><Undo2 size={17}/></button>
        <button title="Refazer" onClick={() => command('redo')}><Redo2 size={17}/></button>
        <span className="tool-separator"/>
        <select aria-label="Estilo do texto" defaultValue="p" onChange={(e) => command('formatBlock', e.target.value)}>
          <option value="p">Texto normal</option><option value="h1">Título 1</option><option value="h2">Título 2</option><option value="h3">Título 3</option>
        </select>
        <span className="tool-separator"/>
        <button title="Negrito" onClick={() => command('bold')}><Bold size={17}/></button>
        <button title="Itálico" onClick={() => command('italic')}><Italic size={17}/></button>
        <button title="Sublinhado" onClick={() => command('underline')}><Underline size={17}/></button>
        <span className="tool-separator"/>
        <button title="Lista" onClick={() => command('insertUnorderedList')}><List size={17}/></button>
        <button title="Lista numerada" onClick={() => command('insertOrderedList')}><ListOrdered size={17}/></button>
        <span className="tool-separator"/>
        <button title="Alinhar à esquerda" onClick={() => command('justifyLeft')}><AlignLeft size={17}/></button>
        <button title="Centralizar" onClick={() => command('justifyCenter')}><AlignCenter size={17}/></button>
        <button title="Alinhar à direita" onClick={() => command('justifyRight')}><AlignRight size={17}/></button>
        <span className="tool-separator"/>
        <button title="Imprimir" onClick={() => window.print()}><Printer size={17}/></button>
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
            data-placeholder="Comece a escrever…"
            onInput={(e) => { setContent(e.currentTarget.innerHTML); setSaved(false) }}
          />
        </div>
      </main>
      <footer className="writer-status"><span><Type size={14}/> MEDBI Writer</span><span>{saved ? 'Guardado neste dispositivo' : 'A guardar automaticamente…'}</span></footer>
    </div>
  )
}
