# Painel de Relatórios Meta (Meta Ads + Instagram)

Documento de referência do projeto: o que ele é, como foi construído, como funciona por dentro, como publicar e o que ainda está em aberto. Escrito para ser entregue a outro agente (ex.: outro Claude Code) que vá reimplementar ou integrar este painel em outro projeto.

- **Repositório:** `Gustacn16/painel-meta` (privado), branch `main`
- **Hospedagem:** Vercel (projeto `painel-meta`, time Ipemaster). Endereço fixo de produção: `painel-meta-peach.vercel.app`
- **Stack:** Next.js 15 (App Router) + React 19 + TypeScript + Recharts. Sem banco de dados. Testes com `node:test` via `tsx`.

---

## 1. Objetivo

Painel interno, simples e objetivo, com relatórios automáticos puxados da API da Meta (Graph API), parecido com plataformas de relatório de tráfego. Público: sócios e gestão de um grupo de educação médica (pós-graduações e soft skills). As campanhas são principalmente de **mensagens (WhatsApp/Direct)**, de **leads** e de **visitas ao perfil do Instagram**.

Seções:

1. **Meta Ads › Visão geral**: investimento, resultados, custos, evolução mensal e diária, ranking de anúncios com miniatura e estrutura campanha › conjunto › anúncio.
2. **Meta Ads › Anúncios em teste**: anúncios criados nas últimas 24h/48h/72h/7 dias, comparados com a média da conta.
3. **Instagram**: perfil, alcance, engajamento, seguidores novos, posts por formato, melhores conteúdos e stories.
4. **Diagnóstico** (`/diagnostico`): confere token, permissões, conta de anúncios, Instagram e os nomes exatos das ações que a Meta devolve por campanha.

Não-objetivos (por enquanto): várias contas/empresas ao mesmo tempo, login por usuário, exportação em PDF, histórico próprio em banco.

---

## 2. Como foi feito (linha do tempo)

1. **Primeira versão** com dados de exemplo (sem token), duas abas, senha de acesso e token só no servidor.
2. **Subido para o GitHub** (repositório criado manualmente pelo usuário; a sessão do agente não tinha permissão para criar repositórios) e **publicado na Vercel** pelo próprio usuário, importando o repositório e cadastrando as variáveis de ambiente.
3. **Revisão da camada da API** por um segundo agente, em paralelo: retentativas em limite de chamadas, token nunca exibido em erros, leads sem contagem dupla, métricas do Instagram atualizadas para a v23, testes unitários.
4. **Correções em produção:**
   - **Loop na senha:** o Basic Auth não aceitava senha com acento nem espaço sobrando (decodificação com `atob` puro). Corrigido com `TextDecoder` (UTF-8) e `trim()`.
   - **Tela em branco:** a página só renderizava depois de todas as chamadas à Meta. Foram criados `loading.tsx` (esqueleto "Carregando relatórios…") e `maxDuration = 60`.
   - **"Dados de exemplo" mesmo com token:** o usuário estava abrindo uma URL de deploy específica (`painel-meta-<hash>-ipemaster.vercel.app`), que fica congelada naquela versão. É preciso usar o domínio fixo de produção.
5. **Métricas de negócio:**
   - **Resultados** = leads + conversas, com **custo por resultado**. A conta é quase toda de mensagens, então o CPL ficava vazio.
   - **Visitas ao perfil** e **seguidores vindos de anúncios**, com custo por visita e custo por seguidor.
   - **Custo por seguidor (geral)** = investimento ÷ seguidores novos do Instagram.
   - Leitura da coluna **"Resultados" oficial da Meta** por campanha (`results` / `cost_per_result`).
6. **Instagram automático:** o ID da conta do Instagram é descoberto pelo token quando `META_IG_USER_ID` não está cadastrado.
7. **Página de diagnóstico** e **aba Anúncios em teste**.

---

## 3. Estrutura de pastas

```
app/
  layout.tsx              # TopBar (abas + período + link Diagnóstico) e <main>
  page.tsx                # redireciona para /ads
  globals.css             # todo o estilo (sem Tailwind), variáveis de cor
  ads/page.tsx            # Meta Ads › Visão geral
  ads/loading.tsx         # esqueleto de carregamento
  ads/testes/page.tsx     # Meta Ads › Anúncios em teste
  instagram/page.tsx      # aba Instagram
  instagram/loading.tsx
  diagnostico/page.tsx    # verificações da conexão
components/
  TopBar.tsx              # abas, seletor de período (?period=), link Diagnóstico
  AdsSubNav.tsx           # Visão geral | Anúncios em teste
  ui.tsx                  # Kpi, Section, PageHead, StatusBanners, StatusPill
  charts.tsx              # ColumnChart, TrendChart, HBarChart (Recharts, client)
  AdsRanking.tsx          # ranking ordenável de anúncios (client)
  CampaignTree.tsx        # campanha › conjunto › anúncio (<details>)
  PostsGrid.tsx           # melhores conteúdos do Instagram (client)
  TestAdsList.tsx         # cards dos anúncios em teste com selo (client)
  Loading.tsx
lib/
  types.ts                # formatos que as telas consomem (contrato entre dados e UI)
  data.ts                 # ponto de entrada: decide entre Meta real e dados de exemplo
  demo.ts                 # dados de exemplo determinísticos (rng com semente)
  period.ts               # períodos (fuso America/Sao_Paulo), blocos de 30 dias
  format.ts               # formatação pt-BR (R$, %, datas, nomes de status/objetivo)
  meta/client.ts          # fetch da Graph API, paginação, retentativas, ocultar token
  meta/ads.ts             # insights de anúncios, parse de ações, árvore de campanhas
  meta/instagram.ts       # insights do Instagram, posts, stories, descoberta da conta
  meta/testing.ts         # anúncios em teste + selo de desempenho
middleware.ts             # senha (Basic Auth) via DASHBOARD_PASSWORD
tests/*.test.ts           # testes unitários (npm test)
```

**Regra de arquitetura:** as telas dependem só de `lib/types.ts`. Para trocar a forma de buscar dados (ex.: usar outro código de API), basta reescrever `lib/meta/*` mantendo os formatos.

---

## 4. Variáveis de ambiente

Cadastradas na Vercel em **Settings › Environment Variables** (ambientes Produção e Visualização, com o cadeado "sensitive" ligado no token). Depois de alterar, é preciso fazer **Redeploy**.

| Variável | Obrigatória | O que é |
|---|---|---|
| `DASHBOARD_PASSWORD` | sim (em produção) | Senha do painel. Usuário pode ser qualquer um. Sem ela, o painel fica aberto (uso local). |
| `META_ACCESS_TOKEN` | sim | Token de longa duração, de preferência de **usuário do sistema** do Business Manager. |
| `META_AD_ACCOUNT_ID` | sim | ID da conta de anúncios, com ou sem `act_`. |
| `META_IG_USER_ID` | não | ID numérico da conta profissional do Instagram. Se faltar, é descoberto pelo token. |
| `META_API_VERSION` | não | Padrão `v23.0`. |

**Permissões do token:** `ads_read`, `read_insights`, `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list`. O usuário do sistema precisa ter como ativos a conta de anúncios, a Página do Facebook e a conta do Instagram.

**Onde achar os valores:**
- **Token:** Business Manager › Configurações do negócio › Usuários do sistema › Gerar novo token.
- **Conta de anúncios:** o número depois de `act=` na URL do Gerenciador de Anúncios.
- **Instagram:** no Graph API Explorer, `me/accounts?fields=name,instagram_business_account`; ou deixe o painel descobrir.

Sem token, o painel mostra **dados de exemplo**, com faixa amarela. Com erro da API, mostra faixa vermelha com a mensagem (token sempre oculto).

---

## 5. Camada de dados da Meta

### 5.1 Cliente (`lib/meta/client.ts`)

- Base: `https://graph.facebook.com/{META_API_VERSION}`. Tokens do "Instagram Login" (`IGAA…`) usariam `graph.instagram.com` e não funcionam com anúncios.
- Cache do Next: `fetch(..., { next: { revalidate: 900 } })`, ou seja, 15 minutos. Só respostas 200 são guardadas.
- **Retentativas:** 3 tentativas com espera exponencial (1s, 2s, máx. 8s). Valem para códigos de limite (4, 17, 32, 613, 80000–80014), `is_transient`, códigos 1/2, 5xx e falha de rede. Erros definitivos (permissão, métrica inválida, token) falham na hora.
- **Token nunca exposto:** `redact()` remove o valor do token, `access_token=`/`appsecret_proof=` de URLs e qualquer coisa no formato `EAA…`/`IGAA…`. Todo `MetaApiError` passa por ele.
- `graphAll()` segue `paging.next` (até `maxPages`, padrão 20) com a mesma lógica de erro.
- `pool()` limita a concorrência e `chunk()` divide listas (ex.: lotes de 50 IDs para `?ids=`).

### 5.2 Meta Ads (`lib/meta/ads.ts`)

Chamadas, todas com `use_unified_attribution_setting=true` (para bater com o Gerenciador):

| Para quê | Endpoint e parâmetros |
|---|---|
| Totais do período | `act_X/insights` `fields=INSIGHT_FIELDS` `time_range` |
| Evolução mensal (12 meses) | idem + `time_increment=monthly` |
| Evolução diária | `fields=spend,actions` + `time_increment=1` |
| Anúncios do período | `level=ad` `fields=ad_id,ad_name,adset_*,campaign_*,INSIGHT_FIELDS` `limit=250` |
| Detalhes (status, miniatura, objetivo) | `GET /?ids=...` em lotes de 50: `effective_status,creative.thumbnail_width(400).thumbnail_height(400){thumbnail_url,image_url}`; campanhas: `effective_status,objective` |
| "Resultados" oficiais por campanha | `level=campaign` `fields=campaign_id,spend,results,cost_per_result` (opcional, vira aviso se falhar) |

`INSIGHT_FIELDS = spend,impressions,reach,frequency,clicks,inline_link_clicks,ctr,cpc,cpm,actions`

**Leitura das ações (`actions`):**
- **Leads:** se vier `lead` (agregado), usa só ele. Senão, soma `onsite_conversion.lead_grouped` (formulário) com `offsite_conversion.fb_pixel_lead` (ou `onsite_web_lead` se o do pixel não vier). Isso evita contagem dupla.
- **Conversas:** `onsite_conversion.messaging_conversation_started_7d`.
- **Visitas ao perfil:** maior valor entre as ações que casam com `/profile_visit|profile_view|ig_profile/`. Se a campanha não trouxer nenhuma e o indicador do `results` oficial for de visita ao perfil, usa o `results`.
- **Seguidores (anúncios):** maior valor entre as ações com `follow` (exceto `unfollow`), com o mesmo reaproveitamento do `results`.

**Fórmulas (`deriveCosts` / `finishRates`):**

| Métrica | Fórmula |
|---|---|
| Resultados | leads + conversas |
| Custo por resultado | investimento ÷ resultados |
| CPL | investimento ÷ leads |
| Custo por conversa | investimento ÷ conversas |
| Custo por seguidor (anúncios) | investimento ÷ seguidores atribuídos |
| CTR / CPC / CPM | cliques ÷ impressões × 100 / investimento ÷ cliques / investimento ÷ impressões × 1000 |
| Frequência | impressões ÷ alcance |
| Custo por visita ao perfil (KPI) | investimento **só das campanhas com visitas** ÷ visitas |
| Custo por seguidor (geral) | investimento total ÷ seguidores novos do Instagram (`follows_and_unfollows`) |

Totais de conjunto e de campanha são somas dos níveis abaixo, com as taxas recalculadas. O alcance somado é aproximado.

### 5.3 Anúncios em teste (`lib/meta/testing.ts`)

1. `act_X/ads` com `filtering=[{field:"created_time",operator:"GREATER_THAN",value:<unix>}]`. Se a conta recusar, busca os mais recentes e filtra no código.
2. Base de comparação: `act_X/insights` `date_preset=last_7d`.
3. Métricas desde a criação: `level=ad` `date_preset=maximum` `filtering=[{field:"ad.id",operator:"IN",value:[...]}]` (lotes de 50), com `results,cost_per_result` e uma segunda tentativa sem eles.

**Selo (`verdictFor`):**
- Menos de 1.000 impressões → **Poucos dados**.
- Com resultados → compara o custo por resultado com a média: 15% menor é **Acima da média**; 15% maior é **Abaixo da média**.
- Sem resultados → compara o CTR com a mesma margem de 15%.

Esses limiares foram escolhidos pelo agente e podem ser ajustados.

### 5.4 Instagram (`lib/meta/instagram.ts`)

- **Perfil:** `{ig}?fields=username,name,profile_picture_url,followers_count,follows_count,media_count`. Obrigatório; se falhar, a página mostra o erro.
- **Totais do período:** `{ig}/insights` `metric_type=total_value` `period=day`, em blocos de 30 dias, que é o limite da API. Todas as métricas vão numa chamada só; se falhar, cada métrica é tentada separadamente.
  - Métricas: `reach, views, profile_views, accounts_engaged, total_interactions, likes, comments, shares, saves, website_clicks`.
- **Seguidores novos:** `follows_and_unfollows` com `breakdown=follow_type` (valor `FOLLOWER`).
- **Alcance diário:** `metric=reach` `metric_type=time_series`.
- **Posts:** `{ig}/media` (para quando chega antes do início do período). Insights por post: `reach, saved, shares, views, total_interactions`, com tentativa métrica a métrica quando uma não existe para aquele formato.
- **Stories:** `{ig}/stories` + insights `reach, views, replies, shares, total_interactions`. **A Meta só entrega stories ativos (24h).**
- Taxa de engajamento = interações ÷ alcance.
- **Descoberta da conta** (`findIgCandidates`), em ordem: `me/accounts{instagram_business_account}`, depois `act_X/connected_instagram_accounts` e por fim `me/businesses{owned_instagram_accounts}`. Se houver mais de uma conta, usa a primeira e avisa.

Métricas descontinuadas que **não** devem ser usadas: `impressions`, `plays`, `video_views` (substituídas por `views`).

---

## 6. Interface

- CSS próprio em `app/globals.css`, sem framework. Fonte do sistema e paleta validada para daltonismo (azul `#257de0`, laranja `#f47230`). Layout responsivo testado em 390px.
- Gráficos em Recharts: barras verticais (mensal, com rótulo de valor), linha (diário, sem animação) e barras horizontais. Todos com tooltip. Nunca há gráfico de dois eixos: investimento e resultados ficam em gráficos separados.
- Período via query string `?period=7d|30d|90d|mes|mes_passado|ano`, calculado no fuso `America/Sao_Paulo`. A evolução mensal mostra sempre os últimos 12 meses.
- Todos os textos estão em português.

---

## 7. Rodar, testar e publicar

```bash
npm install
cp .env.example .env.local
npm run dev
```

```bash
npm test
```

```bash
npx tsc --noEmit
```

```bash
npx next build
```

**Publicar:** cada push na `main` gera um deploy automático na Vercel. O primeiro deploy foi feito em Vercel › Add New › Project › importar `painel-meta` › Environment Variables › Deploy.

---

## 8. Armadilhas aprendidas

1. **Não passar funções de Server Component para Client Component.** Os gráficos recebem o *nome* do formato (`format="money"`), não a função `fmt.money`. Do contrário: "Functions cannot be passed directly to Client Components".
2. **Basic Auth com acento:** `atob` devolve bytes latin1. É preciso decodificar com `TextDecoder` e aplicar `trim()` nos dois lados.
3. **URL de deploy da Vercel é congelada.** Use sempre o domínio de produção.
4. **Páginas que esperam várias chamadas externas** precisam de `loading.tsx` e de `maxDuration`.
5. **Worktree de subagente dentro do repositório** (`.claude/worktrees/`) entra como submódulo se rodar `git add -A`. Por isso está no `.gitignore`.
6. **Stories:** sem coleta diária, não existe histórico.
7. **Conta de mensagens:** CPL vazio é normal. O indicador de negócio é **custo por resultado**.

---

## 9. Pontos a conferir com dados reais (`VERIFICAR` no código)

1. `ads.ts`: se `lead` bate com a coluna "Leads" do Gerenciador e se `onsite_web_lead` duplica o lead do pixel.
2. `ads.ts`: o `action_type` real de **visitas ao perfil** e de **seguidores** na conta. A página `/diagnostico` lista os nomes exatos.
3. `ads.ts`: se leads e custos batem com `use_unified_attribution_setting=true`.
4. `ads.ts`: se a miniatura vem em 400px com a sintaxe `creative.thumbnail_width(400)...`.
5. `client.ts`: host `graph.facebook.com` em vez de `graph.instagram.com`.
6. `instagram.ts`: `profile_views` e `website_clicks` podem estar descontinuadas na v23. Hoje aparecem como "—" com aviso.
7. `instagram.ts`: `follows_and_unfollows` não funciona para contas com menos de 100 seguidores.
8. `instagram.ts`: série diária de `reach` e `views` em imagem e carrossel.
9. `instagram.ts`: as rotas 2 e 3 da descoberta da conta dependem das permissões.

---

## 10. Próximos passos sugeridos

1. **Histórico de stories e de métricas:** uma rotina diária (Vercel Cron) salvando os dados num banco (ex.: Vercel Postgres/Neon ou Supabase).
2. **Várias contas:** um seletor de empresa (cada uma com conta de anúncios e Instagram próprios).
3. **Conferir os 9 pontos acima** com a página `/diagnostico`.
4. **Domínio próprio** (ex.: `relatorios.seudominio.com.br`) na Vercel › Domains.
5. **Exportar relatório** em PDF e envio semanal por e-mail.

---

## 11. Como reaproveitar em outro projeto

- **Projeto Next.js existente:** copie `lib/` (exceto `demo.ts`, se não quiser exemplos), `components/`, `middleware.ts` (ou integre com o login que o projeto já tem) e as rotas de `app/`. Depois, junte o CSS de `globals.css`. Dependência extra: `recharts` e, para testes, `tsx`.
- **Outra stack:** a parte reaproveitável é a seção 5 (endpoints, parâmetros, leitura de ações e fórmulas) e `lib/types.ts` como contrato de dados.
- **Só a API (sem telas):** `lib/meta/*` + `lib/period.ts` + `lib/types.ts` são independentes do React.
- Mantenha o token **somente no servidor** e o `redact()` em qualquer mensagem que chegue à tela.
