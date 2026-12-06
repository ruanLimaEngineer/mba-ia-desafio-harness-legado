/** Único ponto de saída de logs da API (a regra G11 proíbe console.log). */
export const logger = {
  info: (...args: unknown[]) => console.info(...args),
  error: (...args: unknown[]) => console.error(...args),
}
