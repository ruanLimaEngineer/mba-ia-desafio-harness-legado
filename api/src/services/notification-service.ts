import { formatTicketRef } from '../domain/ticket'
import { logger } from '../utils/logger'

export function notifyAssignee(ticket: { id: string; title: string }, assigneeId: string) {
  logger.info(`[notificacao] chamado ${formatTicketRef(ticket)} atribuido para ${assigneeId}`)
}
