import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import type pg from 'pg'
import { createApp } from '../src/app.js'
import { clubs, users } from '../src/db/schema.js'
import { hashPassword } from '../src/auth/password.js'
import type { Db } from '../src/db/client.js'
import { createTestDb, truncateAll } from './setup.js'

describe('/api/members', () => {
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
    return club
  }

  async function loginAgent(app: ReturnType<typeof createApp>, username: string, password: string) {
    const agent = request.agent(app).set('X-Santulan-Client', '1')
    await agent.post('/api/auth/login').send({ username, password })
    return agent
  }

  it('rejects anonymous access', async () => {
    const app = createApp(db, pool)
    const res = await request(app).get('/api/members')
    expect(res.status).toBe(401)
  })

  it('lets a trainer create and list members', async () => {
    const club = await seedClub('SV Eins')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')

    const createRes = await trainer.post('/api/members').send({ name: 'Anna' })
    expect(createRes.status).toBe(201)
    expect(createRes.body).toMatchObject({ name: 'Anna', archived: false })

    const listRes = await trainer.get('/api/members')
    expect(listRes.status).toBe(200)
    expect(listRes.body).toEqual([{ id: createRes.body.id, name: 'Anna', archived: false }])
  })

  it('lets a member account read but not create members', async () => {
    const club = await seedClub('SV Zwei')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')
    await trainer.post('/api/members').send({ name: 'Bruno' })

    const member = await loginAgent(app, `${club.name}-member`, 'geheim456')
    const listRes = await member.get('/api/members')
    expect(listRes.status).toBe(200)
    expect(listRes.body).toHaveLength(1)

    const createRes = await member.post('/api/members').send({ name: 'Clara' })
    expect(createRes.status).toBe(403)
  })

  it('rejects an empty name', async () => {
    const club = await seedClub('SV Drei')
    const app = createApp(db, pool)
    const trainer = await loginAgent(app, `${club.name}-trainer`, 'geheim123')
    const res = await trainer.post('/api/members').send({ name: '   ' })
    expect(res.status).toBe(400)
  })

  it('scopes the member list per club', async () => {
    const clubA = await seedClub('SV Vier')
    const clubB = await seedClub('SV Fuenf')
    const app = createApp(db, pool)
    const trainerA = await loginAgent(app, `${clubA.name}-trainer`, 'geheim123')
    const trainerB = await loginAgent(app, `${clubB.name}-trainer`, 'geheim123')

    await trainerA.post('/api/members').send({ name: 'A-Spieler' })
    await trainerB.post('/api/members').send({ name: 'B-Spieler' })

    const listA = await trainerA.get('/api/members')
    expect(listA.body.map((m: { name: string }) => m.name)).toEqual(['A-Spieler'])
    const listB = await trainerB.get('/api/members')
    expect(listB.body.map((m: { name: string }) => m.name)).toEqual(['B-Spieler'])
  })

  it('renames and archives a member, and 404s on a foreign id', async () => {
    const clubA = await seedClub('SV Sechs')
    const clubB = await seedClub('SV Sieben')
    const app = createApp(db, pool)
    const trainerA = await loginAgent(app, `${clubA.name}-trainer`, 'geheim123')
    const trainerB = await loginAgent(app, `${clubB.name}-trainer`, 'geheim123')

    const created = await trainerA.post('/api/members').send({ name: 'Dora' })
    const id = created.body.id

    const renamed = await trainerA.patch(`/api/members/${id}`).send({ name: 'Doris' })
    expect(renamed.status).toBe(200)
    expect(renamed.body.name).toBe('Doris')

    const archived = await trainerA.patch(`/api/members/${id}`).send({ archived: true })
    expect(archived.status).toBe(200)
    expect(archived.body.archived).toBe(true)

    const foreign = await trainerB.patch(`/api/members/${id}`).send({ name: 'Eve' })
    expect(foreign.status).toBe(404)
  })
})
