# Registro de incidentes

Erros reais do agente (Claude Code) durante a construção deste harness, o que mudou para não se repetirem e o commit dessa mudança. Os três primeiros foram percebidos antes do primeiro commit dos gates, plantando violações à mão; por isso o commit citado já traz a versão corrigida. Os incidentes 4 e 5 foram observados na rodada de testes com execução real (duas cópias subindo ao mesmo tempo, kit-gates e segundo conjunto de violações), e cada um tem o seu commit de correção.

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

## 4. A segunda cópia achava a porta do front livre e "subia" sobre o front da primeira

- **O que aconteceu:** `port_free` testava a porta com um `listen` em `::`. O vite da copia-a escuta só em `[::1]:5173`, e no macOS esse `listen` não acusa conflito. A copia-b escolheu 5173 também; o vite dela morreu com `EADDRINUSE`, mas `wait_for` fez `curl` em `localhost:5173`, recebeu a resposta do front da copia-a e o `npm run up` terminou com sucesso informando um front que não era dela.
- **Como foi percebido:** subir a copia-b (worktree) com a copia-a no ar: o `estado.env` das duas tinha `WEB_PORT=5173` e o `web.log` da copia-b terminava em `EADDRINUSE`.
- **Mudança no harness:** `port_free` passou a tentar conectar em `127.0.0.1` e `::1` antes de fazer o `bind`; `wait_for` passou a confirmar que o processo (pid) desta cópia continua vivo, e falha com o caminho do log se ele morreu. Depois da correção as duas cópias sobem com portas diferentes (front e API) e a mesma subida pode ser repetida.
- **Commit:** `a69ac0b`.

## 5. A regra G5 do front não pegava `import.meta['env']` nem `const m = import.meta`

- **O que aconteceu:** o seletor do ESLint para `import.meta.env` só casava acesso com ponto. Com colchetes (`import.meta['env']`) ou guardando `import.meta` numa variável, o gate passava em branco (só o G10 reclamava do arquivo sem uso). O kit-gates, que usa só a forma com ponto, não mostrava isso.
- **Como foi percebido:** o segundo conjunto de violações próprio (formas diferentes das do kit) deixou `G5 import.meta.env com colchetes no front` sem linha de violação.
- **Mudança no harness:** `eslint.config.mjs` ganhou seletores para o acesso com colchetes e para `const m = import.meta`. O segundo conjunto (18 casos mais o alias) passou inteiro e o kit continua 19/19.
- **Commit:** `eca39b4`.
