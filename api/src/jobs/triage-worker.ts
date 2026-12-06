import { env } from '../config/env'
import { createAiClient } from '../integrations/ai-client'
import { ticketRepository } from '../repositories/ticket-repository'
import { logger } from '../utils/logger'

const ai = createAiClient({ mode: env.AI_MODE, apiKey: env.OPENAI_API_KEY })
const interval = env.TRIAGE_INTERVAL_MS

async function runOnce() {
  const tickets = await ticketRepository.listPendingTriage(10)

  for (const ticket of tickets) {
    try {
      const result = await ai.classifyTicket(ticket)
      await ticketRepository.update(ticket.id, {
        category: result.category,
        priority: result.priority,
        triageStatus: 'done',
      })
      logger.info(`chamado ${ticket.id} triado: ${result.category}/${result.priority}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      logger.info(`falha na triagem do chamado ${ticket.id}: ${message}`)
      await ticketRepository.update(ticket.id, { triageStatus: 'failed' })
    }
  }
}

async function loop() {
  try {
    await runOnce()
  } catch (err) {
    logger.info('erro no worker', err)
  }
  setTimeout(loop, interval)
}

logger.info(`worker de triagem rodando a cada ${interval}ms`)
void loop()
