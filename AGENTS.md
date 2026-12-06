# AGENTS.md — Balcão

Central de chamados: API (Express + Prisma), worker de triagem e front (React + Vite).
Responda em português. Este arquivo é só o índice; o detalhe está nos links no fim.

## Subir, derrubar e provar que não quebrou
- Subir tudo (banco, migrations, seed, API, worker, front): `npm run up`
  Informa endereços, banco e pasta de anexos da cópia. Pode rodar de novo sem derrubar.
- Derrubar só esta cópia: `npm run down` (`npm run down -- --purge` apaga banco e anexos)
- Gates (um comando, lista `ID arquivo` por violação, sai != 0 se falhar): `npm run gates`
- Só tipos e lint (é o que o hook de pre-commit roda): `npm run gates:fast`
- Testes unitários: `cd api && npm test` (sem banco)
- Caixa-preta (contrato da API): `cd blackbox && npm ci && API_URL=<url da API> npm test`
- O que `npm run up` imprime é a verdade: portas, banco e anexos mudam por cópia/worktree.
  Nunca assuma 4000, 5173 ou 5432.

## Contas da seed
admin `admin@balcao.dev` / `Admin@123` · atendente `agente@balcao.dev` / `Agente@123`
· cliente `cliente@balcao.dev` / `Cliente@123`. A seed é idempotente.

## Regras de camada (api/src) — os gates barram o desvio
- `http/` fala só com `services/`. Nunca importa `repositories/` nem `@prisma/client` (G4).
- `services/` não importa express, multer nem nada de `http/`, nem tipos (G6).
  Erros de negócio: `AppError` em `domain/errors.ts`; a camada http traduz.
- `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` (G5).
- O pacote `openai` só em `integrations/` (G7). `web/` nunca importa `api/` (G8).
- Sem import circular (G9) e sem código morto: arquivo, export, tipo ou dependência (G10).
- `domain/` não importa nenhuma outra camada (G12). Sem `console.log`: use `utils/logger` (G11).
- Tipos e lint sem `any`, sem `@ts-ignore` e sem `eslint-disable` (G1, G2).
- Ligação das peças (repositórios -> serviços -> app): só em `api/src/composition.ts`.

## Fluxo de trabalho
1. `npm run up` e confira os endereços impressos.
2. Mude o código. Ao terminar: `npm run gates` e `cd api && npm test`.
3. Se mexer na configuração de um gate, rode `bash kit-gates/verificar.sh . "npm run gates"`:
   opção errada desliga uma regra sem avisar.
4. Commit curto. O hook roda tipos e lint e bloqueia o commit se falharem.

## Cuidados
- Não mude a API HTTP (rotas, corpos, status, códigos de erro): a suíte `blackbox/` é o contrato.
- Nunca use `git checkout -- <arquivo>` nem `git stash` para "desfazer" teste: perde trabalho
  não commitado. Commite antes de plantar violações e desfaça com `git restore` só do que plantou.
- `api/.env` é gerado pelo `npm run up` e não vai para o Git.

## Onde está o detalhe
- Como rodar, gates e decisões: `README.md`
- Regras próprias G11/G12 e exemplos de violação: `README.md` (seção Gates) e `gates/exemplos/`
- Erros já cometidos e o que mudou no harness: `docs/incidentes.md`
- Enunciado original do desafio: `ENUNCIADO.md`
