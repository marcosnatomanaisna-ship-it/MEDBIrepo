// Histórico próprio para desfazer e refazer: o do navegador ignora alterações feitas diretamente nas tabelas.
type Caret = { path: number[]; offset: number } | null
type Entry = { html: string; caret: Caret }

const isText = (n: Node) => n.nodeType === Node.TEXT_NODE
// Filhos tal como ficam depois de reler o HTML: textos seguidos juntam-se e os vazios desaparecem.
function groups(node: Node) {
  const list: Node[][] = []
  node.childNodes.forEach((child) => {
    if (isText(child) && !child.textContent) return
    const last = list[list.length - 1]
    if (isText(child) && last && isText(last[0])) last.push(child)
    else list.push([child])
  })
  return list
}

function readCaret(root: HTMLElement): Caret {
  const selection = window.getSelection()
  let node = selection?.anchorNode
  if (!selection || !node || !root.contains(node)) return null
  let offset = selection.anchorOffset
  if (!isText(node)) {
    const before = Array.from(node.childNodes).slice(0, offset)
    offset = groups(node).filter((g) => before.includes(g[0] as ChildNode)).length
  }
  const path: number[] = []
  while (node !== root) {
    const parent: Node = node.parentNode!
    const list = groups(parent)
    const index = list.findIndex((g) => g.includes(node as ChildNode))
    if (index < 0) return null
    if (isText(node) && !path.length) {
      for (const part of list[index]) {
        if (part === node) break
        offset += part.textContent!.length
      }
    }
    path.unshift(index)
    node = parent
  }
  return { path, offset }
}

function writeCaret(root: HTMLElement, caret: Caret) {
  if (!caret) return
  let node: Node | undefined = root
  for (const index of caret.path) node = node?.childNodes[index]
  if (!node) return
  const max = isText(node) ? node.textContent!.length : node.childNodes.length
  window.getSelection()?.collapse(node, Math.min(caret.offset, max))
}

export function createHistory() {
  let entries: Entry[] = []
  let index = 0
  return {
    reset(root: HTMLElement) {
      entries = [{ html: root.innerHTML, caret: null }]
      index = 0
    },
    record(root: HTMLElement) {
      const entry = { html: root.innerHTML, caret: readCaret(root) }
      if (entries[index]?.html === entry.html) {
        if (entry.caret) entries[index] = entry
        return
      }
      entries = [...entries.slice(0, index + 1), entry]
      // Limita a memória usada por documentos com imagens.
      let size = entries.reduce((total, e) => total + e.html.length, 0)
      while (entries.length > 2 && (entries.length > 100 || size > 20_000_000)) size -= entries.shift()!.html.length
      index = entries.length - 1
    },
    move(root: HTMLElement, step: -1 | 1) {
      const entry = entries[index + step]
      if (!entry) return false
      index += step
      root.innerHTML = entry.html
      root.focus()
      writeCaret(root, entry.caret)
      return true
    },
  }
}
