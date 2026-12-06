import express from 'express'
import cors from 'cors'
import { AttachmentService } from '../services/attachment-service'
import { AuthService } from '../services/auth-service'
import { StatsService } from '../services/stats-service'
import { SuggestionService } from '../services/suggestion-service'
import { TicketService } from '../services/ticket-service'
import { errorHandler, notFoundHandler } from './errors'
import { attachmentsRouter } from './routes/attachments'
import { authRouter } from './routes/auth'
import { healthRouter } from './routes/health'
import { statsRouter } from './routes/stats'
import { ticketsRouter } from './routes/tickets'

export type AppDependencies = {
  corsOrigin: string
  checkDatabase: () => Promise<void>
  authService: AuthService
  ticketService: TicketService
  attachmentService: AttachmentService
  suggestionService: SuggestionService
  statsService: StatsService
}

export function createApp(deps: AppDependencies) {
  const app = express()

  app.use(cors({ origin: deps.corsOrigin }))
  app.use(express.json())

  app.use('/api/health', healthRouter(deps.checkDatabase))
  app.use('/api/auth', authRouter(deps.authService))
  app.use('/api/tickets', ticketsRouter(deps.ticketService, deps.attachmentService, deps.suggestionService))
  app.use('/api/attachments', attachmentsRouter(deps.attachmentService))
  app.use('/api/stats', statsRouter(deps.statsService))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
