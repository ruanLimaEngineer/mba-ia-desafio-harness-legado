/**
 * Erro de negócio. Carrega o status HTTP e o código que a API devolve, mas não
 * depende de nada da camada http: serviços lançam, a camada http traduz.
 */
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
