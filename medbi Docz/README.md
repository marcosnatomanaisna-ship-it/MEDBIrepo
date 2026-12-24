# MEDBI Docz

Primeira estrutura do MEDBI Docz — interface inicial responsiva para computador e Android.

## Requisitos
- Node.js 20 ou superior
- npm

## Executar localmente

```bash
npm install
npm run dev
```

## Verificar a versão de produção

```bash
npm run build
npm run preview
```

## Publicar na Vercel
1. Envie todos os ficheiros desta pasta para a pasta `medbi Docz` do repositório GitHub.
2. Na Vercel, importe o repositório `MEDBIrepo`.
3. Defina `medbi Docz` como Root Directory.
4. Framework Preset: Vite.
5. Build Command: `npm run build`.
6. Output Directory: `dist`.
7. Install Command: `npm install`.

## Estado do projeto
Esta é a base visual inicial. Os editores reais DOCX, PPTX e XLSX, autenticação, armazenamento em nuvem e integração com o motor de documentos serão implementados nas próximas etapas. Os botões de criação atuais são apenas uma demonstração da interface.


## Modo offline (primeira etapa)
- A aplicação inclui um Service Worker e um Web App Manifest.
- Depois de abrir a versão publicada uma vez com internet, o navegador pode guardar a interface e abrir a aplicação sem ligação.
- O MEDBI Writer guarda o documento atual no armazenamento local do navegador quando o utilizador carrega em **Guardar**.
- A sincronização na nuvem e a gestão de múltiplos documentos offline ainda não estão implementadas.
- Para testar o modo offline: abrir a aplicação online, aguardar que termine de carregar, fechar e voltar a abrir a partir do ícone instalado; depois desligar os dados móveis/Wi-Fi.
