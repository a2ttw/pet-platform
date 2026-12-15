import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';
import { pool } from '../db/pool';
import { hashPassword } from '../common/security';

const app = createApp();
const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

async function confirmTraits(petId: string) {
  await pool.query(
    `UPDATE verification SET comment_status = 'CONFIRMED', vaccination_status = 'CONFIRMED',
       sterilization_status = 'CONFIRMED', training_status = 'CONFIRMED'
      WHERE id = (SELECT verification_id FROM pet WHERE id = $1)`,
    [petId],
  );
}

describe('API seam: /api/v1', () => {
  it('GET /health reports database up', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('GET /api/v1/catalog returns paginated envelope with pages', async () => {
    const response = await request(app).get('/api/v1/catalog?page=1&limit=20');
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('items');
    expect(response.body).toHaveProperty('total');
    expect(response.body).toHaveProperty('pages');
  });

  it('register -> duplicate is 409 -> login before confirmation is 401', async () => {
    const email = `test-${unique()}@example.com`;
    const payload = { email, password: 'password123', name: 'Тест', consent: true };
    const created = await request(app).post('/api/v1/auth/register').send(payload);
    expect(created.status).toBe(201);

    const duplicate = await request(app).post('/api/v1/auth/register').send(payload);
    expect(duplicate.status).toBe(409);

    const login = await request(app).post('/api/v1/auth/login').send({ email, password: payload.password });
    expect(login.status).toBe(401);
  });

  it('non-admin cannot access moderation queue', async () => {
    const email = `user-${unique()}@example.com`;
    await request(app).post('/api/v1/auth/register').send({
      email, password: 'password123', name: 'Обычный', consent: true,
    });
    await pool.query(`UPDATE "user" SET email_confirmed_at = now() WHERE email = $1`, [email]);
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'password123' });
    expect(login.status).toBe(200);

    const queue = await request(app)
      .get('/api/v1/moderation/queue')
      .set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(queue.status).toBe(403);
  });

  it('admin can publish a listing and it appears in public catalog', async () => {
    const adminEmail = `admin-${unique()}@example.com`;
    const hash = await hashPassword('password123');
    const role = await pool.query<{ id: string }>("SELECT id FROM role WHERE name = 'ADMIN'");
    const created = await pool.query<{ id: string }>(
      `INSERT INTO "user" (email, role_id, password_hash, name, email_confirmed_at, consent_pd_at)
       VALUES ($1, $2, $3, 'Админ', now(), now()) RETURNING id`,
      [adminEmail, role.rows[0].id, hash],
    );
    const login = await request(app).post('/api/v1/auth/login').send({ email: adminEmail, password: 'password123' });
    expect(login.status).toBe(200);
    const token = login.body.accessToken;

    const breed = await pool.query<{ id: string }>(
      `SELECT b.id FROM breed b JOIN species s ON s.id = b.species_id WHERE s.name = 'Кошка' LIMIT 1`,
    );
    const pet = await request(app)
      .post('/api/v1/pets')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Мурка-${unique()}`, breedId: breed.rows[0].id, sex: 'FEMALE' });
    expect(pet.status).toBe(201);
    await confirmTraits(pet.body.id);

    const publish = await request(app)
      .post(`/api/v1/pets/${pet.body.id}/publish`)
      .set('Authorization', `Bearer ${token}`);
    expect(publish.status).toBe(200);

    const queue = await request(app)
      .get('/api/v1/moderation/queue')
      .set('Authorization', `Bearer ${token}`);
    expect(queue.status).toBe(200);
    const listing = queue.body.find((item: { pet_name: string }) => item.pet_name === pet.body.name);
    expect(listing).toBeTruthy();

    const moderated = await request(app)
      .patch(`/api/v1/moderation/listings/${listing.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ decision: 'PUBLISHED' });
    expect(moderated.status).toBe(200);

    const catalog = await request(app).get(`/api/v1/catalog?q=${encodeURIComponent(pet.body.name)}`);
    expect(catalog.status).toBe(200);
    expect(catalog.body.items.some((item: { pet_id: string }) => item.pet_id === pet.body.id)).toBe(true);

    const publicPet = await request(app).get(`/api/v1/catalog/${pet.body.id}`);
    expect(publicPet.status).toBe(200);
    expect(publicPet.body.name).toBe(pet.body.name);

    await pool.query('DELETE FROM "user" WHERE id = $1', [created.rows[0].id]);
  });

  it('не публикует анкету, пока характеристики не подтверждены', async () => {
    const email = `gate-${unique()}@example.com`;
    const hash = await hashPassword('password123');
    const role = await pool.query<{ id: string }>("SELECT id FROM role WHERE name = 'ADMIN'");
    const user = await pool.query<{ id: string }>(
      `INSERT INTO "user" (email, role_id, password_hash, name, email_confirmed_at, consent_pd_at)
       VALUES ($1,$2,$3,'Гейт',now(),now()) RETURNING id`,
      [email, role.rows[0].id, hash],
    );
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'password123' });
    const token = login.body.accessToken;
    const breed = await pool.query<{ id: string }>('SELECT id FROM breed LIMIT 1');
    const pet = await request(app).post('/api/v1/pets').set('Authorization', `Bearer ${token}`)
      .send({ name: `Гейт-${unique()}`, breedId: breed.rows[0].id, sex: 'UNKNOWN' });
    await request(app).post(`/api/v1/pets/${pet.body.id}/publish`).set('Authorization', `Bearer ${token}`);
    const queue = await request(app).get('/api/v1/moderation/queue').set('Authorization', `Bearer ${token}`);
    const listing = queue.body.find((item: { pet_name: string }) => item.pet_name === pet.body.name);
    const denied = await request(app).patch(`/api/v1/moderation/listings/${listing.id}`)
      .set('Authorization', `Bearer ${token}`).send({ decision: 'PUBLISHED' });
    expect(denied.status).toBe(400);
    expect(denied.body.error).toContain('Достоверность');
    await pool.query('DELETE FROM "user" WHERE id = $1', [user.rows[0].id]);
  });
});
