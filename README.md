# LinkCurto — Encurtador de URLs para Facebook Ads

Sistema de encurtamento de URLs profissional, desenvolvido com **Node.js**, **SQLite** e **Tailwind CSS**. Otimizado para campanhas de **Facebook Ads** com suporte a redirecionamentos 301 e 302.

---

## Funcionalidades

- **Dashboard** com listagem de todos os links criados
- **Criação** de links com slug personalizado (ex: `meu-produto-01`)
- **Edição** do destino sem alterar o link curto (essencial para campanhas ativas)
- **Exclusão** de links antigos
- **Contagem de cliques** ilimitada — nunca bloqueia o acesso
- **Redirecionamento 301/302** limpo para evitar marcação de spam pelo Facebook
- **Busca** por slug ou URL de destino

---

## Estrutura do Projeto

```
linkcurto/
├── server.js          # Backend: Express + SQLite (rotas e lógica)
├── public/
│   └── index.html     # Frontend: Dashboard (Tailwind CSS)
├── vercel.json        # Configuração de deploy na Vercel
├── package.json       # Dependências e scripts
└── .gitignore
```

---

## Rodando Localmente

### Pré-requisitos
- Node.js 18 ou superior
- npm

### Instalação

```bash
# Clone ou baixe o projeto
cd linkcurto

# Instale as dependências
npm install

# Inicie o servidor de desenvolvimento
npm run dev

# Ou em produção
npm start
```

Acesse: **http://localhost:3000**

---

## Deploy na Vercel

### Método 1 — Via Vercel CLI

```bash
# Instale a Vercel CLI globalmente
npm install -g vercel

# Faça login
vercel login

# Deploy (dentro da pasta do projeto)
vercel

# Para produção
vercel --prod
```

### Método 2 — Via GitHub (recomendado)

1. Crie um repositório no GitHub e envie o projeto:
   ```bash
   git init
   git add .
   git commit -m "feat: initial commit"
   git remote add origin https://github.com/seu-usuario/linkcurto.git
   git push -u origin main
   ```

2. Acesse [vercel.com](https://vercel.com) e clique em **"Add New Project"**
3. Importe o repositório do GitHub
4. A Vercel detecta automaticamente as configurações do `vercel.json`
5. Clique em **Deploy**

> **Importante:** Na Vercel, o SQLite usa `/tmp/links.db` (variável de ambiente `NODE_ENV=production`).
> O `/tmp` é efêmero — os dados são resetados a cada novo deploy ou reinicialização do servidor.
> Para persistência permanente em produção, considere migrar para **PlanetScale**, **Turso** ou **Railway**.

---

## API Endpoints

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/api/links` | Listar todos os links |
| `POST` | `/api/links` | Criar novo link |
| `PUT` | `/api/links/:id` | Editar destino de um link |
| `DELETE` | `/api/links/:id` | Remover um link |
| `GET` | `/api/health` | Health check |
| `GET` | `/:slug` | Redirecionar para o destino |

### Exemplo de criação via cURL

```bash
curl -X POST https://seu-dominio.vercel.app/api/links \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "meu-produto-01",
    "destination": "https://minhapagina.com/produto",
    "redirect": 302
  }'
```

---

## Sobre os Tipos de Redirect para Facebook Ads

| Tipo | Código | Quando usar |
|------|--------|-------------|
| Temporário | **302** | Campanhas ativas — permite trocar o destino sem perder o histórico |
| Permanente | **301** | Destino definitivo — o Facebook pode cachear o link |

> **Recomendação:** Use sempre **302** para links de campanhas. Isso garante que você pode trocar a página de vendas sem perder o link curto e sem que o Facebook "memorize" o destino antigo.

---

## Tecnologias

- **Backend:** Node.js + Express 5
- **Banco de Dados:** SQLite via `better-sqlite3` (WAL mode para alta concorrência)
- **Frontend:** HTML5 + Tailwind CSS (CDN)
- **Deploy:** Vercel (Serverless Functions)
