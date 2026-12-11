/* MEDBI Docz MVP — client-side prototype. Never embed a shared API key in public code. */
(() => {
  const $ = id => document.getElementById(id);
  let selectedFormat = "pptx", uploadedFiles = [], generated = null, generatedBlob = null;
  const apiKeyStore = "medbi_docz_key_session";
  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  if (window.mermaid) mermaid.initialize({startOnLoad:false,theme:"dark"});

  function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
  function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
  function setBusy(b){$("generateBtn").disabled=b;$("generateBtn").innerHTML=b?"◌ Preparando documento… <span class='arrow'>···</span>":"✦ Generar documento <span class='arrow'>→</span>"}

  $("apiSettings").onclick=()=>$("settingsDialog").showModal();
  $("saveKey").onclick=e=>{e.preventDefault();const k=$("apiKey").value.trim();if(!k){toast("Introduce una API Key válida.");return}sessionStorage.setItem(apiKeyStore,k);$("settingsDialog").close();toast("Clave guardada en esta sesión.")};
  $("newProject").onclick=()=>{ $("prompt").value="";uploadedFiles=[];renderFiles();$("resultPanel").classList.add("hidden");generated=null;generatedBlob=null;toast("Nuevo proyecto listo.")};
  $("clearPrompt").onclick=()=>{$("prompt").value="";uploadedFiles=[];renderFiles()};
  document.querySelectorAll(".format-card").forEach(b=>b.onclick=()=>{document.querySelectorAll(".format-card").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");selectedFormat=b.dataset.format});
  document.querySelectorAll(".nav-item").forEach(b=>b.onclick=()=>showView(b.dataset.view));
  function showView(view){$("createView").classList.toggle("hidden",view!=="create");$("historyView").classList.toggle("hidden",view!=="history");$("pageTitle").textContent=view==="create"?"¿Qué vamos a crear hoy?":"Tus proyectos";if(view==="history")renderHistory()}
  $("fileInput").addEventListener("change",async e=>{for(const file of e.target.files){try{const text=await extractFile(file);uploadedFiles.push({name:file.name,text:text.slice(0,30000)});toast("Archivo añadido: "+file.name)}catch(err){toast("No se pudo leer "+file.name+": "+err.message)}}renderFiles();e.target.value=""});
  async function extractFile(file){
    const ext=file.name.split(".").pop().toLowerCase();
    if(ext==="txt"||ext==="md"||ext==="csv")return await file.text();
    if(ext==="docx"){const ab=await file.arrayBuffer();const r=await mammoth.extractRawText({arrayBuffer:ab});return r.value}
    if(ext==="pdf"){const ab=await file.arrayBuffer();const pdf=await pdfjsLib.getDocument({data:ab}).promise;let out="";for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const content=await page.getTextContent();out+=content.items.map(x=>x.str).join(" ")+"\n"}return out||"[PDF sin texto extraíble. Puede requerir OCR.]"}
    throw new Error("Formato aún no compatible");
  }
  function renderFiles(){$("fileList").innerHTML=uploadedFiles.map(f=>`<span class="file-chip">▤ ${escapeHtml(f.name)}</span>`).join("");$("fileNames").textContent=uploadedFiles.length?uploadedFiles.length+" archivo(s) adjunto(s)":"PDF, DOCX, TXT, MD o CSV"}
  $("generateBtn").onclick=generate;
  async function generate(){
    const prompt=$("prompt").value.trim();if(!prompt&&!uploadedFiles.length){toast("Escribe una instrucción o adjunta un archivo.");return}
    const key=sessionStorage.getItem(apiKeyStore);if(!key){$("settingsDialog").showModal();toast("Primero configura tu API Key.");return}
    setBusy(true);
    try{
      const model=$("modelSelect").value;
      const source=uploadedFiles.map(f=>`\n\n--- ARCHIVO: ${f.name} ---\n${f.text}`).join("");
      const schema=selectedFormat==="pptx"
        ? `Devuelve JSON válido con: {"title":"...","subtitle":"...","theme":"navy|light|teal|violet","slides":[{"title":"...","layout":"title|content|split|stat|process|quote","bullets":["..."],"notes":"...","visual":"descripción concreta de imagen/diagrama","takeaway":"idea clave opcional","stats":[{"value":"...","label":"..."}],"steps":["..."]}]}. Crea entre 5 y 15 diapositivas. Alterna layouts cuando aporte claridad. No inventes estadísticas; usa stats solo si existen en la fuente.`
        : selectedFormat==="xlsx"
        ? `Devuelve JSON válido con: {"title":"...","sheets":[{"name":"...","headers":["..."],"rows":[["..."]]}]}. Incluye datos tabulares coherentes.`
        : `Devuelve JSON válido con: {"title":"...","subtitle":"...","sections":[{"heading":"...","paragraphs":["..."],"bullets":["..."]}]}. Estructura el documento con secciones claras.`;
      const system=`Eres MEDBI Docz, un experto en creación de documentos profesionales. Interpreta la instrucción, utiliza el contenido de los archivos como fuente prioritaria, no inventes datos ni referencias. Responde ÚNICAMENTE JSON válido, sin markdown ni explicaciones externas. ${schema}`;
      const res=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json","HTTP-Referer":location.origin,"X-Title":"MEDBI Docz"},body:JSON.stringify({model,messages:[{role:"system",content:system},{role:"user",content:`INSTRUCCIÓN:\n${prompt||"Crea un documento claro y bien estructurado a partir del archivo."}\n\nCONTENIDO ADJUNTO:\n${source.slice(0,45000)}`}],temperature:.4})});
      const data=await res.json();if(!res.ok)throw new Error(data.error?.message||"Error de OpenRouter ("+res.status+")");
      let raw=data.choices?.[0]?.message?.content;if(!raw)throw new Error("El modelo no devolvió contenido.");
      raw=raw.replace(/^```(?:json)?/i,"").replace(/```$/,"").trim();
      const parsed=JSON.parse(raw);
      generated=parsed;generatedBlob=await buildFile(parsed,selectedFormat);
      showPreview(parsed,selectedFormat);$("resultPanel").classList.remove("hidden");$("resultSummary").textContent=`${parsed.title||"Documento"} · ${selectedFormat.toUpperCase()} · generado con ${model}`;
      saveHistory({title:parsed.title||"Proyecto sin título",format:selectedFormat,created:new Date().toISOString(),data:parsed});
      toast("Documento generado correctamente.");
      $("resultPanel").scrollIntoView({behavior:"smooth",block:"start"});
    }catch(err){console.error(err);toast(err.message||"No se pudo generar el documento.");}
    finally{setBusy(false)}
  }

  async function buildFile(data,format){
    if(format==="pptx"){
      const pptx=new pptxgen();pptx.layout="LAYOUT_WIDE";pptx.author="MEDBI Docz";pptx.subject="Presentación generada con IA";pptx.title=data.title||"MEDBI Docz";
      const themes={navy:{bg:"101C32",accent:"79A8FF",ink:"19345A",soft:"EAF0FA",muted:"9FB4D1"},light:{bg:"F4F7FC",accent:"426FCE",ink:"172B4A",soft:"E8EEF8",muted:"70819A"},teal:{bg:"102B31",accent:"55D6C0",ink:"174D50",soft:"E5F4F1",muted:"A5C9C5"},violet:{bg:"211D3B",accent:"B3A0FF",ink:"33285E",soft:"F0EDFA",muted:"B9B0D8"}};
      const c=themes[data.theme]||themes.navy;
      pptx.theme={headFontFace:"Aptos Display",bodyFontFace:"Aptos",lang:"es-ES"};
      const W=13.333,H=7.5;
      (data.slides||[]).forEach((s,i)=>{
        const slide=pptx.addSlide();const first=i===0||s.layout==="title";const layout=s.layout||"content";
        slide.background={color:first?c.bg:"F7F9FD"};
        slide.addShape(pptx.ShapeType.rect,{x:0,y:0,w:.16,h:H,fill:{color:c.accent},line:{color:c.accent}});
        if(first){
          slide.addShape(pptx.ShapeType.ellipse,{x:9.5,y:-1.5,w:5,h:5,fill:{color:c.accent,transparency:82},line:{color:c.accent,transparency:100}});
          slide.addText("MEDBI DOCZ  /  AI DOCUMENT STUDIO",{x:.8,y:.65,w:6,h:.25,fontSize:9,bold:true,charSpacing:2,color:c.muted,margin:0});
          slide.addText(s.title||data.title||"Presentación",{x:.8,y:2.0,w:10.8,h:1.55,fontFace:"Aptos Display",fontSize:34,bold:true,color:"FFFFFF",breakLine:false,fit:"shrink",margin:0});
          slide.addShape(pptx.ShapeType.line,{x:.82,y:3.85,w:1.2,h:0,line:{color:c.accent,width:3}});
          slide.addText(data.subtitle||s.takeaway||"Una presentación clara, visual y estructurada.",{x:.82,y:4.15,w:9.8,h:.8,fontSize:17,color:"D4E0F2",breakLine:false,fit:"shrink",margin:0});
          slide.addText("PREPARADO CON MEDBI DOCZ",{x:.82,y:6.85,w:5,h:.22,fontSize:8,color:c.muted,charSpacing:1.5,margin:0});
          return;
        }
        slide.addText(String(i+1).padStart(2,"0"),{x:.65,y:.42,w:.5,h:.25,fontSize:9,bold:true,color:c.accent,margin:0});
        slide.addText(s.title||"Punto principal",{x:1.2,y:.38,w:11.3,h:.65,fontFace:"Aptos Display",fontSize:25,bold:true,color:c.ink,fit:"shrink",margin:0});
        slide.addShape(pptx.ShapeType.line,{x:1.2,y:1.16,w:10.9,h:0,line:{color:"DCE4F0",width:1}});
        const bullets=(s.bullets||[]).slice(0,6);
        if(layout==="stat" && (s.stats||[]).length){
          const stats=s.stats.slice(0,4), cardW=10.8/stats.length;
          stats.forEach((st,j)=>{const x=1.2+j*cardW;slide.addShape(pptx.ShapeType.roundRect,{x,y:2.0,w:cardW-.18,h:2.2,rectRadius:.12,fill:{color:"FFFFFF"},line:{color:"E0E7F1",width:1},radius:.12});slide.addText(String(st.value||""),{x:x+.18,y:2.48,w:cardW-.54,h:.65,fontSize:27,bold:true,color:c.accent,align:"center",fit:"shrink",margin:0});slide.addText(String(st.label||""),{x:x+.18,y:3.28,w:cardW-.54,h:.55,fontSize:11,color:"52647D",align:"center",fit:"shrink",margin:0})});
          if(bullets.length)slide.addText(bullets.join("\n"),{x:1.35,y:4.65,w:10.5,h:1.3,fontSize:15,color:"34465E",breakLine:false,bullet:{indent:16},paraSpaceAfterPt:8,fit:"shrink"});
        } else if(layout==="process" && (s.steps||[]).length){
          const steps=s.steps.slice(0,5), gap=.18, cardW=(10.8-gap*(steps.length-1))/steps.length;
          steps.forEach((st,j)=>{const x=1.2+j*(cardW+gap);slide.addShape(pptx.ShapeType.roundRect,{x,y:2.2,w:cardW,h:2.05,rectRadius:.1,fill:{color:j%2===0?"FFFFFF":c.soft},line:{color:"DDE5F0",width:1}});slide.addText(String(j+1).padStart(2,"0"),{x:x+.16,y:2.42,w:cardW-.32,h:.3,fontSize:12,bold:true,color:c.accent,margin:0});slide.addText(String(st),{x:x+.16,y:2.95,w:cardW-.32,h:.95,fontSize:14,bold:true,color:c.ink,fit:"shrink",valign:"mid",margin:0});if(j<steps.length-1)slide.addText("→",{x:x+cardW-.02,y:3.0,w:.28,h:.3,fontSize:17,color:c.accent,margin:0})});
          if(bullets.length)slide.addText(bullets.slice(0,2).join("\n"),{x:1.35,y:4.85,w:10.5,h:1.0,fontSize:14,color:"34465E",breakLine:false,fit:"shrink",margin:0});
        } else if(layout==="quote"){
          slide.addShape(pptx.ShapeType.roundRect,{x:1.35,y:1.9,w:10.6,h:3.5,rectRadius:.12,fill:{color:c.bg},line:{color:c.bg}});
          slide.addText("“",{x:1.75,y:2.05,w:.8,h:.9,fontSize:58,color:c.accent,bold:true,margin:0});
          slide.addText(bullets[0]||s.takeaway||s.title,{x:2.25,y:2.65,w:8.8,h:1.7,fontSize:23,bold:true,color:"FFFFFF",align:"center",valign:"mid",fit:"shrink",margin:.05});
          if(bullets[1])slide.addText(bullets[1],{x:2.2,y:4.55,w:8.9,h:.45,fontSize:12,color:"C8D5E8",align:"center",fit:"shrink",margin:0});
        } else {
          const split=layout==="split"||s.visual;
          const leftW=split?6.1:10.6;
          if(bullets.length)slide.addText(bullets.map(t=>({text:String(t),options:{bullet:{indent:17},breakLine:true}})),{x:1.35,y:1.65,w:leftW,h:4.7,fontSize:17,color:"34465E",paraSpaceAfterPt:13,breakLine:false,margin:.06,fit:"shrink",valign:"mid"});
          if(split){
            slide.addShape(pptx.ShapeType.roundRect,{x:8.0,y:1.75,w:3.9,h:3.95,rectRadius:.12,fill:{color:c.soft},line:{color:"E0E7F1",width:1}});
            slide.addShape(pptx.ShapeType.ellipse,{x:9.15,y:2.35,w:1.5,h:1.5,fill:{color:c.accent,transparency:12},line:{color:c.accent,transparency:100}});
            slide.addText("✦",{x:9.15,y:2.63,w:1.5,h:.6,fontSize:32,bold:true,color:"FFFFFF",align:"center",margin:0});
            slide.addText(s.visual||"IDEA VISUAL",{x:8.35,y:4.25,w:3.2,h:.85,fontSize:12,bold:true,color:c.ink,align:"center",valign:"mid",fit:"shrink",margin:.05});
          }
        }
        if(s.takeaway){slide.addShape(pptx.ShapeType.roundRect,{x:1.2,y:6.35,w:10.9,h:.48,rectRadius:.08,fill:{color:c.soft},line:{color:c.soft}});slide.addText("IDEA CLAVE  ·  "+s.takeaway,{x:1.42,y:6.48,w:10.4,h:.2,fontSize:9,bold:true,color:c.ink,fit:"shrink",margin:0})}
        slide.addText("MEDBI DOCZ",{x:10.8,y:7.13,w:1.3,h:.16,fontSize:7,color:"8291A6",align:"right",charSpacing:1,margin:0});
      });
      return await pptx.write({outputType:"blob"});
    }
    if(format==="docx"){
      const {Document,Packer,Paragraph,TextRun,HeadingLevel}=docx;const children=[new Paragraph({text:data.title||"Documento",heading:HeadingLevel.TITLE})];if(data.subtitle)children.push(new Paragraph({text:data.subtitle,style:"Subtitle"}));
      (data.sections||[]).forEach(sec=>{children.push(new Paragraph({text:sec.heading||"",heading:HeadingLevel.HEADING_1}));(sec.paragraphs||[]).forEach(p=>children.push(new Paragraph({children:[new TextRun(String(p))]})));(sec.bullets||[]).forEach(b=>children.push(new Paragraph({text:String(b),bullet:{indent:360}})))});
      const doc=new Document({sections:[{properties:{},children}]});return await Packer.toBlob(doc);
    }
    if(format==="xlsx"){
      const wb=new ExcelJS.Workbook();wb.creator="MEDBI Docz";(data.sheets||[]).forEach((s,i)=>{const ws=wb.addWorksheet((s.name||"Hoja "+(i+1)).slice(0,31));const headers=s.headers||[];if(headers.length){const row=ws.addRow(headers);row.font={bold:true,color:{argb:"FFFFFFFF"}};row.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF243B63"}}} (s.rows||[]).forEach(r=>ws.addRow(r));ws.columns=headers.map((h,j)=>({width:Math.min(35,Math.max(14,String(h).length+5))}));ws.views=[{state:"frozen",ySplit:1}]});return new Blob([await wb.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    }
    const {jsPDF}=window.jspdf;const pdf=new jsPDF({unit:"mm",format:"a4"});let y=22;const pageW=180;pdf.setFont("helvetica","bold");pdf.setFontSize(20);pdf.text(data.title||"Documento",15,y);y+=10;if(data.subtitle){pdf.setFont("helvetica","italic");pdf.setFontSize(11);pdf.text(pdf.splitTextToSize(data.subtitle,pageW),15,y);y+=12}
    (data.sections||[]).forEach(sec=>{if(y>265){pdf.addPage();y=20}pdf.setFont("helvetica","bold");pdf.setFontSize(14);pdf.text(pdf.splitTextToSize(sec.heading||"",pageW),15,y);y+=8;pdf.setFont("helvetica","normal");pdf.setFontSize(10);for(const p of sec.paragraphs||[]){const lines=pdf.splitTextToSize(String(p),pageW);if(y+lines.length*5>280){pdf.addPage();y=20}pdf.text(lines,15,y);y+=lines.length*5+3}for(const b of sec.bullets||[]){const lines=pdf.splitTextToSize("• "+String(b),pageW);if(y+lines.length*5>280){pdf.addPage();y=20}pdf.text(lines,17,y);y+=lines.length*5+2}y+=4});
    return pdf.output("blob");
  }
  function showPreview(data,format){
    let html=`<h3>${escapeHtml(data.title||"Documento")}</h3>`;
    if(format==="pptx"){html+=(data.slides||[]).map((s,i)=>`<div class="slide-preview"><small>DIAPOSITIVA ${i+1}</small><h4>${escapeHtml(s.title)}</h4><ul>${(s.bullets||[]).map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul>${s.visual?`<small>Visual sugerido: ${escapeHtml(s.visual)}</small>`:""}</div>`).join("")}
    else if(format==="xlsx"){html+=(data.sheets||[]).map(s=>`<h4>${escapeHtml(s.name)}</h4><p>${(s.headers||[]).map(escapeHtml).join(" · ")}</p><small>${(s.rows||[]).length} filas de datos</small>`).join("")}
    else{html+=(data.sections||[]).map(s=>`<h4>${escapeHtml(s.heading)}</h4>${(s.paragraphs||[]).map(p=>`<p>${escapeHtml(p)}</p>`).join("")}<ul>${(s.bullets||[]).map(b=>`<li>${escapeHtml(b)}</li>`).join("")}</ul>`).join("")}
    $("preview").innerHTML=html;
  }
  $("downloadBtn").onclick=()=>{if(!generatedBlob)return;const ext=selectedFormat;const url=URL.createObjectURL(generatedBlob);const a=document.createElement("a");a.href=url;a.download=(generated?.title||"medbi-docz").replace(/[^\w\-]+/g,"_")+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  function saveHistory(item){let arr=JSON.parse(localStorage.getItem("medbi_docz_history")||"[]");arr.unshift(item);localStorage.setItem("medbi_docz_history",JSON.stringify(arr.slice(0,30)))}
  function renderHistory(){const arr=JSON.parse(localStorage.getItem("medbi_docz_history")||"[]");$("historyList").innerHTML=arr.length?arr.map((x,i)=>`<div class="history-item"><div><b>${escapeHtml(x.title)}</b><small>${x.format.toUpperCase()} · ${new Date(x.created).toLocaleString()}</small></div><button data-open="${i}">Ver contenido</button></div>`).join(""):"<p class='muted'>Todavía no hay proyectos guardados en este navegador.</p>";$("historyList").querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>{const x=arr[Number(b.dataset.open)];selectedFormat=x.format;generated=x.data;showView("create");showPreview(x.data,x.format);$("resultPanel").classList.remove("hidden");generatedBlob=null;$("resultSummary").textContent="Proyecto recuperado. Para descargarlo, vuelve a generarlo."})}
  $("clearHistory").onclick=()=>{localStorage.removeItem("medbi_docz_history");renderHistory();toast("Historial local borrado.")};
})();