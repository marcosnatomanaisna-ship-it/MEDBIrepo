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
