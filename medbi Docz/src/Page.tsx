import { useEffect, useRef, useState, type ReactNode } from 'react'

export type PageSetup = { header: string; footer: string; number: 'none' | 'center' | 'right' }
export const emptySetup: PageSetup = { header: '', footer: '', number: 'none' }

// A4 a 96 ppp, margens de 2,54 cm.
const W = 794, H = 1123, M = 96, GAP = 24
const AREA = H - 2 * M, STEP = H + GAP

export default function Page({ setup, zoom, children }: { setup: PageSetup; zoom: number; children: ReactNode }) {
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

  return (
    <div ref={box} className="sheet-box">
      <style ref={rules} media="screen" />
      <div className="sheet-size" style={{ width: W * scale, height: height * scale }}>
        <div className="sheet" style={{ height, transform: `scale(${scale})` }}>
          {Array.from({ length: pages }, (_, i) => (
            <div className="sheet-page" key={i} style={{ top: i * STEP }} aria-hidden="true">
              <i /><i /><i /><i />
              <div className="sheet-head">{setup.header}</div>
              <div className="sheet-foot">{setup.footer}</div>
              {setup.number !== 'none' && <div className="sheet-number" style={{ textAlign: setup.number }}>{i + 1}</div>}
            </div>
          ))}
          {children}
        </div>
      </div>
    </div>
  )
}
