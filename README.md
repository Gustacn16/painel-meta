# Painel de Relatórios — Meta Ads + Instagram

Painel em Next.js para publicar na Vercel. Tem duas abas:

- **Meta Ads:** investimento, leads, CPL, conversas, visitas ao perfil, CTR/CPC/CPM, evolução nos últimos 12 meses, dia a dia, ranking de anúncios com miniatura e estrutura campanha › conjunto › anúncio.
- **Instagram:** perfil, alcance, visualizações, visitas ao perfil, engajamento, novos seguidores, posts por formato, melhores conteúdos e stories.

Sem as variáveis da Meta, o painel mostra **dados de exemplo**, com aviso na tela.

## Rodar localmente

```bash
npm install
cp .env.example .env.local   # preencha os valores
npm run dev                  # http://localhost:3000
```

## Publicar na Vercel

1. Suba este projeto para um repositório no GitHub.
2. Na Vercel: **Add New › Project** e importe o repositório.
3. Em **Settings › Environment Variables**, cadastre as variáveis do `.env.example`:
   `DASHBOARD_PASSWORD`, `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`, `META_IG_USER_ID`, `META_API_VERSION`.
4. Faça o deploy. Ao abrir o painel, o navegador pede usuário e senha (o usuário pode ser qualquer um).

## Onde mexer

| O quê | Arquivo |
|---|---|
| Chamadas à API da Meta (Ads) | `lib/meta/ads.ts` |
| Chamadas à API da Meta (Instagram) | `lib/meta/instagram.ts` |
| O que conta como lead / conversa / visita ao perfil | topo de `lib/meta/ads.ts` |
| Formato dos dados que as telas usam | `lib/types.ts` |
| Telas | `app/ads/page.tsx`, `app/instagram/page.tsx` |

Os dados ficam em cache por 15 minutos (`lib/meta/client.ts`).

## Limitações conhecidas

- **Stories:** a Meta só dá métricas de stories nas primeiras 24h. Para ter histórico, é preciso uma coleta diária salvando num banco (próxima etapa).
- **Visitas ao perfil vindas de anúncios:** o nome da ação varia por conta; conferir com dados reais.
- **Alcance somado** de campanhas/conjuntos é aproximado (a mesma pessoa pode ser contada mais de uma vez).
