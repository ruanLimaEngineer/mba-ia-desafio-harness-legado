#!/usr/bin/env node
// Comando único dos gates do Balcão: roda TODAS as verificações (sem parar na primeira
// falha) e termina com uma linha por violação: "<ID da regra> <arquivo> <detalhe>".
// Sai com código diferente de zero se qualquer regra falhar ou se uma ferramenta não rodar.
//
// Uso:
//   node scripts/gates.mjs                  # todas as regras
//   node scripts/gates.mjs --only G1,G2     # só os verificadores de tipo e lint (usado pelo hook)
//
// Verificador -> regras que ele cobre:
//   tsc            G1
//   eslint         G2, G5, G11
//   vitest         G3
//   dependency-cruiser  G4, G6, G7, G8, G9, G12
//   knip           G10
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BIN = (...parts) => path.join(...parts, 'node_modules', '.bin')
const toPosix = (p) => p.split(path.sep).join('/')
const rel = (abs) => toPosix(path.relative(ROOT, abs))

function run(cmd, args, cwd) {
  return new Promise((resolve) => {
    if (!fs.existsSync(cmd)) {
      resolve({ code: 127, stdout: '', stderr: `binário não encontrado: ${rel(cmd)} (rode "npm run up" ou "npm ci" na pasta correspondente)` })
      return
    }
    const child = spawn(cmd, args, { cwd, env: process.env })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    child.on('error', (err) => resolve({ code: 127, stdout, stderr: String(err) }))
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }))
  })
}

function parseJson(text) {
  const start = text.indexOf('{')
  const startArray = text.indexOf('[')
  const from = [start, startArray].filter((i) => i >= 0).sort((a, b) => a - b)[0]
  if (from === undefined) throw new Error('saída sem JSON')
  return JSON.parse(text.slice(from))
}

// ---------------------------------------------------------------- verificadores

async function checkTypes() {
  const violations = []
  const failures = []
  for (const pkg of ['api', 'web']) {
    const cwd = path.join(ROOT, pkg)
    const res = await run(path.join(BIN(cwd), 'tsc'), ['--noEmit', '-p', '.', '--pretty', 'false'], cwd)
    const lines = `${res.stdout}\n${res.stderr}`.split('\n').filter(Boolean)
    const parsed = lines
      .map((l) => /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(l))
      .filter(Boolean)
    parsed.forEach((m) => violations.push({ id: 'G1', file: `${pkg}/${toPosix(m[1])}:${m[2]}`, detail: `${m[4]} ${m[5]}` }))
    if (res.code !== 0 && parsed.length === 0) {
      if (res.code === 127) failures.push({ id: 'G1', detail: `tsc (${pkg}) não executou: ${res.stderr.trim()}` })
      else violations.push({ id: 'G1', file: `${pkg}/tsconfig.json`, detail: lines.slice(0, 2).join(' | ') })
    }
  }
  return { violations, failures }
}

const SUPPRESSION = /eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck/

function scanSuppressions() {
  const violations = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(full)
      } else if (/\.(ts|tsx|mts)$/.test(entry.name)) {
        fs.readFileSync(full, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            if (SUPPRESSION.test(line)) {
              violations.push({ id: 'G2', file: `${rel(full)}:${i + 1}`, detail: 'comentário de supressão não é permitido' })
            }
          })
      }
    }
  }
  for (const dir of ['api/src', 'web/src']) {
    const full = path.join(ROOT, dir)
    if (fs.existsSync(full)) walk(full)
  }
  return violations
}

async function checkLint() {
  const res = await run(path.join(BIN(ROOT), 'eslint'), ['--format', 'json', 'api', 'web'], ROOT)
  const violations = scanSuppressions()
  const failures = []
  let report
  try {
    report = parseJson(res.stdout)
  } catch {
    failures.push({ id: 'G2', detail: `eslint não executou: ${(res.stderr || res.stdout).trim().slice(0, 300)}` })
    return { violations, failures }
  }
  for (const f of report) {
    for (const m of f.messages) {
      let id = 'G2'
      if (m.ruleId === 'no-restricted-syntax' && m.message.startsWith('G5')) id = 'G5'
      else if (m.ruleId === 'no-console') id = 'G11'
      violations.push({ id, file: `${rel(f.filePath)}:${m.line}`, detail: `${m.ruleId ?? 'erro'}: ${m.message}` })
    }
  }
  return { violations, failures }
}

async function checkTests() {
  const cwd = path.join(ROOT, 'api')
  const out = path.join(os.tmpdir(), `balcao-vitest-${process.pid}.json`)
  const res = await run(path.join(BIN(cwd), 'vitest'), ['run', '--reporter=json', `--outputFile=${out}`], cwd)
  const violations = []
  const failures = []
  let report
  try {
    report = JSON.parse(fs.readFileSync(out, 'utf8'))
  } catch {
    failures.push({ id: 'G3', detail: `vitest não executou: ${(res.stderr || res.stdout).trim().slice(0, 300)}` })
    return { violations, failures }
  } finally {
    fs.rmSync(out, { force: true })
  }
  for (const suite of report.testResults ?? []) {
    if (suite.status !== 'failed') continue
    const failed = (suite.assertionResults ?? []).filter((t) => t.status === 'failed').map((t) => t.fullName)
    violations.push({
      id: 'G3',
      file: rel(suite.name),
      detail: failed.length ? `teste falhou: ${failed.join('; ')}` : `suíte falhou: ${(suite.message || '').split('\n')[0]}`,
    })
  }
  if (res.code !== 0 && violations.length === 0) {
    failures.push({ id: 'G3', detail: 'vitest terminou com erro sem indicar teste falho' })
  }
  return { violations, failures }
}

async function checkArchitecture() {
  const res = await run(
    path.join(BIN(ROOT), 'depcruise'),
    ['--config', '.dependency-cruiser.cjs', '--output-type', 'json', 'api/src', 'api/test', 'api/prisma', 'web/src'],
    ROOT,
  )
  const violations = []
  const failures = []
  let report
  try {
    report = parseJson(res.stdout)
  } catch {
    failures.push({ id: 'G4', detail: `dependency-cruiser não executou: ${(res.stderr || res.stdout).trim().slice(0, 300)}` })
    return { violations, failures }
  }
  const seen = new Set()
  const add = (id, file, detail) => {
    const key = `${id}|${file}|${detail}`
    if (!seen.has(key)) {
      seen.add(key)
      violations.push({ id, file, detail })
    }
  }
  for (const v of report.summary?.violations ?? []) {
    const id = v.rule.name
    if (v.type === 'cycle') {
      const members = (v.cycle ?? []).map((c) => (typeof c === 'string' ? c : c.name))
      const files = new Set([v.from, ...members])
      files.forEach((file) => add(id, file, `import circular: ${[v.from, ...members].join(' -> ')}`))
    } else {
      add(id, v.from, `importa ${v.to}`)
    }
  }
  return { violations, failures }
}

async function checkUnused() {
  const violations = []
  const failures = []
  for (const pkg of ['api', 'web']) {
    const cwd = path.join(ROOT, pkg)
    const res = await run(
      path.join(BIN(ROOT), 'knip'),
      ['--reporter', 'json', '--include', 'files,dependencies,exports,types,nsExports,nsTypes'],
      cwd,
    )
    let report
    try {
      report = parseJson(res.stdout)
    } catch {
      failures.push({ id: 'G10', detail: `knip (${pkg}) não executou: ${(res.stderr || res.stdout).trim().slice(0, 300)}` })
      continue
    }
    for (const issue of report.issues ?? []) {
      const file = `${pkg}/${toPosix(issue.file)}`
      for (const key of ['dependencies', 'devDependencies', 'optionalPeerDependencies']) {
        for (const d of issue[key] ?? []) {
          violations.push({ id: 'G10', file: `${pkg}/package.json`, detail: `dependência sem uso: ${d.name}` })
        }
      }
      for (const f of issue.files ?? []) {
        violations.push({ id: 'G10', file, detail: `arquivo sem uso (${f.name ?? ''})`.replace(' ()', '') })
      }
      for (const key of ['exports', 'nsExports']) {
        for (const e of issue[key] ?? []) violations.push({ id: 'G10', file, detail: `export sem uso: ${e.name}` })
      }
      for (const key of ['types', 'nsTypes']) {
        for (const t of issue[key] ?? []) violations.push({ id: 'G10', file, detail: `tipo exportado sem uso: ${t.name}` })
      }
    }
  }
  return { violations, failures }
}

const CHECKERS = [
  { name: 'tipos (tsc)', rules: ['G1'], fn: checkTypes },
  { name: 'lint, env e console (eslint)', rules: ['G2', 'G5', 'G11'], fn: checkLint },
  { name: 'testes unitários (vitest)', rules: ['G3'], fn: checkTests },
  { name: 'arquitetura (dependency-cruiser)', rules: ['G4', 'G6', 'G7', 'G8', 'G9', 'G12'], fn: checkArchitecture },
  { name: 'código morto (knip)', rules: ['G10'], fn: checkUnused },
]

// ---------------------------------------------------------------- execução

const onlyIndex = process.argv.indexOf('--only')
const only = onlyIndex >= 0 ? process.argv[onlyIndex + 1].split(',').map((r) => r.trim().toUpperCase()) : null
const selected = CHECKERS.filter((c) => !only || c.rules.some((r) => only.includes(r)))

const started = Date.now()
const results = await Promise.all(
  selected.map(async (checker) => {
    const t0 = Date.now()
    try {
      return { checker, ...(await checker.fn()), seconds: ((Date.now() - t0) / 1000).toFixed(1) }
    } catch (err) {
      return {
        checker,
        violations: [],
        failures: [{ id: checker.rules[0], detail: `erro inesperado no verificador: ${err.message}` }],
        seconds: ((Date.now() - t0) / 1000).toFixed(1),
      }
    }
  }),
)

console.log('== Gates do Balcão ==')
for (const r of results) {
  const bad = r.violations.length + r.failures.length
  console.log(`${bad === 0 ? 'ok    ' : 'FALHOU'} ${r.checker.rules.join('/')}  ${r.checker.name}  (${r.violations.length} violações, ${r.seconds}s)`)
}

const lines = []
for (const r of results) {
  for (const f of r.failures) lines.push(`${f.id} (verificador) ${f.detail}`)
  for (const v of r.violations) lines.push(`${v.id} ${v.file} ${v.detail}`)
}
lines.sort((a, b) => {
  const num = (l) => Number(/^G(\d+)/.exec(l)?.[1] ?? 0)
  return num(a) - num(b) || a.localeCompare(b)
})

console.log('\n== Violações ==')
if (lines.length === 0) {
  console.log('(nenhuma)')
} else {
  lines.forEach((l) => console.log(l))
}

const total = ((Date.now() - started) / 1000).toFixed(1)
if (lines.length === 0) {
  console.log(`\ngates: APROVADO (${total}s)`)
  process.exit(0)
}
console.log(`\ngates: REPROVADO (${lines.length} violações, ${total}s)`)
process.exit(1)
