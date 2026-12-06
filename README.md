# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API (o contrato).
- `kit-gates/`: kit que testa os gates.
- `scripts/`, `.githooks/`, `gates/`: o harness (subida isolada por cópia, gates e hook).
- `AGENTS.md`: porta de entrada para agentes de código. O enunciado original está em [ENUNCIADO.md](ENUNCIADO.md).

## Como rodar

Pré-requisitos: Node.js 22+ (LTS), Docker com `docker compose`, Git e `curl`. Linux ou macOS (no Windows, use o WSL).

```bash
npm run up       # sobe banco, migrations, seed, API, worker e front
npm run down     # derruba tudo que esta cópia subiu
npm run gates    # roda todos os gates
```

`npm run up` não pede nenhum outro passo, em um clone limpo. Ele:

1. instala as dependências que faltarem (`npm ci`, que respeita os lockfiles);
2. escolhe portas livres (prefere 4000, 5173 e 5432 quando estão livres);
3. sobe o Postgres desta cópia com `docker compose -p balcao-<cópia>` e espera ficar saudável;
4. gera o `api/.env` desta cópia, roda as migrations e a seed;
5. inicia API, worker e front e espera responderem;
6. ativa o hook de pre-commit (`git config core.hooksPath .githooks`);
7. imprime os endereços do front e da API, o banco e a pasta de anexos.

Rodar `npm run up` de novo, sem derrubar, funciona: reinicia os processos, mantém o banco e a seed não duplica nada.
`npm run down` encerra os processos e o container desta cópia e não mexe em outras. Para apagar também o volume do banco e os anexos: `npm run down -- --purge`.

A IA roda em modo `fake` por padrão (classifica por palavras-chave) e não precisa de chave.

### Duas cópias ao mesmo tempo

```bash
git worktree add ../balcao-b
cd ../balcao-b
npm run up
```

Cada worktree tem as suas portas, o seu Postgres (projeto e volume docker próprios), a sua pasta de anexos (`.balcao/uploads`) e o seu worker. O front de cada cópia fala com a API da própria cópia (`VITE_API_URL`) e a API só aceita CORS do front dela (`CORS_ORIGIN`).

### Testes

```bash
cd api && npm test                                    # unitários, sem banco
cd blackbox && npm ci && API_URL=<url da API> npm test  # caixa-preta, com a API e o worker no ar
```

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`npm run gates` (`node scripts/gates.mjs`) roda todas as verificações em paralelo, sem parar na primeira falha, e termina com uma linha por violação no formato `ID arquivo detalhe`. Sai com código diferente de zero se qualquer regra falhar ou se um verificador não conseguir rodar.

| Regra | O que barra | Ferramenta |
|---|---|---|
| G1 | erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| G2 | lint sem erro nem warning, variável/import sem uso, `any` explícito, comentários de supressão | ESLint (`typescript-eslint`) + varredura de comentários |
| G3 | testes unitários da API | Vitest |
| G4 | `api/src/http/` importando `@prisma/client` ou `repositories/` | dependency-cruiser |
| G5 | `process.env` fora de `api/src/config/`, `import.meta.env` fora de `web/src/config/` | ESLint (`no-restricted-syntax`) |
| G6 | `services/` importando express, multer ou `http/` (inclusive só tipo) | dependency-cruiser (`tsPreCompilationDeps`) |
| G7 | pacote `openai` fora de `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` importando `api/` (inclusive só tipo) | dependency-cruiser |
| G9 | import circular em `api/` e `web/` | dependency-cruiser |
| G10 | arquivo, export, tipo ou dependência sem uso | knip |
| G11 (própria) | `console.log` em `api/src` e `web/src` (use `utils/logger`) | ESLint (`no-console`) |
| G12 (própria) | `api/src/domain/` importando qualquer outra camada | dependency-cruiser |

Configuração: `eslint.config.mjs`, `.dependency-cruiser.cjs`, `api/knip.json`, `web/knip.json`. Nenhum arquivo de `api/src` ou `web/src` fica fora das verificações; a única exceção é a que define a regra G5 (as pastas `config/`). `eslint-disable` não tem efeito (`noInlineConfig`) e é reportado pela varredura.

Para conferir os gates com violações plantadas: `bash kit-gates/verificar.sh . "npm run gates"`. Rode de novo sempre que mexer na configuração de um gate.

### Regras próprias

**G11, sem `console.log`.** O `CLAUDE.md` antigo mandava depurar com `console.log` e o código estava cheio deles; cada agente que entrava copiava o padrão, e logs soltos acabam em produção. A API passa a logar só por `api/src/utils/logger.ts`. Exemplo de violação versionado:

```bash
bash scripts/exemplo-violacao.sh G11 aplicar   # cria api/src/services/exemplo-console-log.ts
npm run gates                                  # reprova com G11 (e G10, o arquivo fica sem uso)
bash scripts/exemplo-violacao.sh G11 desfazer
```

**G12, o domínio não importa nenhuma outra camada.** `api/src/domain/` guarda os tipos e o `AppError` que todas as camadas compartilham. Se o domínio passar a importar uma camada, cria-se ciclo de dependência em cascata e o erro de negócio volta a depender do HTTP, como era com o `HttpError`. Exemplo de violação:

```bash
bash scripts/exemplo-violacao.sh G12 aplicar   # cria api/src/domain/exemplo-dominio.ts
npm run gates                                  # reprova com G12
bash scripts/exemplo-violacao.sh G12 desfazer
```

Os arquivos dos exemplos ficam em `gates/exemplos/` (com a extensão `.modelo`, para nenhuma ferramenta analisá-los) e só viram código enquanto o exemplo está aplicado.

### Hook de pre-commit

`.githooks/pre-commit` roda `node scripts/gates.mjs --only G1,G2` (tipos e lint, incluindo G5 e G11) e bloqueia o commit se falhar. `npm run up` ativa o hook com `git config core.hooksPath .githooks`, então num clone novo ele vale depois da primeira subida, sem passo extra.

## Decisões

**Isolamento das cópias.** O estado de cada cópia fica em `.balcao/` (ignorado pelo Git): `estado.env` com as portas, `*.pid`, `logs/` e `uploads/`. O nome do projeto docker é `balcao-<pasta>-<hash do caminho>`, então o container e o volume do Postgres são separados. As portas preferem 4000/5173/5432 e caem para uma porta livre qualquer. Os endereços antes fixos nos dois lados foram para configuração: `PORT`, `CORS_ORIGIN` e `UPLOAD_DIR` na API; `WEB_PORT` no Vite; `VITE_API_URL` no front (lida só em `web/src/config/env.ts`). Cada processo roda no próprio grupo (`set -m`), e o `down` derruba o grupo inteiro. A seed virou idempotente (`upsert` de usuários e criação única dos chamados).

**Violações que já existiam, corrigidas e não escondidas.**
- G4: a camada `http/` falava direto com o Prisma e com repositórios. As rotas agora recebem os serviços por parâmetro (`routes/*.ts` exportam fábricas). Saúde e estatísticas ganharam `health-repository`, `stats-repository` e `StatsService`. A ligação das peças fica em `api/src/composition.ts`.
- G6: `HttpError` morava em `http/` e os serviços o importavam, e `AttachmentService` recebia o `Request` do Express. Surgiu o `AppError` em `domain/errors.ts` (a camada `http` o traduz) e o upload recebe o usuário e um `UploadedFile` próprio.
- G7: a rota de sugestão de resposta chamava `OpenAI` direto; agora usa `SuggestionService` e o cliente de IA (`createAiClient`).
- G5: `process.env` espalhado foi para `api/src/config/env.ts`; `import.meta.env` para `web/src/config/env.ts`. O cliente de IA recebe a configuração por parâmetro, então os testes unitários não precisam de variável de ambiente.
- G8: o front importava tipos de `api/src/domain/ticket`; os tipos foram redeclarados em `web/src/api/tickets.ts`.
- G9: `ticket-service` e `notification-service` se importavam; `formatTicketRef` foi para `domain/ticket.ts`.
- G10: removidos `api/src/utils/legacy-sla.ts`, `calculateSlaDeadline`, `formatCurrency`, e as dependências `lodash` (api) e `axios` (web), que não eram usadas.
- G1/G2: todos os `any` foram trocados por tipos de verdade (`Reply`, `TicketDetails`, `Attachment` no domínio, `Prisma.TicketWhereInput`, `unknown` nos erros), inclusive nos testes.

A API HTTP não mudou: mesmas rotas, corpos, status e códigos de erro.

**Documentação para agentes.** O `CLAUDE.md` antigo foi aposentado: citava `api/src/controllers/`, `app.ts`, `npm run migrate` e `api/tests/`, que não existem, e mandava usar `any`, `console.log` e `kill -9`. Hoje ele só aponta para o [AGENTS.md](AGENTS.md), um índice de até 60 linhas com os comandos reais, as contas da seed, as regras de camada e os links para o detalhe.

## O que foi verificado em execução

Rodado em clone limpo do fork, com duas cópias (clone + `git worktree add`) ao mesmo tempo, em macOS com Docker, Node 24 e npm 11:

- `npm run up` em clone novo sobe banco, migrations, seed, API, worker e front; rodar de novo sem derrubar funciona (seed idempotente, login do cliente OK).
- Com a copia-a no ar, a copia-b subiu com porta de front, API e banco próprios e pasta de anexos própria. Um chamado "Fatura em dobro, urgente" aberto na copia-a foi triado (`billing` / `urgent`) em poucos segundos, o anexo `.txt` ficou só na pasta da copia-a, e a copia-b não viu o chamado; um chamado igual na copia-b também foi triado.
- Suíte caixa-preta do repositório base (`blackbox/`): 51/51 contra a copia-a e 51/51 contra a copia-b, sem chave de IA.
- `npm run gates` passa (G1 a G12). `bash kit-gates/verificar.sh . "npm run gates"`: 19 de 19 violações barradas.
- Segundo conjunto próprio de violações, com nomes e formas diferentes das do kit (18 casos: `const { env } = process`, `import()` dinâmico de `@prisma/client`, ciclo de 3 arquivos, `console['log']`, dependência sem uso etc.): todos barrados com `ID arquivo` na lista final. Um caso expôs a lacuna da G5 com `import.meta['env']`, corrigida (incidente 5).
- Hook: commit com erro de tipo e commit com variável sem uso foram bloqueados; o HEAD não avançou.
- `git grep` por `eslint-disable`, `@ts-ignore`, `@ts-expect-error` e `@ts-nocheck` em `api/src` e `web/src`: nada. As configs só ignoram `node_modules`, `dist` e `coverage`.
- `npm run down` na copia-b não afetou a copia-a (saúde da API da copia-a continuou `ok`) e a copia-b subiu de novo sem erro.
- `AGENTS.md` tem 49 linhas; `CLAUDE.md` aponta para ele.

Dois defeitos do próprio harness apareceram e foram corrigidos nesta rodada: detecção de porta ocupada (incidente 4) e a lacuna da G5 (incidente 5).

Não verificado: o fluxo em navegador real (só `curl` e a resposta HTTP do front), Windows/WSL e uma máquina sem Docker em cache.

## Registro de incidentes

Erros dos agentes durante este trabalho e o que mudou no harness para não se repetirem: [docs/incidentes.md](docs/incidentes.md).
