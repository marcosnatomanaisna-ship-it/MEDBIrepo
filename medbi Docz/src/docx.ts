// Gera um .docx verdadeiro (OOXML) a partir do editor, sem bibliotecas externas.
import type { PageSetup, Zone } from './Page'

const WORD_FONT: Record<string, string> = { Arimo: 'Arial', Carlito: 'Calibri', Tinos: 'Times New Roman', Gelasio: 'Georgia', Cousine: 'Courier New' }
const esc = (t: string) => t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'

type Deco = { u?: boolean; s?: boolean; bg?: string }
type Part = { name: string; data: Uint8Array }

const hex = (color: string) => {
  const c = color.match(/[\d.]+/g)?.map(Number)
  if (!c || c[3] === 0) return ''
  return c.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')
}

function runProps(font: string, pt: number, bold: boolean, italic: boolean, color = '', deco: Deco = {}) {
  const name = font.split(',')[0].replace(/["']/g, '').trim()
  const f = esc(WORD_FONT[name] || name)
  return `<w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}${deco.s ? '<w:strike/>' : ''}${color && color !== '000000' ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${Math.round(pt * 2)}"/>${deco.u ? '<w:u w:val="single"/>' : ''}${deco.bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${deco.bg}"/>` : ''}</w:rPr>`
}

export function buildDocx(editor: HTMLElement, setup: PageSetup): Blob {
  const enc = new TextEncoder()
  const media: Part[] = []
  const rels: string[] = []
  const nums: string[] = []
  const addRel = (type: string, target: string, external = false) => {
    const id = `rId${rels.length + 1}`
    rels.push(`<Relationship Id="${id}" Type="${REL}${type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ''}/>`)
    return id
  }
  addRel('styles', 'styles.xml')
  addRel('numbering', 'numbering.xml')
  const headerId = addRel('header', 'header1.xml')
  const footerId = addRel('footer', 'footer1.xml')

  function image(img: HTMLImageElement) {
    const match = img.src.match(/^data:image\/(png|jpeg|gif);base64,(.+)$/)
    if (!match) return ''
    const n = media.length + 1
    const file = `image${n}.${match[1]}`
    media.push({ name: `word/media/${file}`, data: Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0)) })
    const id = addRel('image', `media/${file}`)
    const width = Math.min(img.offsetWidth || img.naturalWidth || 400, 602)
    const ratio = img.offsetWidth ? img.offsetHeight / img.offsetWidth : img.naturalHeight / img.naturalWidth || 0.75
    const size = `cx="${Math.round(width * 9525)}" cy="${Math.round(width * ratio * 9525)}"`
    return `<w:r><w:drawing><wp:inline><wp:extent ${size}/><wp:docPr id="${n}" name="${file}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${file}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  }

  function inline(node: Node, deco: Deco): string {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || '').replace(/[\n\t ]+/g, ' ')
      if (!text) return ''
      const s = getComputedStyle(node.parentElement!)
      return `<w:r>${runProps(s.fontFamily, parseFloat(s.fontSize) * 0.75, Number(s.fontWeight) >= 600, s.fontStyle === 'italic', hex(s.color), deco)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`
    }
    if (!(node instanceof HTMLElement)) return ''
    if (node.tagName === 'IMG') return image(node as HTMLImageElement)
    if (node.tagName === 'BR') return node.nextSibling ? '<w:r><w:br/></w:r>' : ''
    const s = getComputedStyle(node)
    const next = {
      u: deco.u || s.textDecorationLine.includes('underline'),
      s: deco.s || s.textDecorationLine.includes('line-through'),
      bg: hex(s.backgroundColor) || deco.bg,
    }
    const inner = Array.from(node.childNodes, (child) => inline(child, next)).join('')
    const href = node.getAttribute('href')
    return node.tagName === 'A' && href ? `<w:hyperlink r:id="${addRel('hyperlink', href, true)}">${inner}</w:hyperlink>` : inner
  }

  function paragraph(el: HTMLElement, runs: string, extra = '', indent = 0) {
    const align = getComputedStyle(el).textAlign
    const jc = align === 'center' ? 'center' : align === 'right' || align === 'end' ? 'right' : align === 'justify' ? 'both' : ''
    const heading = el.tagName.match(/^H([1-3])$/)?.[1]
    return `<w:p><w:pPr>${heading ? `<w:pStyle w:val="Heading${heading}"/>` : ''}${extra}${indent ? `<w:ind w:left="${indent * 600}"/>` : ''}${jc ? `<w:jc w:val="${jc}"/>` : ''}</w:pPr>${runs}</w:p>`
  }

  const isBlock = (n: Node) => n instanceof HTMLElement && /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|BLOCKQUOTE)$/.test(n.tagName)

  // Percorre os blocos; o texto solto entre eles é reunido num parágrafo.
  function blocks(parent: HTMLElement, indent = 0, list?: { id: number; level: number }): string {
    let out = '', runs = '', first = true
    const flush = () => {
      if (!runs) return
      const numbered = list && first ? `<w:numPr><w:ilvl w:val="${list.level}"/><w:numId w:val="${list.id}"/></w:numPr>` : ''
      out += paragraph(parent, runs, numbered, indent)
      runs = ''
      first = false
    }
    parent.childNodes.forEach((node) => {
      if (!isBlock(node)) {
        runs += inline(node, {})
        return
      }
      flush()
      const el = node as HTMLElement
      if (el.tagName === 'TABLE') out += table(el as HTMLTableElement)
      else if (el.tagName === 'UL' || el.tagName === 'OL') {
        nums.push(el.tagName)
        const id = nums.length
        const level = list ? Math.min(list.level + 1, 8) : 0
        Array.from(el.children).forEach((child) => {
          if (child.tagName === 'LI') out += blocks(child as HTMLElement, 0, { id, level }) || paragraph(el, '', `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${id}"/></w:numPr>`)
          else out += blocks(el, indent, { id, level })
        })
      } else if (el.tagName === 'LI') out += blocks(el, indent, list)
      else {
        const inside = blocks(el, indent + (el.tagName === 'BLOCKQUOTE' ? 1 : 0), list)
        out += inside || paragraph(el, '', '', indent)
      }
    })
    flush()
    return out
  }

  function table(el: HTMLTableElement) {
    const columns = Math.max(...Array.from(el.rows, (r) => r.cells.length), 1)
    const width = Math.floor(9030 / columns)
    const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => `<w:${side} w:val="single" w:sz="4" w:color="999999"/>`).join('')
    const rows = Array.from(el.rows, (row) => `<w:tr>${Array.from(row.cells, (cell) => {
      let content = blocks(cell)
      if (!content.endsWith('</w:p>')) content += '<w:p/>'
      return `<w:tc><w:tcPr><w:tcW w:w="${width * cell.colSpan}" w:type="dxa"/>${cell.colSpan > 1 ? `<w:gridSpan w:val="${cell.colSpan}"/>` : ''}</w:tcPr>${content}</w:tc>`
    }).join('')}</w:tr>`).join('')
    return `<w:tbl><w:tblPr><w:tblW w:w="${width * columns}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(columns)}</w:tblGrid>${rows}</w:tbl>`
  }

  function zone(name: Zone) {
    const z = setup[name]
    const props = runProps(z.font, z.size, z.bold, z.italic)
    const p = (align: string, runs: string) => `<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="${align}"/></w:pPr>${runs}</w:p>`
    const text = p(z.align, z.text ? `<w:r>${props}<w:t xml:space="preserve">${esc(z.text)}</w:t></w:r>` : '')
    const number = setup.number !== 'none' && setup.numberAt === name ? p(setup.number, `<w:fldSimple w:instr="PAGE"><w:r>${props}<w:t>1</w:t></w:r></w:fldSimple>`) : ''
    const tag = name === 'header' ? 'hdr' : 'ftr'
    return `${XML}<w:${tag} ${NS}>${name === 'header' ? number + text : text + number}</w:${tag}>`
  }

  let body = blocks(editor)
  if (!body.endsWith('</w:p>')) body += '<w:p/>'
  const document = `${XML}<w:document ${NS}><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="${headerId}"/><w:footerReference w:type="default" r:id="${footerId}"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`
  const styles = `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${[1, 2, 3].map((n) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:pPr><w:keepNext/><w:outlineLvl w:val="${n - 1}"/></w:pPr></w:style>`).join('')}</w:styles>`
  const levels = (ordered: boolean) => Array.from({ length: 9 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? 'decimal' : 'bullet'}"/><w:lvlText w:val="${ordered ? `%${i + 1}.` : '•'}"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`).join('')
  const numbering = `${XML}<w:numbering ${NS}>${nums.map((tag, i) => `<w:abstractNum w:abstractNumId="${i}">${levels(tag === 'OL')}</w:abstractNum>`).join('')}${nums.map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i}"/></w:num>`).join('')}</w:numbering>`

  const override = (file: string, type: string) => `<Override PartName="/word/${file}.xml" ContentType="${TYPE}${type}+xml"/>`
  const text = (name: string, value: string) => ({ name, data: enc.encode(value) })
  return zip([
    text('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Default Extension="gif" ContentType="image/gif"/>${override('document', 'document.main')}${override('styles', 'styles')}${override('numbering', 'numbering')}${override('header1', 'header')}${override('footer1', 'footer')}</Types>`),
    text('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/></Relationships>`),
    text('word/document.xml', document),
    text('word/_rels/document.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`),
    text('word/styles.xml', styles),
    text('word/numbering.xml', numbering),
    text('word/header1.xml', zone('header')),
    text('word/footer1.xml', zone('footer')),
    ...media,
  ])
}

// ZIP sem compressão: é o suficiente para um .docx.
function zip(parts: Part[]) {
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
    return n >>> 0
  })
  const files: Uint8Array[] = [], index: Uint8Array[] = []
  let offset = 0
  const record = (size: number, fields: [number, number, number][]) => {
    const view = new DataView(new ArrayBuffer(size))
    fields.forEach(([at, bytes, value]) => (bytes === 4 ? view.setUint32(at, value, true) : view.setUint16(at, value, true)))
    return new Uint8Array(view.buffer)
  }
  for (const { name, data } of parts) {
    const label = new TextEncoder().encode(name)
    const crc = (data.reduce((c, b) => table[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0
    const local = record(30, [[0, 4, 0x04034b50], [4, 2, 20], [12, 2, 33], [14, 4, crc], [18, 4, data.length], [22, 4, data.length], [26, 2, label.length]])
    index.push(record(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [14, 2, 33], [16, 4, crc], [20, 4, data.length], [24, 4, data.length], [28, 2, label.length], [42, 4, offset]]), label)
    files.push(local, label, data)
    offset += 30 + label.length + data.length
  }
  const size = index.reduce((total, p) => total + p.length, 0)
  const end = record(22, [[0, 4, 0x06054b50], [8, 2, parts.length], [10, 2, parts.length], [12, 4, size], [16, 4, offset]])
  return new Blob([...files, ...index, end] as BlobPart[], { type: `${TYPE}document` })
}
