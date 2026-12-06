// Gates G4, G6, G7, G8, G9 e G12. Lido por scripts/gates.mjs.
// tsPreCompilationDeps: true faz imports só de tipo (import type) contarem como dependência.
module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'A camada http não importa repositories.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: '^api/src/repositories/' },
    },
    {
      name: 'G4',
      comment: 'A camada http não importa @prisma/client.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: 'node_modules/(@prisma/client|\\.prisma/client)' },
    },
    {
      name: 'G6',
      comment: 'Serviços não conhecem a camada http.',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: '^api/src/http/' },
    },
    {
      name: 'G6',
      comment: 'Serviços não importam express nem multer (nem os tipos deles).',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: 'node_modules/(@types/)?(express|multer|express-serve-static-core)/' },
    },
    {
      name: 'G7',
      comment: 'O pacote openai só é importado em api/src/integrations/.',
      severity: 'error',
      from: { pathNot: '^api/src/integrations/' },
      to: { path: 'node_modules/openai/' },
    },
    {
      name: 'G8',
      comment: 'O front não importa arquivos da API (nem tipos).',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9',
      comment: 'Sem import circular.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'G12',
      comment: 'O domínio é a base: não importa nenhuma outra camada.',
      severity: 'error',
      from: { path: '^api/src/domain/' },
      to: { path: '^api/src/(config|http|integrations|jobs|repositories|services|utils)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    exclude: { path: '(^|/)dist/' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.mts', '.js', '.mjs', '.cjs', '.json', '.d.ts'],
    },
  },
}
