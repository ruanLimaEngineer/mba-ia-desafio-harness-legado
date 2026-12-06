import { buildApp } from './composition'
import { env } from './config/env'
import { logger } from './utils/logger'

const app = buildApp()

app.listen(env.PORT, () => {
  logger.info(`API rodando em http://localhost:${env.PORT}`)
})
