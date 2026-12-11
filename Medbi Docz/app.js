/* MEDBI Docz MVP — client-side prototype. Never embed a shared API key in public code. */
(() => {
  const $ = id => document.getElementById(id);
  let selectedFormat = "docx", uploadedFiles = [], generated = null, generatedBlob = null;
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
        : `Devuelve JSON válido para un documento profesional con esta estructura: {"title":"...","subtitle":"...","author":"...","date":"...","abstract":"...","keywords":["..."],"design":{"palette":"ocean|forest|indigo|plum|terracotta|slate|teal|sand","cover":"clinical|editorial|modern|minimal|report"},"sections":[{"heading":"...","level":1,"paragraphs":["..."],"bullets":["..."],"numbered":["..."],"callout":"...","table":{"headers":["..."],"rows":[["..."]]}}],"references":["..."]}. Reglas: desarrolla el contenido con profundidad adecuada a la petición; usa títulos jerárquicos y párrafos completos; utiliza listas solo cuando mejoren la lectura; incluye tablas únicamente cuando aporten valor; añade recuadros de idea clave cuando proceda; no inventes fuentes, autores, DOI, estadísticas ni citas. Si se proporciona una fuente, respeta su contenido y distingue claramente cualquier dato no disponible. Para PDF y Word, prioriza estructura editorial clara.`;
      const docStyle=$("docStyleSelect")?.value||"auto";
      const styleGuide=selectedFormat==="docx"||selectedFormat==="pdf"?` Estilo editorial solicitado: ${docStyle}. Si es automático, elige una paleta y una composición de portada adecuadas al tema, público y propósito; evita repetir siempre la misma combinación. Paletas permitidas: ocean, forest, indigo, plum, terracotta, slate, teal, sand. Portadas permitidas: clinical, editorial, modern, minimal, report. Devuelve esa elección en design. Si el usuario elige un estilo fijo, respeta su intención visual. Para académico/médico usa jerarquía formal y terminología precisa; para informes, síntesis ejecutiva y recomendaciones cuando proceda; para profesional, lenguaje claro; para minimalista, limpieza sin perder contenido.`:"";
      const system=`Eres MEDBI Docz, un editor y redactor profesional. Antes de responder, planifica la estructura y revisa mentalmente el documento completo. Evita repeticiones: no repitas definiciones, argumentos, ejemplos, listas ni párrafos entre secciones; cada sección debe aportar información nueva. No uses frases de relleno ni reformules la misma idea para alargar el texto. Conserva todos los datos relevantes de los archivos adjuntos, respeta su sentido y no inventes datos, autores, DOI, estadísticas ni referencias. Si falta información, indícalo con honestidad. Ajusta la extensión a la petición y entrega un documento coherente, completo, claro y sin redundancias. Responde ÚNICAMENTE JSON válido, sin markdown ni explicaciones externas. ${schema}${styleGuide}`;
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

  function resolveDocumentDesign(data){
    const palettes={
      ocean:{navy:"183153",accent:"3569A8",pale:"EAF1F8",ink:"263445",muted:"64748B",rgb:{navy:[24,49,83],accent:[53,105,168],pale:[234,241,248],ink:[38,52,69],muted:[100,116,139]}},
      forest:{navy:"183B36",accent:"27806F",pale:"E8F4F0",ink:"293A37",muted:"647A75",rgb:{navy:[24,59,54],accent:[39,128,111],pale:[232,244,240],ink:[41,58,55],muted:[100,122,117]}},
      indigo:{navy:"252D45",accent:"6C63C7",pale:"F0EEFA",ink:"303448",muted:"70758A",rgb:{navy:[37,45,69],accent:[108,99,199],pale:[240,238,250],ink:[48,52,72],muted:[112,117,138]}},
      plum:{navy:"422A4F",accent:"9866A8",pale:"F4ECF6",ink:"3C3342",muted:"817487",rgb:{navy:[66,42,79],accent:[152,102,168],pale:[244,236,246],ink:[60,51,66],muted:[129,116,135]}},
      terracotta:{navy:"633D32",accent:"C47758",pale:"F8EEE8",ink:"493831",muted:"8B766C",rgb:{navy:[99,61,50],accent:[196,119,88],pale:[248,238,232],ink:[73,56,49],muted:[139,118,108]}},
      slate:{navy:"303943",accent:"718096",pale:"EEF1F4",ink:"343D46",muted:"78828C",rgb:{navy:[48,57,67],accent:[113,128,150],pale:[238,241,244],ink:[52,61,70],muted:[120,130,140]}},
      teal:{navy:"17434A",accent:"3196A0",pale:"E8F5F5",ink:"294247",muted:"6A8589",rgb:{navy:[23,67,74],accent:[49,150,160],pale:[232,245,245],ink:[41,66,71],muted:[106,133,137]}},
      sand:{navy:"554A35",accent:"A58A54",pale:"F5F1E7",ink:"403B31",muted:"827A68",rgb:{navy:[85,74,53],accent:[165,138,84],pale:[245,241,231],ink:[64,59,49],muted:[130,122,104]}}
    };
    const requested=$("docStyleSelect")?.value||"auto";
    const text=[data.title,data.subtitle,data.abstract,...(data.sections||[]).map(x=>x.heading)].join(" ").toLowerCase();
    let palette=data.design?.palette;
    let cover=data.design?.cover;
    if(requested!=="auto"){
      const fixed={academic:["ocean","clinical"],report:["forest","report"],professional:["indigo","modern"],minimal:["slate","minimal"]}[requested]||["ocean","editorial"];
      palette=fixed[0];cover=fixed[1];
    }else{
      if(!palettes[palette]){
        if(/medic|salud|cardio|anatom|fisiolog|hospital|cl[ií]nic|farmac|biolog|ciencia/.test(text)){palette="ocean";cover="clinical"}
        else if(/empresa|negocio|finanz|econom|gesti[oó]n|proyecto|auditor|mercado/.test(text)){palette="forest";cover="report"}
        else if(/educaci[oó]n|historia|literatura|filosof|cultura|investigaci[oó]n/.test(text)){palette="plum";cover="editorial"}
        else if(/tecnolog|software|inform[aá]tica|datos|ingenier|digital/.test(text)){palette="indigo";cover="modern"}
        else if(/arte|dise[nñ]o|marketing|comunicaci[oó]n|creativ/.test(text)){palette="terracotta";cover="modern"}
        else if(/ley|jur[ií]dic|derecho|pol[ií]tica|administraci[oó]n p[uú]blica/.test(text)){palette="slate";cover="editorial"}
        else {let hash=0;for(const ch of String(data.title||"MEDBI"))hash=(hash*31+ch.charCodeAt(0))>>>0;const keys=["teal","sand","ocean","plum","forest","indigo"];palette=keys[hash%keys.length];cover=["editorial","modern","minimal","report"][hash%4]}
      }
      if(!["clinical","editorial","modern","minimal","report"].includes(cover))cover=palette==="ocean"?"clinical":palette==="forest"?"report":"editorial";
    }
    if(!palettes[palette])palette="ocean";
    return {palette:palettes[palette],paletteName:palette,cover:cover||"editorial"};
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
      const {Document,Packer,Paragraph,TextRun,HeadingLevel,AlignmentType,Header,Footer,Table,TableRow,TableCell,WidthType,BorderStyle,ShadingType}=docx;
      const design=resolveDocumentDesign(data), chosen=design.palette;
      const navy=chosen.navy,blue=chosen.accent,pale=chosen.pale,ink=chosen.ink,muted=chosen.muted;
      const children=[];
      const addP=(text,opts={})=>children.push(new Paragraph({children:[new TextRun({text:String(text??""),font:"Aptos",size:22,color:ink})],spacing:{after:150,line:300},...opts}));
      const addHeading=(text,level=1)=>children.push(new Paragraph({text:String(text||"Sección"),heading:level===2?HeadingLevel.HEADING_2:level===3?HeadingLevel.HEADING_3:HeadingLevel.HEADING_1,keepNext:true,spacing:{before:level===1?360:220,after:130},border:level===1?{bottom:{style:BorderStyle.SINGLE,size:5,color:"D7E2EF",space:5}}:undefined}));
      // Adaptive cover: composition changes with the document subject and selected palette.
      const coverAlign=design.cover==="clinical"||design.cover==="report"||design.cover==="editorial"?AlignmentType.LEFT:AlignmentType.CENTER;
      const coverBefore=design.cover==="minimal"?900:design.cover==="modern"?1250:design.cover==="clinical"?1050:1350;
      children.push(new Paragraph({alignment:coverAlign,spacing:{before:coverBefore,after:500},children:[new TextRun({text:"MEDBI DOCZ  /  DOCUMENT STUDIO",bold:true,font:"Aptos",size:17,color:blue,characterSpacing:30})]}));
      children.push(new Paragraph({alignment:coverAlign,spacing:{before:300,after:220},keepNext:true,shading:design.cover==="modern"?{type:ShadingType.CLEAR,fill:pale}:undefined,indent:design.cover==="modern"?{left:160,right:160}:undefined,children:[new TextRun({text:String(data.title||"Documento"),bold:true,font:"Aptos Display",size:design.cover==="minimal"?36:40,color:navy})]}));
      if(data.subtitle)children.push(new Paragraph({alignment:coverAlign,spacing:{after:600},children:[new TextRun({text:String(data.subtitle),font:"Aptos",size:24,color:muted,italics:true})]}));
      children.push(new Paragraph({alignment:coverAlign,text:"",border:{bottom:{style:BorderStyle.SINGLE,size:design.cover==="minimal"?8:18,color:blue,space:1}},spacing:{before:180,after:450}}));
      if(data.author)children.push(new Paragraph({alignment:coverAlign,spacing:{after:110},children:[new TextRun({text:"Preparado por: "+String(data.author),font:"Aptos",size:20,color:ink})]}));
      if(data.date)children.push(new Paragraph({alignment:coverAlign,spacing:{after:110},children:[new TextRun({text:String(data.date),font:"Aptos",size:19,color:muted})]}));
      if(Array.isArray(data.keywords)&&data.keywords.length)children.push(new Paragraph({alignment:coverAlign,spacing:{before:220},children:[new TextRun({text:"Palabras clave: "+data.keywords.join(" · "),font:"Aptos",size:17,color:muted})]}));
      children.push(new Paragraph({text:"",pageBreakBefore:true}));
      // Optional introductory metadata / executive summary
      if(data.abstract){addHeading("Resumen",1);addP(data.abstract)}
      (data.sections||[]).forEach(sec=>{
        addHeading(sec.heading||"Sección",Math.min(3,Math.max(1,Number(sec.level)||1)));
        (sec.paragraphs||[]).forEach(p=>addP(p));
        if(sec.callout){children.push(new Paragraph({children:[new TextRun({text:"IDEA CLAVE  ",bold:true,color:blue,font:"Aptos",size:20}),new TextRun({text:String(sec.callout),font:"Aptos",size:20,color:navy})],shading:{type:ShadingType.CLEAR,fill:pale},border:{left:{style:BorderStyle.SINGLE,size:20,color:blue,space:9}},indent:{left:160,right:120},spacing:{before:150,after:190},keepLines:true}))}
        (sec.bullets||[]).forEach(b=>children.push(new Paragraph({text:String(b),bullet:{indent:360},indent:{left:360,hanging:180},spacing:{after:90,line:280},keepLines:true})));
        (sec.numbered||[]).forEach((b,i)=>children.push(new Paragraph({text:String(b),numbering:{reference:"medbi-numbering",level:0},spacing:{after:90,line:280},keepLines:true})));
        if(sec.table&&Array.isArray(sec.table.headers)&&sec.table.headers.length){
          const borders={top:{style:BorderStyle.SINGLE,size:4,color:"D8E1EC"},bottom:{style:BorderStyle.SINGLE,size:4,color:"D8E1EC"},left:{style:BorderStyle.SINGLE,size:4,color:"D8E1EC"},right:{style:BorderStyle.SINGLE,size:4,color:"D8E1EC"}};
          const cell=(value,header=false)=>new TableCell({width:{size:100/Math.max(1,sec.table.headers.length),type:WidthType.PERCENTAGE},shading:header?{type:ShadingType.CLEAR,fill:navy}:undefined,borders,children:[new Paragraph({children:[new TextRun({text:String(value??""),bold:header,font:"Aptos",size:header?19:18,color:header?"FFFFFF":ink})],spacing:{before:60,after:60}})]});
          const rows=[new TableRow({children:sec.table.headers.map(h=>cell(h,true)),tableHeader:true}),...(sec.table.rows||[]).map(r=>new TableRow({children:sec.table.headers.map((_,i)=>cell(r[i]??""))}))];
          children.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},columnWidths:sec.table.headers.map(()=>Math.floor(9000/sec.table.headers.length)),rows,layout:"fixed"}));
          children.push(new Paragraph({text:"",spacing:{after:120}}));
        }
      });
      if(Array.isArray(data.references)&&data.references.length){addHeading("Referencias",1);data.references.forEach((r,i)=>addP(`${i+1}. ${r}`))}
      const header=new Header({children:[new Paragraph({children:[new TextRun({text:"MEDBI DOCZ",bold:true,font:"Aptos",size:16,color:blue}),new TextRun({text:"  ·  Documento generado",font:"Aptos",size:16,color:muted})],border:{bottom:{style:BorderStyle.SINGLE,size:4,color:"D7E2EF",space:5}},spacing:{after:80}})]});
      const footer=new Footer({children:[new Paragraph({children:[new TextRun({text:"BY MEDBI",font:"Aptos",size:10,color:"C7CDD5",italics:true})],alignment:AlignmentType.LEFT,spacing:{before:40,after:0}})]});
      const document=new Document({creator:"MEDBI Docz",title:String(data.title||"Documento"),description:String(data.subtitle||"Documento generado con MEDBI Docz"),styles:{default:{document:{run:{font:"Aptos",size:22,color:ink},paragraph:{spacing:{after:150,line:300}}},heading1:{run:{font:"Aptos Display",size:30,bold:true,color:navy},paragraph:{spacing:{before:360,after:140,keepNext:true}}},heading2:{run:{font:"Aptos Display",size:26,bold:true,color:blue}},heading3:{run:{font:"Aptos",size:23,bold:true,color:navy}}}},numbering:{config:[{reference:"medbi-numbering",levels:[{level:0,format:"decimal",text:"%1.",alignment:AlignmentType.LEFT,style:{paragraph:{indent:{left:360,hanging:180}}}}]}]},sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1440,right:1440,bottom:1440,left:1440,header:650,footer:650}}},headers:{default:header},footers:{default:footer},children}]});
      return await Packer.toBlob(document);
    }
    if(format==="xlsx"){
      const wb=new ExcelJS.Workbook();wb.creator="MEDBI Docz";(data.sheets||[]).forEach((s,i)=>{const ws=wb.addWorksheet((s.name||"Hoja "+(i+1)).slice(0,31));const headers=s.headers||[];if(headers.length){const row=ws.addRow(headers);row.font={bold:true,color:{argb:"FFFFFFFF"}};row.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF243B63"}}} (s.rows||[]).forEach(r=>ws.addRow(r));ws.columns=headers.map((h,j)=>({width:Math.min(35,Math.max(14,String(h).length+5))}));ws.views=[{state:"frozen",ySplit:1}]});return new Blob([await wb.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    }
    // Editorial PDF engine: cover, consistent typography, section hierarchy, callouts,
    // lists, tables, references, running header and automatic page numbering.
    const {jsPDF}=window.jspdf;
    const pdf=new jsPDF({unit:"mm",format:"a4",compress:true});
    const design=resolveDocumentDesign(data), pal=design.palette.rgb;
    const M=18, pageW=210, pageH=297, contentW=pageW-M*2, bottom=274;
    let y=24, bodyStarted=false;
    const setText=(color)=>pdf.setTextColor(...color);
    const newBodyPage=()=>{pdf.addPage();y=27;bodyStarted=true;};
    const ensure=(h)=>{if(y+h>bottom)newBodyPage()};
    const wrapped=(text,size=10,width=contentW)=>{pdf.setFontSize(size);return pdf.splitTextToSize(String(text??""),width)};
    const paragraph=(text)=>{if(!String(text??"").trim())return;pdf.setFont("helvetica","normal");pdf.setFontSize(10.2);setText(pal.ink);const lines=wrapped(text,10.2);const h=lines.length*5.1+3;ensure(h);pdf.text(lines,M,y,{lineHeightFactor:1.35});y+=h};
    const heading=(text,level=1)=>{const size=level===1?16:level===2?13:11.5;const gap=level===1?8:6;ensure(size*.55+gap+5);y+=level===1?4:2;pdf.setFont("helvetica","bold");pdf.setFontSize(size);setText(level===1?pal.navy:pal.accent);const lines=wrapped(text,size);pdf.text(lines,M,y);y+=lines.length*(size*.48)+2;if(level===1){pdf.setDrawColor(...pal.accent);pdf.setLineWidth(.45);pdf.line(M,y,pageW-M,y);y+=4}else y+=2;};
    const listItems=(items,numbered=false)=>{(items||[]).forEach((item,i)=>{pdf.setFont("helvetica","normal");pdf.setFontSize(10);const prefix=numbered?`${i+1}. `:"– ";const lines=wrapped(prefix+String(item),10,contentW-5);const h=lines.length*4.8+2;ensure(h);setText(pal.ink);pdf.text(lines,M+2,y);y+=h})};
    const callout=(text)=>{if(!text)return;const lines=wrapped(text,9.5,contentW-12);const h=lines.length*4.8+9;ensure(h+4);pdf.setFillColor(...pal.pale);pdf.roundedRect(M,y,contentW,h,2,2,"F");pdf.setFillColor(...pal.accent);pdf.rect(M,y,1.5,h,"F");pdf.setFont("helvetica","bold");pdf.setFontSize(8);setText(pal.accent);pdf.text("IDEA CLAVE",M+6,y+5);pdf.setFont("helvetica","normal");pdf.setFontSize(9.5);setText(pal.ink);pdf.text(lines,M+6,y+10);y+=h+5};
    const table=(t)=>{if(!t?.headers?.length)return;const cols=t.headers.length;const colW=contentW/cols;const drawRow=(cells,isHead=false)=>{const all=cells.map((v)=>wrapped(v,8.1,colW-4));const rowH=Math.max(8,...all.map(a=>a.length*3.8+4));if(y+rowH>bottom){newBodyPage();drawRow(t.headers,true)}pdf.setFillColor(...(isHead?pal.navy:pal.pale));pdf.setDrawColor(210,220,232);pdf.setLineWidth(.2);pdf.rect(M,y,contentW,rowH,"FD");cells.forEach((v,i)=>{if(i>0)pdf.line(M+i*colW,y,M+i*colW,y+rowH);pdf.setFont("helvetica",isHead?"bold":"normal");pdf.setFontSize(8.1);setText(isHead?[255,255,255]:pal.ink);pdf.text(all[i],M+i*colW+2,y+4,{lineHeightFactor:1.15})});y+=rowH};drawRow(t.headers,true);(t.rows||[]).forEach(r=>drawRow(t.headers.map((_,i)=>r[i]??""),false));y+=5};
    // Adaptive PDF cover: vary layout and visual treatment by document domain.
    if(design.cover==="clinical"){
      pdf.setFillColor(...pal.navy);pdf.rect(0,0,pageW,66,"F");pdf.setFillColor(...pal.accent);pdf.rect(0,66,pageW,2.5,"F");
    }else if(design.cover==="modern"){
      pdf.setFillColor(...pal.pale);pdf.rect(0,0,pageW,92,"F");pdf.setFillColor(...pal.accent);pdf.rect(0,0,5,pageH,"F");
    }else if(design.cover==="report"){
      pdf.setFillColor(...pal.navy);pdf.rect(0,0,pageW,48,"F");pdf.setFillColor(...pal.accent);pdf.rect(M,58,35,2,"F");
    }else if(design.cover==="minimal"){
      pdf.setFillColor(...pal.pale);pdf.rect(0,0,pageW,42,"F");pdf.setFillColor(...pal.accent);pdf.rect(M,52,1.2,85,"F");
    }else{
      pdf.setFillColor(...pal.accent);pdf.rect(M,25,2,110,"F");
    }
    const coverLeft=design.cover==="minimal"?M+8:M;
    const coverIsDark=design.cover==="clinical"||design.cover==="report";
    pdf.setFont("helvetica","bold");pdf.setFontSize(8.5);pdf.setCharSpace(1);pdf.setTextColor(...(coverIsDark?[225,235,248]:pal.accent));pdf.text("MEDBI DOCZ  /  DOCUMENT STUDIO",coverLeft,design.cover==="clinical"?23:design.cover==="report"?22:design.cover==="minimal"?22:35);pdf.setCharSpace(0);
    pdf.setFont("helvetica","bold");pdf.setFontSize(design.cover==="minimal"?25:27);pdf.setTextColor(...(coverIsDark?[255,255,255]:pal.navy));const titleY=design.cover==="clinical"?48:design.cover==="report"?83:design.cover==="minimal"?83:design.cover==="modern"?65:78;const titleLines=pdf.splitTextToSize(String(data.title||"Documento profesional"),contentW-8);pdf.text(titleLines,coverLeft,titleY,{lineHeightFactor:1.12});
    let subtitleY=titleY+titleLines.length*11+5;
    if(data.subtitle){pdf.setFont("helvetica","italic");pdf.setFontSize(11.5);pdf.setTextColor(...(coverIsDark?[226,234,246]:pal.muted));pdf.text(pdf.splitTextToSize(String(data.subtitle),contentW-8),coverLeft,subtitleY)}
    let coverY=Math.max(135,subtitleY+25);pdf.setFont("helvetica","normal");pdf.setFontSize(9.5);setText(pal.muted);
    if(data.author){pdf.setFont("helvetica","bold");pdf.text("Preparado por",M,coverY);pdf.setFont("helvetica","normal");pdf.text(String(data.author),M,coverY+6);coverY+=18}
    if(data.date){pdf.setFont("helvetica","bold");pdf.text("Fecha",M,coverY);pdf.setFont("helvetica","normal");pdf.text(String(data.date),M,coverY+6);coverY+=18}
    if(data.keywords?.length){pdf.setFont("helvetica","bold");pdf.text("Palabras clave",M,coverY);pdf.setFont("helvetica","normal");pdf.text(pdf.splitTextToSize(data.keywords.join(" · "),contentW),M,coverY+6)}
    pdf.addPage();y=27;bodyStarted=true;
    if(data.abstract){heading("Resumen",1);paragraph(data.abstract)}
    (data.sections||[]).forEach(sec=>{heading(sec.heading||"Sección",Math.min(3,Math.max(1,Number(sec.level)||1)));(sec.paragraphs||[]).forEach(paragraph);if(sec.callout)callout(sec.callout);if(sec.bullets?.length)listItems(sec.bullets,false);if(sec.numbered?.length)listItems(sec.numbered,true);if(sec.table)table(sec.table);y+=3});
    if(data.references?.length){heading("Referencias",1);listItems(data.references,true)}
    // Consistent running furniture and page numbers on every content page.
    const total=pdf.getNumberOfPages();
    for(let i=1;i<=total;i++){
      pdf.setPage(i);
      if(i>=2){pdf.setDrawColor(220,228,238);pdf.setLineWidth(.25);pdf.line(M,15,pageW-M,15);pdf.setFont("helvetica","bold");pdf.setFontSize(7.5);setText(pal.accent);pdf.text("MEDBI DOCZ",M,11);pdf.setDrawColor(220,228,238);pdf.line(M,283,pageW-M,283);pdf.setFont("helvetica","normal");pdf.setFontSize(8);setText(pal.muted);pdf.text(String(data.title||"Documento").slice(0,70),M,289);pdf.text(`Página ${i-1} de ${total-1}`,pageW-M,289,{align:"right"})}
      // Very discreet brand watermark at the bottom-left of every page.
      pdf.setFont("helvetica","italic");pdf.setFontSize(5.5);pdf.setTextColor(198,204,212);pdf.text("BY MEDBI",M,294);
    }
    return pdf.output("blob");
  }
  function showPreview(data,format){
    let html=`<h3>${escapeHtml(data.title||"Documento")}</h3>`;
    if(format==="pptx"){
      html+=(data.slides||[]).map((s,i)=>`<div class="slide-preview"><small>DIAPOSITIVA ${i+1}</small><h4>${escapeHtml(s.title)}</h4><ul>${(s.bullets||[]).map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul>${s.visual?`<small>Visual sugerido: ${escapeHtml(s.visual)}</small>`:""}</div>`).join("");
    } else if(format==="xlsx"){
      html+=(data.sheets||[]).map(s=>`<h4>${escapeHtml(s.name)}</h4><p>${(s.headers||[]).map(escapeHtml).join(" · ")}</p><small>${(s.rows||[]).length} filas de datos</small>`).join("");
    } else {
      html+=(data.subtitle?`<p class="doc-subtitle">${escapeHtml(data.subtitle)}</p>`:"");
      if(data.author||data.date||data.keywords?.length)html+=`<p class="muted">${data.author?`Autor: ${escapeHtml(data.author)} · `:""}${data.date?`Fecha: ${escapeHtml(data.date)} · `:""}${data.keywords?.length?`Palabras clave: ${escapeHtml(data.keywords.join(" · "))}`:""}</p>`;
      if(data.abstract)html+=`<div class="doc-callout"><b>Resumen</b><p>${escapeHtml(data.abstract)}</p></div>`;
      html+=(data.sections||[]).map(s=>`<h4>${escapeHtml(s.heading)}</h4>${(s.paragraphs||[]).map(p=>`<p>${escapeHtml(p)}</p>`).join("")}${s.callout?`<div class="doc-callout"><b>Idea clave</b><p>${escapeHtml(s.callout)}</p></div>`:""}${(s.bullets||[]).length?`<ul>${s.bullets.map(b=>`<li>${escapeHtml(b)}</li>`).join("")}</ul>`:""}${(s.numbered||[]).length?`<ol>${s.numbered.map(b=>`<li>${escapeHtml(b)}</li>`).join("")}</ol>`:""}${s.table?.headers?.length?`<table class="doc-table"><thead><tr>${s.table.headers.map(h=>`<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${(s.table.rows||[]).map(r=>`<tr>${s.table.headers.map((_,i)=>`<td>${escapeHtml(r[i]??"")}</td>`).join("")}</tr>`).join("")}</tbody></table>`:""}`).join("");
      if(data.references?.length)html+=`<h4>Referencias</h4><ol>${data.references.map(r=>`<li>${escapeHtml(r)}</li>`).join("")}</ol>`;
    }
    $("preview").innerHTML=html;
  }
  $("downloadBtn").onclick=()=>{if(!generatedBlob)return;const ext=selectedFormat;const url=URL.createObjectURL(generatedBlob);const a=document.createElement("a");a.href=url;a.download=(generated?.title||"medbi-docz").replace(/[^\w\-]+/g,"_")+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  function saveHistory(item){let arr=JSON.parse(localStorage.getItem("medbi_docz_history")||"[]");arr.unshift(item);localStorage.setItem("medbi_docz_history",JSON.stringify(arr.slice(0,30)))}
  function renderHistory(){const arr=JSON.parse(localStorage.getItem("medbi_docz_history")||"[]");$("historyList").innerHTML=arr.length?arr.map((x,i)=>`<div class="history-item"><div><b>${escapeHtml(x.title)}</b><small>${x.format.toUpperCase()} · ${new Date(x.created).toLocaleString()}</small></div><button data-open="${i}">Ver contenido</button></div>`).join(""):"<p class='muted'>Todavía no hay proyectos guardados en este navegador.</p>";$("historyList").querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>{const x=arr[Number(b.dataset.open)];selectedFormat=x.format;generated=x.data;showView("create");showPreview(x.data,x.format);$("resultPanel").classList.remove("hidden");generatedBlob=null;$("resultSummary").textContent="Proyecto recuperado. Para descargarlo, vuelve a generarlo."})}
  $("clearHistory").onclick=()=>{localStorage.removeItem("medbi_docz_history");renderHistory();toast("Historial local borrado.")};
})();