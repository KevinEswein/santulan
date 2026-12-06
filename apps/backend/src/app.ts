import express from 'express'
import cors from 'cors'
import session from 'express-session'
import connectPgSimple from 'connect-pg-simple'
import type pg from 'pg'
import { env } from './env.js'
import { errorHandler } from './middleware/errorHandler.js'
import { requireClientHeader } from './middleware/requireClientHeader.js'
import { createAuthRouter } from './routes/auth.js'
import { createMembersRouter } from './routes/members.js'
import { createTrainingDaysRouter } from './routes/trainingDays.js'
import type { Db } from './db/client.js'

const PgSession = connectPgSimple(session)

export function createApp(db: Db, pool: pg.Pool): express.Express {
  const app = express()

  app.set('trust proxy', 1)
  app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }))
  app.use(requireClientHeader)
  app.use(express.json())
  app.use(
    session({
      store: new PgSession({ pool, tableName: 'session', createTableIfMissing: false }),
      secret: env.SESSION_SECRET,
      name: 'santulan.sid',
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        // In Produktion liegen Frontend (GitHub Pages) und Backend auf verschiedenen Sites:
        // Cross-Site-fetch schickt das Cookie nur mit 'none' (erfordert secure). Den CSRF-Schutz
        // übernimmt dann requireClientHeader.
        sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 1000 * 60 * 60 * 24 * 7,
      },
    }),
  )

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  app.use('/api/auth', createAuthRouter(db))
  app.use('/api/members', createMembersRouter(db))
  app.use('/api/training-days', createTrainingDaysRouter(db))

  // Phase D adds /api/import here.

  app.use(errorHandler)

  return app
}
