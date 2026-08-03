# Reality Client Backend

Backend mínimo pra o launcher puxar **config remota**, **updates**, **criadores** e **códigos de resgate**.

Quando você muda o manifesto no servidor, **todos os PCs** recebem no próximo abrir do launcher (ou ao checar update).

## Rodar local

```bash
cd backend
npm install
ADMIN_TOKEN=segredo123 npm start
```

Abre em `http://localhost:3000`.

Teste:
```bash
curl http://localhost:3000/api/manifest
curl http://localhost:3000/health
```

## Deploy (Render.com — grátis)

1. Suba esta pasta `backend/` num repositório GitHub
2. [Render](https://render.com) → New → Web Service → conecte o repo
3. Root Directory: `backend`
4. Build: `npm install`
5. Start: `npm start`
6. Environment:
   - `ADMIN_TOKEN` = um token forte
   - `PORT` = (Render define sozinho)
7. Copie a URL (ex: `https://reality-client-backend.onrender.com`)

## Conectar no launcher

Em `src/backendApi.js`:

```js
const BACKEND_URL = 'https://SUA-URL.onrender.com';
```

Em Configurações / store, o `updateFeedUrl` pode ser:

```
https://SUA-URL.onrender.com/api/update
```

## Atualizar config de todos os players

```bash
curl -X POST https://SUA-URL/api/admin/manifest \
  -H "Content-Type: application/json" \
  -H "x-admin-token: SEU_TOKEN" \
  -d '{
    "discord": {
      "reality": "https://discord.gg/JJHScuCf8y",
      "kowa": "https://discord.gg/6jRn5jKCnd"
    },
    "announcement": {
      "enabled": true,
      "title": "Novidade",
      "message": "Capas e skins offline ativas!"
    }
  }'
```

Publicar nova versão do launcher:
1. Faça `npm run build:win`
2. Hospede o `.exe` (GitHub Releases, Google Drive, etc.)
3. Atualize o manifesto:

```bash
curl -X POST https://SUA-URL/api/admin/launcher \
  -H "Content-Type: application/json" \
  -H "x-admin-token: SEU_TOKEN" \
  -d '{
    "latestVersion": "1.0.1",
    "downloadUrl": "https://link-do-seu-exe",
    "notes": "Correção de capas + mods ocultos"
  }'
```

## O que NÃO sincroniza automaticamente

- Código-fonte do Electron (precisa build + update do exe)
- Skins/capas **pessoais** de cada usuário (ficam no PC dele)
- Contas offline de cada um

O que **sincroniza**: Discord, anúncios, features, criadores, códigos, link de update do launcher.
