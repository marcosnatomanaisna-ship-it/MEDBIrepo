# MEDBI Docz v0.5.1 — Word & PDF Studio

Aplicación web estática para crear documentos estructurados con OpenRouter y exportarlos a Word (.docx) o PDF (.pdf).

## Novedades v0.5.1
- Instrucciones de generación reforzadas para reducir repeticiones, relleno y duplicación de ideas.
- Esquema editorial compartido para Word y PDF: portada, subtítulo, autor, fecha, resumen, palabras clave, secciones, párrafos, listas, recuadros, tablas y referencias.
- PDF rediseñado con portada, paletas por estilo, jerarquía tipográfica, tablas, listas, recuadros, encabezados y numeración de páginas.
- Word mantiene portada, estilos jerárquicos, encabezado/pie, tablas editables, listas y recuadros destacados.
- Estilos disponibles: académico/medicina, informe profesional, moderno y minimalista.

## Publicación en Vercel
Es un sitio estático. En Vercel usa Framework Preset `Other`, Root Directory `Medbi Docz`, y deja Build Command, Output Directory e Install Command vacíos.

## Configuración de IA
El usuario introduce su propia clave OpenRouter en la aplicación. En esta versión estática se guarda en `sessionStorage` durante la sesión del navegador. No pongas una clave compartida en el repositorio ni en el código. Para un servicio público multiusuario, implementa un backend/proxy seguro con secretos del lado servidor, autenticación, límites de uso y controles de abuso.

## Límites conocidos
- La extracción de PDF solo lee texto seleccionable; los PDF escaneados requieren OCR.
- No se garantiza fidelidad de maquetación al convertir archivos; el contenido se reorganiza y se vuelve a diseñar.
- Los modelos y cuotas gratuitas de OpenRouter pueden cambiar.
- PDF usa las fuentes estándar integradas de jsPDF; para tipografías Unicode completas sería necesario incrustar fuentes TTF.
- La generación y exportación deben probarse en los navegadores/dispositivos de destino antes de producción.

## Archivos
- `index.html` — interfaz y dependencias CDN.
- `styles.css` — diseño adaptable.
- `app.js` — generación IA, lectura de archivos, vista previa y exportación.


## v0.5.1 — Diseño dinámico y marca discreta

- El modo automático adapta paleta y portada al tema del documento.
- Paletas disponibles: ocean, forest, indigo, plum, terracotta, slate, teal y sand.
- Composiciones de portada: clinical, editorial, modern, minimal y report.
- El diseño elegido se comparte entre las exportaciones DOCX y PDF.
- Marca discreta `BY MEDBI` en la esquina inferior izquierda de cada página, en tamaño muy pequeño y tono gris claro.
- Se mantienen estilos manuales para quien prefiera controlar la apariencia.

Para actualizar Vercel, sustituye los archivos de la carpeta del proyecto en GitHub y realiza un commit.
