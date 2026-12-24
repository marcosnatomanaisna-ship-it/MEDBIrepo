// Impressão com cabeçalho, rodapé e números de página.
import type { PageSetup, Zone } from './Page'

const H = 1123, STEP = H + 24, M = 96

// Recria cada folha como aparece no ecrã. Só é visível na impressão.
export function buildPrint(editor: HTMLElement, setup: PageSetup) {
  document.querySelector('.print-root')?.remove()
  const root = document.createElement('div')
  root.className = 'print-root sheet'
  const pages: HTMLElement[] = []
  const add = (parent: HTMLElement, className: string, text = '') => {
    const el = document.createElement('div')
    el.className = className
    el.textContent = text
    parent.appendChild(el)
    return el
  }
  const page = (i: number) => {
    while (pages.length <= i) {
      const sheet = add(root, 'print-page')
      const paper = add(sheet, 'sheet-page')
      for (const name of ['header', 'footer'] as Zone[]) {
        const z = setup[name]
        const el = add(paper, name === 'header' ? 'sheet-head' : 'sheet-foot', z.text)
        Object.assign(el.style, { textAlign: z.align, fontFamily: z.font, fontSize: `${z.size}pt`, fontWeight: z.bold ? '700' : '400', fontStyle: z.italic ? 'italic' : 'normal' })
      }
      if (setup.number !== 'none') add(paper, `sheet-number at-${setup.numberAt}`, String(pages.length + 1)).style.textAlign = setup.number
      pages.push(add(sheet, 'writer-editor'))
    }
    return pages[i]
  }
  page(0)
  Array.from(editor.children).forEach((child) => {
    const el = child as HTMLElement
    const i = Math.floor(el.offsetTop / STEP)
    const copy = el.cloneNode(true) as HTMLElement
    Object.assign(copy.style, { position: 'absolute', margin: '0', top: `${el.offsetTop - i * STEP}px`, left: `${el.offsetLeft}px`, width: `${el.offsetWidth}px` })
    page(i).appendChild(copy)
  })
  document.body.appendChild(root)
}
