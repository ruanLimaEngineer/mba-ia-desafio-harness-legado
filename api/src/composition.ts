import { env } from './config/env'
import { createApp } from './http/app'
import { createAiClient } from './integrations/ai-client'
import { attachmentRepository } from './repositories/attachment-repository'
import { pingDatabase } from './repositories/health-repository'
import { replyRepository } from './repositories/reply-repository'
import { statsRepository } from './repositories/stats-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { StatsService } from './services/stats-service'
import { SuggestionService } from './services/suggestion-service'
import { TicketService } from './services/ticket-service'

/** Composition root: o único lugar que liga repositórios, serviços e a camada http. */
export function buildApp() {
  const ticketService = new TicketService(ticketRepository, replyRepository)
  const ai = createAiClient({ mode: env.AI_MODE, apiKey: env.OPENAI_API_KEY })

  return createApp({
    corsOrigin: env.CORS_ORIGIN,
    checkDatabase: pingDatabase,
    authService: new AuthService(userRepository),
    ticketService,
    attachmentService: new AttachmentService(attachmentRepository, ticketService, env.UPLOAD_DIR),
    suggestionService: new SuggestionService(ticketService, userRepository, ai),
    statsService: new StatsService(statsRepository),
  })
}
