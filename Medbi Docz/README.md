# MEDBI DOCZ AI — primeira etapa de estabilização

Este pacote contém o módulo de criação de documentos por IA, mantido separado do MEDBI DOCZ Office para permitir desenvolvimento e testes independentes.

## Conteúdo

- `index.html` — interface do criador.
- `styles.css` — estilos próprios do criador (não usar o `styles.css` do editor React).
- `app.js` — geração por OpenRouter, leitura de anexos, pré-visualização, exportação e histórico local.

## Como testar

1. Extraia a pasta.
2. Abra um terminal dentro dela.
3. Execute `python -m http.server 8080`.
4. Abra `http://localhost:8080` no navegador.
5. Em **Configurar IA**, introduza a sua própria chave OpenRouter.
6. Escreva uma instrução, escolha o formato e gere o documento.

A aplicação precisa de ligação à Internet para consultar a OpenRouter e carregar as bibliotecas externas de leitura/exportação.

## Melhorias incluídas nesta etapa

- Leitura mais tolerante do JSON devolvido pelo modelo, inclusive quando vem acompanhado de blocos Markdown ou texto exterior.
- Mensagem específica para respostas truncadas pelo limite de tokens.
- Validação mínima da estrutura antes de criar DOCX, PDF, PPTX ou XLSX.
- Limite de 120 segundos para uma solicitação à IA.
- Mensagens mais claras para erros HTTP, modelos indisponíveis e bibliotecas de leitura ausentes.
- Verificação de anexos até 20 MB e máximo de 5 ficheiros por projeto.
- Histórico local com tratamento de erros de armazenamento e limite de 20 projetos.
- Botão de download desativado para projetos recuperados do histórico até serem novamente gerados.

## Limitações conhecidas — ainda não é versão final

- A chave OpenRouter é introduzida pelo utilizador e fica apenas em `sessionStorage`; não existe ainda backend próprio seguro.
- A leitura de PDF extrai texto digital; PDF digitalizado pode precisar de OCR.
- As bibliotecas são carregadas por CDN; portanto, o módulo ainda não é totalmente offline.
- O histórico fica no armazenamento local do navegador e não sincroniza entre dispositivos.
- A geração de apresentações e folhas de cálculo ainda precisa de testes funcionais e aperfeiçoamento de layouts, fórmulas e conteúdo.
- A integração com o MEDBI DOCZ Office ainda não foi feita. O formato de intercâmbio será definido numa etapa posterior.

## Segurança

Nunca coloque uma chave API partilhada no código público. Antes de publicar a versão multiutilizador, a chamada à OpenRouter deve passar por um backend protegido por variável de ambiente, autenticação, limites de utilização e controlo de custos.
