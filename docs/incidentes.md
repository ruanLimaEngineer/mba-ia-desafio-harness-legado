# Registro de incidentes

Erros reais do agente (Claude Code) durante a construção deste harness, o que mudou para não se repetirem e o commit dessa mudança. Os três foram percebidos antes do primeiro commit dos gates, plantando violações à mão; por isso o commit citado já traz a versão corrigida.

Observação: o `kit-gates/verificar.sh` ainda não foi rodado contra este repositório (fica para a fase de refino).

## 1. dependency-cruiser excluía o `node_modules` e G4, G6 e G7 passavam em branco

- **O que aconteceu:** a primeira versão de `.dependency-cruiser.cjs` tinha `options.exclude` com `node_modules`. Com isso os imports de pacotes (`@prisma/client`, `express`, `openai`) saíam do grafo e as regras que apontam para eles nunca disparavam. O comando de gates passava limpo.
- **Como foi percebido:** um arquivo plantado à mão em `api/src/http/` importando `@prisma/client` não foi barrado, enquanto o G8 (import relativo) foi.
- **Mudança no harness:** `exclude` passou a ignorar só `dist`; `doNotFollow` continua em `node_modules` (não entra nos pacotes, mas registra a dependência). Além disso, o `AGENTS.md` ganhou a regra "mexeu na configuração de um gate, rode `bash kit-gates/verificar.sh . "npm run gates"`", porque opção errada desliga regra sem avisar.
- **Commits:** `4263e26` (configuração corrigida) e `743f29a` (regra no AGENTS.md e no README).

## 2. O gate G10 ignorava arquivos sem uso

- **O que aconteceu:** o `scripts/gates.mjs` lia os arquivos sem uso do campo `files` da raiz do JSON do knip. Na saída do knip 6 eles vêm em `issues[].files`. O resultado: arquivo plantado sem nenhum import não era reportado; só export, tipo e dependência sem uso apareciam.
- **Como foi percebido:** plantar cinco arquivos soltos e uma dependência sem uso reportou só a dependência.
- **Mudança no harness:** o `gates.mjs` passou a ler `issues[].files` e a reportar `G10 <arquivo> arquivo sem uso`.
- **Commit:** `4263e26`.

## 3. `git checkout -- <arquivo>` desfez trabalho não commitado

- **O que aconteceu:** para limpar o `package.json` depois de plantar uma dependência de teste, o agente rodou `git checkout -- api/package.json`. O comando também descartou a remoção do `lodash` (dependência sem uso), que ainda não estava commitada. A dependência voltou sem aviso e só foi notada na conferência do `git status`.
- **Mudança no harness:** o `AGENTS.md` (seção Cuidados) proíbe `git checkout -- <arquivo>` e `git stash` para desfazer teste, manda commitar antes de plantar violações e desfazer só o que foi plantado. Plantar violação passou a ser feito por `scripts/exemplo-violacao.sh`, que cria e remove apenas os arquivos do exemplo e não toca em nenhum arquivo versionado.
- **Commits:** `743f29a` (regra no AGENTS.md) e `4263e26` (`scripts/exemplo-violacao.sh`).
