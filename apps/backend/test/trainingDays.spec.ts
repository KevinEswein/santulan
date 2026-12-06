import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import type pg from 'pg'
import { createApp } from '../src/app.js'
import { clubs, users, members } from '../src/db/schema.js'
import { hashPassword } from '../src/auth/password.js'
import type { Db } from '../src/db/client.js'
import { createTestDb, truncateAll } from './setup.js'

describe('/api/training-days', () => {
  let db: Db
  let pool: pg.Pool

  beforeAll(async () => {
    ;({ db, pool } = await createTestDb())
  })

  afterEach(async () => {
    await truncateAll(pool)
  })

  afterAll(async () => {
    await pool.end()
  })

  async function seedClub(clubName: string) {
    const [club] = await db.insert(clubs).values({ name: clubName }).returning()
    await db.insert(users).values({
      clubId: club.id,
      username: `${clubName}-trainer`,
      passwordHash: await hashPassword('geheim123'),
      role: 'trainer',
    })
    await db.insert(users).values({
      clubId: club.id,
      username: `${clubName}-member`,
      passwordHash: await hashPassword('geheim456'),
      role: 'member',
    })
    const playerRows = await db
      .insert(members)
      .values(
        Array.from({ length: 4 }, (_, i) => ({ clubId: club.id, name: `Spieler ${i + 1}` })),
      )
      .returning()
    return { club, players: playerRows.map((p) => p.id) }
  }

  async function loginAgent(app: ReturnType<typeof createApp>, username: string, password: string) {
    const agent = request.agent(app).set('X-Santulan-Client', '1')
    await agent.post('/api/auth/login').send({ username, password })
    return agent
  }

  it('rejects anonymous access', async () => {
    const app = createApp(db, pool)
    const res = await request(app).get('/api/training-days/current')
    expect(res.status).toBe(401)
  })

  it('returns null when no day is running', async () => {
    const { club } = await seedClub('SV Acht')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')
    const res = await trainer.get('/api/training-days/current')
    expect(res.status).toBe(200)
    expect(res.body).toBeNull()
  })

  it('starts a day and rejects a second one while running', async () => {
    const { club } = await seedClub('SV Neun')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')

    const started = await trainer.post('/api/training-days').send({ date: '2026-11-19', fieldCount: 3 })
    expect(started.status).toBe(201)
    expect(started.body).toMatchObject({
      date: '2026-11-19',
      fieldCount: 3,
      status: 'running',
      strengthOrder: [],
      rounds: [],
    })

    const second = await trainer.post('/api/training-days').send({ date: '2026-11-20', fieldCount: 2 })
    expect(second.status).toBe(409)

    const current = await trainer.get('/api/training-days/current')
    expect(current.body.id).toBe(started.body.id)
  })

  it('403s a member account trying to start a day', async () => {
    const { club } = await seedClub('SV Zehn')
    const app = createApp(db, pool)
    const member = await loginAgent(app, `${club.name}-member`, 'geheim456')
    const res = await member.post('/api/training-days').send({ date: '2026-11-19', fieldCount: 2 })
    expect(res.status).toBe(403)
  })

  it('updates field count and strength order', async () => {
    const { club, players } = await seedClub('SV Elf')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')
    const started = await trainer.post('/api/training-days').send({ date: '2026-11-19', fieldCount: 1 })
    const id = started.body.id

    const fieldRes = await trainer.patch(`/api/training-days/${id}/field-count`).send({ fieldCount: 4 })
    expect(fieldRes.status).toBe(200)
    expect(fieldRes.body.fieldCount).toBe(4)

    const orderRes = await trainer
      .put(`/api/training-days/${id}/strength-order`)
      .send({ strengthOrder: players })
    expect(orderRes.status).toBe(200)
    expect(orderRes.body.strengthOrder).toEqual(players)
  })

  it('confirms a round with courts and singles, then undoes it', async () => {
    const { club, players } = await seedClub('SV Zwoelf')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')
    const started = await trainer.post('/api/training-days').send({ date: '2026-11-19', fieldCount: 1 })
    const id = started.body.id
    await trainer.put(`/api/training-days/${id}/strength-order`).send({ strengthOrder: players })

    const confirmed = await trainer.post(`/api/training-days/${id}/rounds`).send({
      courts: [{ fieldNumber: 1, teamA: [players[0], players[1]], teamB: [players[2], players[3]] }],
      pausedPlayerIds: [],
    })
    expect(confirmed.status).toBe(201)
    expect(confirmed.body.rounds).toHaveLength(1)
    expect(confirmed.body.rounds[0].courts).toEqual([
      { fieldNumber: 1, teamA: [players[0], players[1]], teamB: [players[2], players[3]] },
    ])
    expect(confirmed.body.rounds[0].singles).toBeUndefined()

    const undone = await trainer.delete(`/api/training-days/${id}/rounds/last`)
    expect(undone.status).toBe(200)
    expect(undone.body.rounds).toHaveLength(0)
  })

  it('finishes a day and moves it out of /current into the finished list', async () => {
    const { club } = await seedClub('SV Dreizehn')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')
    const started = await trainer.post('/api/training-days').send({ date: '2026-11-19', fieldCount: 1 })
    const id = started.body.id

    const finished = await trainer.post(`/api/training-days/${id}/finish`)
    expect(finished.status).toBe(200)
    expect(finished.body.status).toBe('finished')

    const current = await trainer.get('/api/training-days/current')
    expect(current.body).toBeNull()

    const list = await trainer.get('/api/training-days')
    expect(list.body.map((d: { id: string }) => d.id)).toEqual([id])

    const restarted = await trainer.post('/api/training-days').send({ date: '2026-11-20', fieldCount: 2 })
    expect(restarted.status).toBe(201)
  })

  it('404s when acting on another club’s training day', async () => {
    const clubA = await seedClub('SV Vierzehn')
    const clubB = await seedClub('SV Fuenfzehn')
    const app = createApp(db, pool)
    const trainerA = await loginAgent(app, `${clubA.club.name}-trainer`, 'geheim123')
    const trainerB = await loginAgent(app, `${clubB.club.name}-trainer`, 'geheim123')

    const started = await trainerA.post('/api/training-days').send({ date: '2026-11-19', fieldCount: 1 })
    const id = started.body.id

    const res = await trainerB.patch(`/api/training-days/${id}/field-count`).send({ fieldCount: 2 })
    expect(res.status).toBe(404)
  })
})
