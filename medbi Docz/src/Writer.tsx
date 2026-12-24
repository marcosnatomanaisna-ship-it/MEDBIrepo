import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft, Bold, Italic, Underline, List, ListOrdered, AlignLeft,
  AlignCenter, AlignRight, Undo2, Redo2, Download, Save, Printer,
  Type, FileText, AlignJustify, Link2, ImagePlus, Table2
} from 'lucide-react'
import Page, { emptySetup, type PageSetup } from './Page'

type Props = {
  dark: boolean
  documentId: string
  onBack: () => void
  onSaved?: (id: string, title: string, hasContent: boolean) => void
}

type StoredDocument = {
  title: string
  content: string
  setup?: PageSetup
}

// Fontes livres com as mesmas medidas das do Word (o Android não traz Arial, Calibri, etc.).
const FONTS = [['Arimo', 'Arial', 'Arial'], ['Carlito', 'Calibri', 'Calibri'], ['Tinos', 'Times New Roman', 'Times New Roman'], ['Gelasio', 'Georgia', 'Georgia'], ['Cousine', 'Courier New', 'Courier New']]

const getDocumentKey = (id: string) => `medbi-docz-document-${id}`

// Aplica tipo ou tamanho de letra. Sem texto selecionado, aplica ao parágrafo onde está o cursor.
function applyFont(editor: HTMLElement, prop: 'fontFamily' | 'fontSize', value: string) {
  let selection = window.getSelection()!
  if (!selection.rangeCount || !editor.contains(selection.anchorNode)) return

  if (selection.isCollapsed) {
    const find = () => {
      const node = selection.anchorNode!
      const el = node instanceof HTMLElement ? node : node.parentElement!
      const block = el.closest<HTMLElement>('p,div,h1,h2,h3,li,td')
      return block && block !== editor && editor.contains(block) ? block : null
    }
    let block = find()
    if (!block) {
      document.execCommand('formatBlock', false, 'p')
      selection = window.getSelection()!
      block = find()
    }
    if (!block) {
      block = document.createElement('p')
      block.innerHTML = '<br>'
      editor.appendChild(block)
      selection.collapse(block, 0)
    }
    block.style[prop] = value
    block.querySelectorAll<HTMLElement>('*').forEach((el) => {
      el.style[prop] = ''
      el.removeAttribute(prop === 'fontSize' ? 'size' : 'face')
    })
    return
  }

  // Marca a seleção com um tamanho provisório e troca a marca pelo estilo pretendido.
  document.execCommand('styleWithCSS', false, 'false')
  const bySize = prop === 'fontSize'
  document.execCommand(bySize ? 'fontSize' : 'fontName', false, bySize ? '7' : 'medbi-mark')
  const spans = Array.from(editor.querySelectorAll(bySize ? 'font[size="7"]' : 'font[face="medbi-mark"]')).map((font) => {
    const span = document.createElement('span')
    const face = font.getAttribute('face')
    const color = font.getAttribute('color')
    span.style.cssText = (font as HTMLElement).style.cssText
    const size = font.getAttribute('size')
    if (face && bySize) span.style.fontFamily = face
    if (size && !bySize) span.style.fontSize = ['8pt', '10pt', '12pt', '14pt', '18pt', '24pt', '36pt'][Number(size) - 1]
    if (color) span.style.color = color
    span.append(...Array.from(font.childNodes))
    span.querySelectorAll<HTMLElement>('*').forEach((el) => {
      el.style[prop] = ''
      el.removeAttribute(prop === 'fontSize' ? 'size' : 'face')
    })
    span.style[prop] = value
    font.replaceWith(span)
    return span
  })
  if (spans.length) {
    const range = document.createRange()
    range.setStartBefore(spans[0])
    range.setEndAfter(spans[spans.length - 1])
    selection.removeAllRanges()
    selection.addRange(range)
  }
}

export default function Writer({ dark, documentId, onBack, onSaved }: Props) {
  const editorRef = useRef<HTMLDivElement>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [title, setTitle] = useState('Documento sem título')
  const [saved, setSaved] = useState(true)
  const [failed, setFailed] = useState(false)
  const [count, setCount] = useState({ words: 0, chars: 0 })
  const titleRef = useRef(title)
  const [setup, setSetup] = useState<PageSetup>(emptySetup)
  const setupRef = useRef(setup)
  const [zoom, setZoom] = useState(1)
  const [font, setFont] = useState({ family: 'Carlito', size: '12' })
  const dirty = useRef(false)
  const range = useRef<Range | null>(null)
  const flushRef = useRef(() => {})
  const [tab, setTab] = useState('Formatar')
  const [active, setActive] = useState<string[]>([])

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
    setupRef.current = stored?.setup || emptySetup
    setSetup(setupRef.current)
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
        localStorage.setItem(getDocumentKey(documentId), JSON.stringify({ title: name, content: editor.innerHTML, setup: setupRef.current }))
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

  function changeSetup(change: Partial<PageSetup>) {
    setupRef.current = { ...setupRef.current, ...change }
    setSetup(setupRef.current)
    scheduleSave()
  }

  // A primeira linha tem de ficar num parágrafo para a paginação a poder mover.
  function handleInput() {
    if (editorRef.current?.firstChild?.nodeType === Node.TEXT_NODE) document.execCommand('formatBlock', false, 'p')
    scheduleSave()
  }

  useEffect(() => {
    const flush = () => flushRef.current()
    const remember = () => {
      const selection = window.getSelection()
      if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
        range.current = selection.getRangeAt(0).cloneRange()
        refreshActive()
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
    if (name === 'fontName') applyFont(editorRef.current!, 'fontFamily', value!)
    else if (name === 'fontSize') applyFont(editorRef.current!, 'fontSize', `${value}pt`)
    else document.execCommand(name, false, value)
    const now = window.getSelection()
    if (now?.rangeCount) range.current = now.getRangeAt(0).cloneRange()
    refreshActive()
    scheduleSave()
  }

  function refreshActive() {
    const node = window.getSelection()?.anchorNode
    const el = node instanceof Element ? node : node?.parentElement
    if (el) {
      const style = getComputedStyle(el)
      setFont({
        family: style.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
        size: String(Math.round(parseFloat(style.fontSize) * 0.75)),
      })
    }
    setActive(['bold', 'italic', 'underline', 'strikeThrough', 'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'insertUnorderedList', 'insertOrderedList']
      .filter((name) => document.queryCommandState(name)))
  }

  const tool = (name: string, label: string, icon: ReactNode) => (
    <button title={label} aria-label={label} aria-pressed={active.includes(name)} onClick={() => command(name)}>{icon}</button>
  )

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
    const body = FONTS.reduce((html, [font, , word]) => html.split(`face="${font}"`).join(`face="${word}"`), editorRef.current?.innerHTML || '')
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

      <div className="ribbon" onMouseDown={(e) => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }}>
        <div className="ribbon-tabs">
          {['Formatar', 'Parágrafo', 'Inserir'].map((name) => <button key={name} className={tab === name ? 'on' : ''} onClick={() => setTab(name)}>{name}</button>)}
          <button title="Desfazer" onClick={() => command('undo')}><Undo2 size={18} /></button>
          <button title="Refazer" onClick={() => command('redo')}><Redo2 size={18} /></button>
        </div>
        {tab === 'Formatar' && <>
          <div className="ribbon-row">
            {tool('bold', 'Negrito', <Bold size={19} />)}
            {tool('italic', 'Itálico', <Italic size={19} />)}
            {tool('underline', 'Sublinhado', <Underline size={19} />)}
            {tool('strikeThrough', 'Rasurado', <s>S</s>)}
            <label title="Cor da letra">Cor<input type="color" defaultValue="#c00000" onChange={(e) => command('foreColor', e.target.value)} /></label>
            <label title="Realce">Realce<input type="color" defaultValue="#ffff00" onChange={(e) => command('hiliteColor', e.target.value)} /></label>
          </div>
          <div className="ribbon-row">
            <select aria-label="Tipo de letra" value={FONTS.some(([f]) => f === font.family) ? font.family : ''} onChange={(e) => command('fontName', e.target.value)}>
              <option value="" disabled>Tipo de letra</option>
              {FONTS.map(([font, label]) => <option key={font} value={font}>{label}</option>)}
            </select>
            <select aria-label="Tamanho da letra" value={font.size} onChange={(e) => command('fontSize', e.target.value)}>
              <option value="" disabled>Tamanho</option>
              {['8', '9', '10', '11', '12', '14', '16', '18', '20', '24', '28', '36', '48', '72'].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
            <select aria-label="Estilo do texto" value="" onChange={(e) => command('formatBlock', e.target.value)}>
              <option value="" disabled>Estilo</option>
              <option value="p">Normal</option><option value="h1">Título 1</option><option value="h2">Título 2</option><option value="h3">Título 3</option>
            </select>
          </div>
        </>}
        {tab === 'Parágrafo' && <div className="ribbon-row">
          {tool('justifyLeft', 'Alinhar à esquerda', <AlignLeft size={19} />)}
          {tool('justifyCenter', 'Centrar', <AlignCenter size={19} />)}
          {tool('justifyRight', 'Alinhar à direita', <AlignRight size={19} />)}
          {tool('justifyFull', 'Justificar', <AlignJustify size={19} />)}
          {tool('insertUnorderedList', 'Lista', <List size={19} />)}
          {tool('insertOrderedList', 'Lista numerada', <ListOrdered size={19} />)}
          <button title="Diminuir avanço" onClick={() => command('outdent')}>⇤</button>
          <button title="Aumentar avanço" onClick={() => command('indent')}>⇥</button>
        </div>}
        {tab === 'Inserir' && <div className="ribbon-row">
          <input aria-label="Cabeçalho" placeholder="Cabeçalho" value={setup.header} onChange={(e) => changeSetup({ header: e.target.value })} />
          <input aria-label="Rodapé" placeholder="Rodapé" value={setup.footer} onChange={(e) => changeSetup({ footer: e.target.value })} />
          <select aria-label="Numeração de páginas" value={setup.number} onChange={(e) => changeSetup({ number: e.target.value as PageSetup['number'] })}>
            <option value="none">Sem números</option><option value="center">Número ao centro</option><option value="right">Número à direita</option>
          </select>
        </div>}
        {tab === 'Inserir' && <div className="ribbon-row">
          <label title="Imagem"><ImagePlus size={19} /> Imagem<input type="file" accept="image/*" hidden onChange={(e) => { insertImage(e.target.files?.[0]); e.target.value = '' }} /></label>
          <button onClick={insertTable}><Table2 size={19} /> Tabela</button>
          <button onClick={insertLink}><Link2 size={19} /> Ligação</button>
          <button onClick={() => window.print()}><Printer size={19} /> Imprimir</button>
        </div>}
      </div>

      <main className="writer-workspace">
        <Page setup={setup} zoom={zoom}>
          <div
            ref={editorRef}
            className="writer-editor"
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-label="Área de edição do documento"
            aria-multiline="true"
            onInput={handleInput}
          />
        </Page>
      </main>

      <footer className="writer-status">
        <span><Type size={14} /> {count.words} palavras, {count.chars} caracteres</span>
        <span>{failed ? 'Erro ao guardar: armazenamento cheio ou indisponível' : saved ? 'Guardado neste dispositivo' : 'A guardar automaticamente…'}</span>
        <span className="zoom">
          <button aria-label="Reduzir" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>−</button>
          {Math.round(zoom * 100)}%
          <button aria-label="Ampliar" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>+</button>
        </span>
      </footer>
    </div>
  )
}
