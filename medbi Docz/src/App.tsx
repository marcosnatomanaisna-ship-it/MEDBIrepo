import { useState } from 'react'
import Writer from './Writer'
import {
  FileText, Presentation, Table2, File, Search, Plus, Menu,
  Moon, Sun, MoreHorizontal, Clock3, Folder, Cloud, ArrowUpRight,
  Sparkles, Settings, LayoutGrid
} from 'lucide-react'

type DocType = 'Documento' | 'Apresentação' | 'Folha de cálculo' | 'PDF'

const types: { name: DocType; description: string; icon: typeof FileText; color: string }[] = [
  { name: 'Documento', description: 'Escreva e edite textos', icon: FileText, color: 'bg-slate-100 text-slate-800' },
  { name: 'Apresentação', description: 'Crie apresentações', icon: Presentation, color: 'bg-slate-100 text-slate-800' },
  { name: 'Folha de cálculo', description: 'Organize dados e cálculos', icon: Table2, color: 'bg-slate-100 text-slate-800' },
  { name: 'PDF', description: 'Leia e organize PDFs', icon: File, color: 'bg-slate-100 text-slate-800' },
]

type DocFile = { id: string; title: string; type: DocType; edited: string }

function createUniqueId(type: DocType) {
  const randomPart = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
  return `${type === 'Documento' ? 'doc' : 'file'}-${randomPart}`
}

export default function App() {
  const [dark, setDark] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [search, setSearch] = useState('')
  const [files, setFiles] = useState<DocFile[]>(() => {
    try {
      const current = localStorage.getItem('medbi-docz-files-v2')
      const previous = localStorage.getItem('medbi-docz-files-v1')
      const source = current || previous || '[]'
      const parsed = JSON.parse(source) as Array<{ id?: string; title: string; type: DocType; edited: string }>
      const migrated = parsed.map((file, index) => ({
        ...file,
        id: file.id || `legacy-${index}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      }))

      // Importa o conteúdo antigo apenas uma vez, para o documento legado mais antigo.
      const migrationFlag = 'medbi-docz-legacy-content-migrated-v1'
      if (!localStorage.getItem(migrationFlag)) {
        const oldContent = localStorage.getItem('medbi-writer-content')
        const oldTitle = localStorage.getItem('medbi-writer-title')
        const documentFiles = migrated.filter((file) => file.type === 'Documento')
        const oldestDocument = documentFiles[documentFiles.length - 1]

        if (
          oldestDocument &&
          oldContent !== null &&
          !localStorage.getItem(`medbi-docz-document-${oldestDocument.id}`)
        ) {
          localStorage.setItem(
            `medbi-docz-document-${oldestDocument.id}`,
            JSON.stringify({
              title: oldTitle || oldestDocument.title || 'Documento sem título',
              content: oldContent
            })
          )
        }
        localStorage.setItem(migrationFlag, 'true')
      }

      // Retira das listas os documentos antigos que ficaram vazios.
      const kept = migrated.filter((file) => {
        if (file.type !== 'Documento') return true
        const raw = localStorage.getItem(`medbi-docz-document-${file.id}`)
        if (!raw) return true
        try {
          const body = new DOMParser().parseFromString(JSON.parse(raw).content || '', 'text/html').body
          return !!body.textContent?.replace(/[\s\u200B]/g, '') || !!body.querySelector('img, table')
        } catch {
          return true
        }
      })

      localStorage.setItem('medbi-docz-files-v2', JSON.stringify(kept))
      localStorage.setItem('medbi-docz-files-v1', JSON.stringify(kept))
      return kept
    } catch {
      return []
    }
  })
  const [notice, setNotice] = useState('')
  const [writerDocId, setWriterDocId] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<'inicio' | 'recentes' | 'ficheiros'>('inicio')

  function handleWriterSaved(id: string, title: string, hasContent: boolean) {
    setFiles((current) => {
      const others = current.filter((file) => file.id !== id)
      const next: DocFile[] = hasContent
        ? [{ id, title, type: 'Documento', edited: 'Agora mesmo' }, ...others]
        : others
      try {
        localStorage.setItem('medbi-docz-files-v2', JSON.stringify(next))
        localStorage.setItem('medbi-docz-files-v1', JSON.stringify(next))
      } catch {
        // O documento continua editável mesmo se o armazenamento estiver indisponível.
      }
      return next
    })
  }

  function navigate(view: 'inicio' | 'recentes' | 'ficheiros') {
    setActiveView(view)
    setMobileMenu(false)
  }

  function createFile(type: DocType) {
    const title =
      type === 'Documento' ? 'Documento sem título' :
      type === 'Apresentação' ? 'Apresentação sem título' :
      type === 'Folha de cálculo' ? 'Folha de cálculo sem título' : 'PDF'

    const id = createUniqueId(type)
    const newFile: DocFile = { id, title, type, edited: 'Agora mesmo' }

    // O documento só entra nas listas depois de ter conteúdo.
    if (type === 'Documento') {
      setWriterDocId(id)
      return
    }

    setFiles((current) => {
      const next = [newFile, ...current]
      try {
        localStorage.setItem('medbi-docz-files-v2', JSON.stringify(next))
        localStorage.setItem('medbi-docz-files-v1', JSON.stringify(next))
      } catch {
        // Mantém a sessão atual; o aviso é apresentado abaixo se necessário.
      }
      return next
    })

    setNotice(`${type}: o módulo será desenvolvido numa próxima etapa.`)
    window.setTimeout(() => setNotice(''), 4500)
  }

  const filteredFiles = files.filter((file) =>
    file.title.toLowerCase().includes(search.toLowerCase())
  )

  if (writerDocId) {
    return (
      <Writer
        key={writerDocId}
        dark={dark}
        documentId={writerDocId}
        onBack={() => setWriterDocId(null)}
        onSaved={handleWriterSaved}
      />
    )
  }

  return (
    <div className={dark ? 'app dark' : 'app'}>
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">M</div>
          <div><strong>MEDBI <span>Docz</span></strong><small>ESPAÇO DE TRABALHO</small></div>
        </div>
        <button className={activeView === 'inicio' ? 'side-active' : 'side-link'} onClick={() => navigate('inicio')}><LayoutGrid size={18} /> Início</button>
        <button className={activeView === 'recentes' ? 'side-active' : 'side-link'} onClick={() => navigate('recentes')}><Clock3 size={18} /> Recentes</button>
        <button className={activeView === 'ficheiros' ? 'side-active' : 'side-link'} onClick={() => navigate('ficheiros')}><Folder size={18} /> Os meus ficheiros</button>
        <div className="side-divider" />
        <div className="side-label">ÁREA DE TRABALHO</div>
        <div className="storage-card">
          <div className="storage-icon"><Cloud size={18} /></div>
          <div><b>Armazenamento</b><small>Ligação a configurar</small></div>
        </div>
        <div className="sidebar-bottom">
          <button className="side-link"><Settings size={18} /> Definições</button>
          <div className="profile"><div className="avatar">M</div><div><b>MEDBI Workspace</b><small>Conta de demonstração</small></div><MoreHorizontal size={18} /></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="icon-button mobile-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Abrir menu"><Menu size={20} /></button>
          <div className="breadcrumb">Espaço de trabalho <span>/</span> <b>{activeView === 'inicio' ? 'Início' : activeView === 'recentes' ? 'Recentes' : 'Os meus ficheiros'}</b></div>
          <div className="top-actions">
            <div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar ficheiros..." /></div>
            <button className="icon-button" onClick={() => setDark(!dark)} aria-label="Alternar tema">{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div className="top-avatar">M</div>
          </div>
        </header>

        <div className="content">
          {activeView !== 'inicio' && (
            <section className="section">
              <div className="section-heading">
                <div>
                  <h2>{activeView === 'recentes' ? 'Recentes' : 'Os meus ficheiros'}</h2>
                  <p>{activeView === 'recentes' ? 'Documentos utilizados recentemente.' : 'Todos os ficheiros guardados neste dispositivo.'}</p>
                </div>
              </div>
              <div className="file-list">
                {filteredFiles.length ? filteredFiles.map((file) => {
                  const Icon = types.find((type) => type.name === file.type)?.icon ?? FileText
                  return (
                    <button className="file-row" key={file.id} onClick={() => {
                      if (file.type === 'Documento') setWriterDocId(file.id)
                      else {
                        setNotice(`${file.type}: este módulo ainda está em desenvolvimento.`)
                        window.setTimeout(() => setNotice(''), 4500)
                      }
                      setMobileMenu(false)
                    }}>
                      <div className="file-row-icon"><Icon size={19} /></div>
                      <div className="file-info"><b>{file.title}</b><small>{file.type} · {file.edited}</small></div>
                    </button>
                  )
                }) : <div className="empty-state">Ainda não existem ficheiros guardados.</div>}
              </div>
            </section>
          )}

          {activeView === 'inicio' && (
            <section className="welcome">
              <div>
                <div className="eyebrow"><Sparkles size={14} /> PRODUTIVIDADE, COM IDENTIDADE</div>
                <h1>O seu trabalho.<br /><span>Um só espaço.</span></h1>
                <p>Crie documentos, apresentações e folhas de cálculo num espaço simples e organizado.</p>
              </div>
              <div className="welcome-art" aria-hidden="true">
                <div className="art-sheet"><div /><div /><div /><div /></div>
                <div className="art-sheet art-sheet-back"><div /><div /><div /></div>
                <div className="art-dot" />
              </div>
            </section>
          )}

          {activeView === 'inicio' && (
            <section className="section">
              <div className="section-heading"><div><h2>Criar novo</h2><p>Comece com um ficheiro em branco.</p></div></div>
              <div className="create-grid">
                {types.map(({ name, description, icon: Icon, color }) => (
                  <button className="create-card" key={name} onClick={() => createFile(name)}>
                    <div className={`file-icon ${color}`}><Icon size={21} /></div>
                    <div className="create-copy"><b>{name}</b><small>{description}</small></div>
                    <Plus className="create-plus" size={18} />
                  </button>
                ))}
              </div>
            </section>
          )}

          {activeView === 'inicio' && (
            <section className="section recent-section">
              <div className="section-heading recent-heading">
                <div><h2>Recentes</h2><p>Continue de onde ficou.</p></div>
                <button className="text-button" onClick={() => navigate('recentes')}>Ver todos <ArrowUpRight size={15} /></button>
              </div>
              <div className="file-list">
                {filteredFiles.length ? filteredFiles.map((file) => {
                  const Icon = types.find((type) => type.name === file.type)?.icon ?? FileText
                  return (
                    <button className="file-row" key={file.id} onClick={() => {
                      if (file.type === 'Documento') setWriterDocId(file.id)
                      else {
                        setNotice(`${file.type}: este módulo ainda está em desenvolvimento.`)
                        window.setTimeout(() => setNotice(''), 4500)
                      }
                    }}>
                      <div className="file-row-icon"><Icon size={19} /></div>
                      <div className="file-info"><b>{file.title}</b><small>{file.type} · {file.edited}</small></div>
                    </button>
                  )
                }) : <div className="empty-state">Não foram encontrados ficheiros.</div>}
              </div>
            </section>
          )}

          {notice && <div className="notice">{notice}</div>}
          <footer>MEDBI Docz <span>·</span> A sua produtividade, num só lugar.</footer>
        </div>
      </main>
    </div>
  )
}
