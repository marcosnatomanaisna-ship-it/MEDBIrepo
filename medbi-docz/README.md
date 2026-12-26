# MEDBI DOCZ AI — Multi-Engine

Esta versão liga o criador de documentos a sete fornecedores de IA, com fallback automático no backend:

1. Google Gemini
2. GroqCloud
3. SambaNova
4. Cloudflare Workers AI
5. NVIDIA NIM
6. Cohere
7. OpenRouter

O frontend envia uma única solicitação para `/api/generate`. O backend tenta os fornecedores configurados pela ordem de `MEDBI_PROVIDER_ORDER`. Se um fornecedor atingir um limite, estiver indisponível, devolver erro, exceder o tempo atribuído, truncar a resposta ou não devolver o JSON esperado para o formato escolhido, o mesmo pedido é enviado ao seguinte. As chaves dos fornecedores nunca são enviadas ao navegador.

## Estrutura

- `index.html` — interface do criador.
- `styles.css` — estilos da interface.
- `app.js` — leitura dos anexos, pedido ao backend, pré-visualização, exportação e histórico.
- `api/generate.js` — backend Vercel com os sete conectores e fallback.
- `.env.example` — lista das variáveis de ambiente necessárias.
- `vercel.json` — configuração da função serverless.

## Configuração do administrador na Vercel

1. Coloque estes ficheiros na raiz do mesmo projeto GitHub ligado à Vercel. A pasta `api` deve ficar na raiz, ao lado de `index.html`.
2. Na Vercel, abra **Project → Settings → Environment Variables**.
3. Adicione `MEDBI_DOCZ_ACCESS_CODE` com um código longo, aleatório e privado. Este é o código de acesso que será fornecido apenas aos utilizadores autorizados.
4. Adicione as chaves que possuir. Os sete fornecedores estão integrados, mas só os que tiverem as respetivas variáveis serão ativados:
   - `GEMINI_API_KEY`
   - `GROQ_API_KEY`
   - `SAMBANOVA_API_KEY`
   - `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` (token com permissão Workers AI Read)
   - `NVIDIA_API_KEY`
   - `COHERE_API_KEY`
   - `OPENROUTER_API_KEY`
5. Se necessário, ajuste os modelos com `GEMINI_MODEL`, `GROQ_MODEL`, `SAMBANOVA_MODEL`, `CLOUDFLARE_MODEL`, `NVIDIA_MODEL`, `COHERE_MODEL` e `OPENROUTER_MODEL`. Os nomes predefinidos estão no `.env.example` e podem mudar conforme a disponibilidade dos catálogos.
6. Opcionalmente, defina `MEDBI_PROVIDER_ORDER` para mudar a ordem, por exemplo `groq,gemini,sambanova,cloudflare,nvidia,cohere,openrouter`.
7. Faça **Redeploy** depois de guardar as variáveis.
8. Abra **Configurar IA** na aplicação. A lista indica quais fornecedores têm as variáveis necessárias configuradas. Introduza o código de acesso criado no passo 3.

Não coloque chaves API em `index.html`, `app.js`, CSS, GitHub ou variáveis `NEXT_PUBLIC_`. As chaves devem existir apenas nas Environment Variables da Vercel.

## Desenvolvimento local

Requer Node.js 20 ou superior e uma ferramenta que sirva funções Vercel. `python -m http.server` serve apenas os ficheiros estáticos e **não executa** `/api/generate`.

Pode usar a Vercel CLI e executar `vercel dev` na raiz do projeto, depois de configurar as variáveis de ambiente localmente. Não publique o ficheiro `.env`.

## Limites e comportamento

- O backend reserva até 7 segundos por fornecedor, para que uma função Vercel com limite de 60 segundos consiga experimentar a sequência configurada.
- Se um fornecedor for lento, pode ser ignorado antes de terminar uma geração longa; o próximo será tentado automaticamente.
- Os modelos e as quotas gratuitas variam. A integração não torna os serviços ilimitados nem garante que cada fornecedor mantenha uma modalidade gratuita.
- Alguns fornecedores exigem permissões específicas, conta ativa, verificação ou faturação ativada. Confirme as condições no painel de cada fornecedor.
- O código de acesso é um controlo simples para limitar chamadas públicas; distribua-o apenas a utilizadores autorizados e altere-o se for divulgado. Para uma aplicação pública com muitos utilizadores, implemente autenticação individual e rate limiting persistente.
- Os anexos são extraídos no navegador e o respetivo texto é enviado ao fornecedor que responder. Não envie dados clínicos identificáveis ou informação confidencial sem rever as condições de privacidade de cada serviço.

## Formatos

A geração e exportação continuam a ser feitas no navegador através das bibliotecas já presentes no `index.html`: DOCX, PDF, PPTX e XLSX. O backend devolve apenas o conteúdo estruturado produzido pela IA.
