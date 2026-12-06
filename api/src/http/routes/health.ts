import { Router } from 'express'
import { logger } from '../../utils/logger'

export function healthRouter(checkDatabase: () => Promise<void>) {
  const router = Router()

  router.get('/', async (_req, res) => {
    try {
      await checkDatabase()
      res.json({ status: 'ok', db: 'ok' })
    } catch (err) {
      logger.info('health: banco fora', err)
      res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
    }
  })

  return router
}
