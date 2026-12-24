import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'

export type Zone = 'header' | 'footer'
export type Align = 'left' | 'center' | 'right'
export type ZoneStyle = { text: string; align: Align; font: string; size: number; bold: boolean; italic: boolean }
export type PageSetup = { header: ZoneStyle; footer: ZoneStyle; number: 'none' | Align; numberAt: Zone }
const blank: ZoneStyle = { text: '', align: 'left', font: 'Carlito', size: 11, bold: false, italic: false }
export const emptySetup: PageSetup = { header: blank, footer: blank, number: 'none', numberAt: 'footer' }

// Aceita também os documentos guardados com o formato antigo (só texto).
export function readSetup(old: any): PageSetup {
  const zone = (z: any): ZoneStyle => (typeof z === 'string' ? { ...blank, text: z } : { ...blank, ...z })
  return { ...emptySetup, ...old, header: zone(old?.header), footer: zone(old?.footer) }
}

// A4 a 96 ppp, margens de 2,54 cm.
const W = 794, H = 1123, M = 96, GAP = 24
const AREA = H - 2 * M, STEP = H + GAP

type Props = {
  setup: PageSetup; zoom: number; children: ReactNode; editing: Zone | null
  onEdit: (zone: Zone | null) => void; onText: (zone: Zone, text: string) => void
}

export default function Page({ setup, zoom, children, editing, onEdit, onText }: Props) {
  const lastTap = useRef(0)
  const current = useRef(0)
  const box = useRef<HTMLDivElement>(null)
  const rules = useRef<HTMLStyleElement>(null)
  const [fit, setFit] = useState(1)
  const [pages, setPages] = useState(1)

  useEffect(() => {
    const editor = box.current!.querySelector<HTMLElement>('.writer-editor')!
    let frame = 0
    // Empurra para a folha seguinte o bloco que ultrapassa a margem, sem alterar o HTML guardado.
    const paginate = () => {
      const style = rules.current!
      style.textContent = ''
      let css = '', last = 0
      Array.from(editor.children).forEach((child, i) => {
        const el = child as HTMLElement
        let page = Math.floor(el.offsetTop / STEP)
        const crosses = el.offsetTop + el.offsetHeight > page * STEP + AREA
        if (crosses && (el.offsetHeight <= AREA || el.offsetTop >= page * STEP + AREA)) {
          page += 1
          let margin = page * STEP - el.offsetTop
          const rule = () => `.writer-editor > :nth-child(${i + 1}){margin-top:${margin}px !important}`
          style.textContent = css + rule()
          margin += page * STEP - el.offsetTop
          css += rule()
          style.textContent = css
        }
        last = Math.max(last, el.offsetTop + el.offsetHeight)
      })
      setPages(Math.max(1, Math.floor(Math.max(0, last - 1) / STEP) + 1))
    }
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paginate) }
    const changes = new MutationObserver(later)
    changes.observe(editor, { childList: true, subtree: true, characterData: true, attributes: true })
    editor.addEventListener('load', later, true)
    document.fonts.ready.then(later)
    document.fonts.addEventListener('loadingdone', later)
    const size = new ResizeObserver(([entry]) => setFit(Math.min(1, entry.contentRect.width / W)))
    size.observe(box.current!)
    later()
    return () => {
      cancelAnimationFrame(frame)
      changes.disconnect()
      size.disconnect()
      editor.removeEventListener('load', later, true)
      document.fonts.removeEventListener('loadingdone', later)
    }
  }, [])

  const scale = fit * zoom
  const height = pages * STEP - GAP

  // Dois toques: na margem de cima edita o cabeçalho, na de baixo o rodapé, no meio volta ao texto.
  function tap(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('input, button')) return
    const double = event.timeStamp - lastTap.current < 400
    lastTap.current = event.timeStamp
    if (!double) return
    const y = (event.clientY - event.currentTarget.getBoundingClientRect().top) / scale
    current.current = Math.floor(y / STEP)
    const inside = y % STEP
    onEdit(inside < M ? 'header' : inside > H - M ? 'footer' : null)
  }

  const zone = (name: Zone, i: number) => {
    const z = setup[name]
    const style = { textAlign: z.align, fontFamily: z.font, fontSize: `${z.size}pt`, fontWeight: z.bold ? 700 : 400, fontStyle: z.italic ? 'italic' : 'normal' }
    if (editing === name && i === Math.min(current.current, pages - 1)) return (
      <input className={`sheet-${name === 'header' ? 'head' : 'foot'} zone-input`} style={style} autoFocus value={z.text}
        aria-label={name === 'header' ? 'Cabeçalho' : 'Rodapé'}
        placeholder={name === 'header' ? 'Escreva o cabeçalho' : 'Escreva o rodapé'}
        onChange={(e) => onText(name, e.target.value)} />
    )
    return <div className={`sheet-${name === 'header' ? 'head' : 'foot'}`} style={style}>{z.text}</div>
  }

  return (
    <div ref={box} className="sheet-box">
      <style ref={rules} media="screen" />
      <div className="sheet-size" style={{ width: W * scale, height: height * scale }}>
        <div className={editing ? 'sheet editing' : 'sheet'} style={{ height, transform: `scale(${scale})` }} onPointerUp={tap}>
          {Array.from({ length: pages }, (_, i) => (
            <div className="sheet-page" key={i} style={{ top: i * STEP }}>
              <i /><i /><i /><i />
              {zone('header', i)}
              {zone('footer', i)}
              {setup.number !== 'none' && <div className={`sheet-number at-${setup.numberAt}`} style={{ textAlign: setup.number }}>{i + 1}</div>}
            </div>
          ))}
          {children}
        </div>
      </div>
    </div>
  )
}
