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
  const [title, setTitle] = useState('Documento sem título')
  const [saved, setSaved] = useState(true)

  function persistDocument(nextTitle = title, nextContent?: string) {
    const content = nextContent ?? editorRef.current?.innerHTML ?? '<p></p>'
    const documentData: StoredDocument = { title: nextTitle, content }
    try {
      localStorage.setItem(`medbi-docz-document-${documentId}`, JSON.stringify(documentData))
      onSaved?.(documentId, nextTitle)
    } catch {
      setSaved(false)
    }
  }

  useEffect(() => {
    let documentData: StoredDocument = {
      title: 'Documento sem título',
      content: '<p></p>'
    }

    const raw = localStorage.getItem(`medbi-docz-document-${documentId}`)
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<StoredDocument>
        documentData = {
          title: parsed.title || 'Documento sem título',
          content: parsed.content || '<p></p>'
        }
      } catch {
        documentData = { title: 'Documento sem título', content: '<p></p>' }
      }
    } else if (documentId.startsWith('legacy-')) {
      // Preserve the old single document when migrating the first legacy item.
      const oldContent = localStorage.getItem('medbi-writer-content')
      const oldTitle = localStorage.getItem('medbi-writer-title')
      if (oldContent || oldTitle) {
        documentData = {
          title: oldTitle || 'Documento sem título',
          content: oldContent || '<p></p>'
        }
        localStorage.setItem(`medbi-docz-document-${documentId}`, JSON.stringify(documentData))
      }
    }

    setTitle(documentData.title)
    if (editorRef.current) editorRef.current.innerHTML = documentData.content
    setSaved(true)
  }, [documentId])

  function command(name: string, value?: string) {
    editorRef.current?.focus()
    document.execCommand(name, false, value)
    setSaved(false)
  }

  function saveDocument() {
    persistDocument()
    setSaved(true)
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle)
    persistDocument(nextTitle)
    setSaved(true)
  }

  function handleEditorInput() {
    const content = editorRef.current?.innerHTML ?? '<p></p>'
    persistDocument(title, content)
    setSaved(true)
  }

  function exportDocument() {
    const body = editorRef.current?.innerHTML ?? ''
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`
    const blob = new Blob([html], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${title.replace(/[\\/:*?\"<>|]/g, '-').trim() || 'documento'}.doc`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={dark ? 'app dark writer-app' : 'app writer-app'}>
      <header className="writer-top">
        <button className="writer-back" onClick={onBack}><ArrowLeft size={19} /> Voltar</button>
        <div className="writer-brand"><span className="writer-mark">M</span><b>MEDBI <span>Writer</span></b></div>
        <div className="writer-actions">
          <span className="save-state">{saved ? 'Guardado neste dispositivo' : 'Alterações por guardar'}</span>
          <button className="writer-action" onClick={saveDocument}><Save size={16}/> Guardar</button>
          <button className="writer-action primary" onClick={exportDocument}><Download size={16}/> Exportar</button>
        </div>
      </header>
      <div className="writer-titlebar">
        <FileText size={18}/>
        <input aria-label="Nome do documento" value={title} onChange={(e) => handleTitleChange(e.target.value)} />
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
            onInput={handleEditorInput}
          >
            <h1>Bem-vindo ao MEDBI Writer</h1>
            <p>Comece a escrever o seu documento aqui.</p>
          </div>
        </div>
      </main>
      <footer className="writer-status"><span><Type size={14}/> MEDBI Writer</span><span>A edição é guardada automaticamente neste dispositivo.</span></footer>
    </div>
  )
}
