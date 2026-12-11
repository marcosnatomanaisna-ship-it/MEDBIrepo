# MEDBI Docz — MVP web

MEDBI Docz es un prototipo web estático para generar documentos con IA mediante OpenRouter y exportarlos como PDF, DOCX, PPTX o XLSX.

## Ejecutar
1. Descomprime el ZIP.
2. Abre `index.html` en un navegador moderno o publícalo en un hosting estático.
3. Pulsa **Configurar IA** e introduce tu propia API Key de OpenRouter.
4. Escribe una instrucción, adjunta opcionalmente un PDF/DOCX/TXT/CSV y elige el formato.
5. Genera y descarga el archivo.

Para un mejor funcionamiento local, sirve la carpeta con un servidor estático (por ejemplo VS Code Live Server o `python -m http.server 8000`) en vez de abrir `file://`.

## Arquitectura
- `index.html`: estructura y dependencias CDN.
- `styles.css`: interfaz adaptable.
- `app.js`: carga de archivos, llamada OpenRouter, generación y exportación.

## Limitaciones deliberadas de esta primera versión
- Es un MVP de navegador, no una aplicación de producción.
- La API Key se guarda en `sessionStorage` y se envía desde el navegador. No uses una clave compartida ni despliegues esta versión públicamente con una clave propia. Para producción, implementa un backend/proxy con autenticación, límites de uso y secretos en variables de entorno.
- Los modelos `:free` tienen cuotas, disponibilidad y límites de contexto variables. `openrouter/auto` puede seleccionar modelos de pago; comprueba el precio antes de usarlo. Para pruebas gratuitas, selecciona explícitamente un modelo `:free` disponible en tu cuenta.
- La generación de imágenes por IA y la búsqueda de imágenes web no están incluidas todavía. El MVP entrega sugerencias visuales en el contenido de las diapositivas.
- Los PDF escaneados requieren OCR; esta versión solo extrae texto seleccionable.
- Los documentos generados son estructurados y editables, pero la fidelidad visual de una conversión PDF→PPTX todavía necesita una fase de mejora.
- El historial se guarda localmente en el navegador y no se sincroniza entre dispositivos.

## Motor visual de presentaciones (v0.2)
- Portada de presentación con identidad visual.
- Temas navy, light, teal y violet.
- Diseños de contenido, dos columnas, indicadores, procesos y citas.
- Tarjetas, jerarquía tipográfica, pies y llamadas de atención generadas como elementos editables de PowerPoint.

## Próximas fases recomendadas
1. Añadir un backend seguro (Cloudflare Workers u otra función serverless), control de cuota y gestión de usuarios.
2. Añadir OCR para PDF escaneados y extracción de tablas.
3. Añadir búsqueda de imágenes con fuentes y licencias claras.
4. Añadir generación de imágenes con un proveedor compatible.
5. Añadir editor visual de diapositivas y vista previa avanzada.
6. Añadir almacenamiento de proyectos en la nube.

## Seguridad
Nunca publiques API Keys en GitHub, HTML, JavaScript distribuido ni capturas. La clave de esta demo es BYOK (Bring Your Own Key), guardada solo durante la sesión del navegador. Revoca inmediatamente cualquier clave que haya sido expuesta.
