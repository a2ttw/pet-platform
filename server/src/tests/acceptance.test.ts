import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';
import { hashPassword, hashToken } from '../common/security';
import { pool } from '../db/pool';

const app = createApp();
const created: string[] = [];
const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000000)}`;

async function makeUser(role = 'USER', confirmed = true) {
  const email = `acc-${role.toLowerCase()}-${unique()}@example.com`;
  const hash = await hashPassword('password123');
  const roleRow = await pool.query<{ id: string }>('SELECT id FROM role WHERE name = $1', [role]);
  const user = await pool.query<{ id: string }>(
    `INSERT INTO "user" (email, role_id, password_hash, name, email_confirmed_at, consent_pd_at)
     VALUES ($1, $2, $3, 'Приёмка', $4, now()) RETURNING id`,
    [email, roleRow.rows[0].id, hash, confirmed ? new Date() : null],
  );
  created.push(user.rows[0].id);
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'password123' });
  return { id: user.rows[0].id, email, token: confirmed ? login.body.accessToken as string : null };
}

async function confirmTraits(petId: string) {
  await pool.query(
    `UPDATE verification SET comment_status = 'CONFIRMED', vaccination_status = 'CONFIRMED',
       sterilization_status = 'CONFIRMED', training_status = 'CONFIRMED'
      WHERE id = (SELECT verification_id FROM pet WHERE id = $1)`,
    [petId],
  );
}

async function createPet(token: string, breedId: string, name: string) {
  return request(app).post('/api/v1/pets').set('Authorization', `Bearer ${token}`)
    .send({ name, breedId, sex: 'FEMALE', color: 'чёрный', description: 'Тестовая анкета' });
}

afterAll(async () => {
  for (const id of created) await pool.query('DELETE FROM "user" WHERE id = $1', [id]);
});

describe('Таблица 2 — сценарии приёмки', () => {
  it('1. Регистрация, подтверждение email, вход, восстановление пароля', async () => {
    const email = `acc-register-${unique()}@example.com`;
    const payload = { email, password: 'password123', name: 'Новый', consent: true };
    expect((await request(app).post('/api/v1/auth/register').send(payload)).status).toBe(201);
    expect((await request(app).post('/api/v1/auth/register').send(payload)).status).toBe(409);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: payload.password })).status).toBe(401);

    const user = await pool.query<{ id: string }>('SELECT id FROM "user" WHERE email = $1', [email]);
    created.push(user.rows[0].id);
    const raw = 'verify-token-' + unique();
    await pool.query(
      'INSERT INTO token (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval \'1 day\')',
      [user.rows[0].id, hashToken(raw)],
    );
    expect((await request(app).get(`/api/v1/auth/verify-email?token=${raw}`)).status).toBe(200);
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: payload.password });
    expect(login.status).toBe(200);

    const resetRaw = 'reset-token-' + unique();
    await pool.query(
      'INSERT INTO token (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval \'1 hour\')',
      [user.rows[0].id, hashToken(resetRaw)],
    );
    expect((await request(app).post('/api/v1/auth/reset-password').send({ token: resetRaw, password: 'newpassword123' })).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: 'newpassword123' })).status).toBe(200);
  });

  it('2-3. Карточка, файлы, раздельные статусы достоверности', async () => {
    const owner = await makeUser();
    const admin = await makeUser('ADMIN');
    const breed = await pool.query<{ id: string }>("SELECT id FROM breed LIMIT 1");
    const doctype = await pool.query<{ id: string }>("SELECT id FROM doctype LIMIT 1");

    const pet = await createPet(owner.token!, breed.rows[0].id, `Приёмка-${unique()}`);
    expect(pet.status).toBe(201);
    const petId = pet.body.id;

    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000100f6d3f4a80000000049454e44ae426082', 'hex');
    const uploaded = await request(app).post('/api/v1/files/upload')
      .set('Authorization', `Bearer ${owner.token!}`)
      .field('kind', 'photo').attach('file', png, 'pet.png');
    expect(uploaded.status).toBe(201);
    expect((await request(app).post(`/api/v1/pets/${petId}/photos`)
      .set('Authorization', `Bearer ${owner.token!}`)
      .send({ fileId: uploaded.body.id, sortOrder: 0, isMain: true })).status).toBe(201);

    const doc = await request(app).post('/api/v1/files/upload')
      .set('Authorization', `Bearer ${owner.token!}`)
      .field('kind', 'document').attach('file', Buffer.from('%PDF-1.4 test'), 'doc.pdf');
    expect(doc.status).toBe(201);
    expect((await request(app).post(`/api/v1/pets/${petId}/documents`)
      .set('Authorization', `Bearer ${owner.token!}`)
      .send({ fileId: doc.body.id, docTypeId: doctype.rows[0].id, docNumber: 'A-1' })).status).toBe(201);

    await pool.query("UPDATE photos SET status = 'CONFIRMED' WHERE pet_id = $1", [petId]);
    await pool.query("UPDATE vetdoc SET status = 'CONFIRMED' WHERE pet_id = $1", [petId]);
    await confirmTraits(petId);
    expect((await request(app).post(`/api/v1/pets/${petId}/publish`).set('Authorization', `Bearer ${owner.token!}`)).status).toBe(200);
    const queue = await request(app).get('/api/v1/moderation/queue').set('Authorization', `Bearer ${admin.token}`);
    const listing = queue.body.find((l: { pet_name: string }) => l.pet_name === pet.body.name);
    expect((await request(app).patch(`/api/v1/moderation/listings/${listing.id}`)
      .set('Authorization', `Bearer ${admin.token}`).send({ decision: 'PUBLISHED' })).status).toBe(200);
    expect((await request(app).patch(`/api/v1/moderation/pets/${petId}/verification`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ documentStatus: 'CONFIRMED', photoStatus: 'CONFIRMED', vaccinationStatus: 'PENDING' })).status).toBe(200);

    const publicPet = await request(app).get(`/api/v1/catalog/${petId}`);
    expect(publicPet.status).toBe(200);
    expect(publicPet.body.document_status).toBe('CONFIRMED');
    expect(publicPet.body.photo_status).toBe('CONFIRMED');
    expect(publicPet.body.vaccination_status).toBeUndefined(); // служебный флаг наружу не уходит
    expect(publicPet.body.documents.length).toBe(1); // подтверждённый документ виден публично
  });

  it('4. Фильтры каталога, поиск и время отклика', async () => {
    const owner = await makeUser();
    const admin = await makeUser('ADMIN');
    const breed = await pool.query<{ id: string }>("SELECT id FROM breed LIMIT 1");
    const name = `Поиск-${unique()}`;
    const pet = await createPet(owner.token!, breed.rows[0].id, name);
    await confirmTraits(pet.body.id);
    await request(app).post(`/api/v1/pets/${pet.body.id}/publish`).set('Authorization', `Bearer ${owner.token!}`);
    const queue = await request(app).get('/api/v1/moderation/queue').set('Authorization', `Bearer ${admin.token}`);
    const listing = queue.body.find((l: { pet_name: string }) => l.pet_name === name);
    await request(app).patch(`/api/v1/moderation/listings/${listing.id}`)
      .set('Authorization', `Bearer ${admin.token}`).send({ decision: 'PUBLISHED' });

    const started = Date.now();
    const result = await request(app).get(`/api/v1/catalog?q=${name}&limit=20`);
    const elapsed = Date.now() - started;
    expect(result.status).toBe(200);
    expect(result.body.items.some((item: { pet_id: string }) => item.pet_id === pet.body.id)).toBe(true);
    expect(elapsed).toBeLessThan(2000);

    const sex = await request(app).get(`/api/v1/catalog?sex=MALE&limit=50`);
    expect(sex.status).toBe(200);
    expect(sex.body.items.every((item: { sex: string }) => item.sex === 'MALE')).toBe(true);
    const injected = await request(app).get("/api/v1/catalog?q=%27%20OR%201%3D1--");
    expect(injected.status).toBe(200);
  });

  it('5. Комментарий, приватность сообщений, жалоба и журнал с ролью', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const admin = await makeUser('ADMIN');
    const breed = await pool.query<{ id: string }>("SELECT id FROM breed LIMIT 1");
    const pet = await createPet(a.token!, breed.rows[0].id, `Комент-${unique()}`);
    await confirmTraits(pet.body.id);
    await request(app).post(`/api/v1/pets/${pet.body.id}/publish`).set('Authorization', `Bearer ${a.token!}`);
    const listing = (await request(app).get('/api/v1/moderation/queue').set('Authorization', `Bearer ${admin.token}`))
      .body.find((l: { pet_name: string }) => l.pet_name === pet.body.name);
    await request(app).patch(`/api/v1/moderation/listings/${listing.id}`)
      .set('Authorization', `Bearer ${admin.token}`).send({ decision: 'PUBLISHED' });

    expect((await request(app).post(`/api/v1/pets/${pet.body.id}/comments`)
      .set('Authorization', `Bearer ${b.token}`).send({ text: 'Хороший питомец' })).status).toBe(201);

    const dialog = await request(app).post('/api/v1/dialogs').set('Authorization', `Bearer ${a.token!}`).send({ participantId: b.id });
    await request(app).post(`/api/v1/dialogs/${dialog.body.id}/messages`)
      .set('Authorization', `Bearer ${a.token!}`).send({ text: 'Привет' });
    const outsider = await makeUser();
    expect((await request(app).get(`/api/v1/dialogs/${dialog.body.id}/messages`)
      .set('Authorization', `Bearer ${outsider.token}`)).status).toBe(403);

    const complaint = await request(app).post('/api/v1/complaints').set('Authorization', `Bearer ${b.token}`)
      .send({ reason: 'SPAM', targetType: 'LISTING', targetId: listing.id, text: 'Проверка жалобы' });
    expect(complaint.status).toBe(201);
    expect((await request(app).patch(`/api/v1/complaints/${complaint.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ decision: 'RESOLVED', action: 'HIDE_LISTING', resolution: 'Скрыто по жалобе' })).status).toBe(200);

    const audit = await request(app).get('/api/v1/admin/audit').set('Authorization', `Bearer ${admin.token}`);
    const entry = audit.body.find((e: { entity_type: string; entity_id: string }) =>
      e.entity_type === 'COMPLAINT' && e.entity_id === complaint.body.id);
    expect(entry).toBeTruthy();
    expect(entry.user).toBeTruthy();
  });

  it('Главное фото опубликованной анкеты доступно без авторизации', async () => {
    const owner = await makeUser();
    const admin = await makeUser('ADMIN');
    const breed = await pool.query<{ id: string }>('SELECT id FROM breed LIMIT 1');
    const pet = await createPet(owner.token!, breed.rows[0].id, `Фото-${unique()}`);
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000100f6d3f4a80000000049454e44ae426082', 'hex');
    const uploaded = await request(app).post('/api/v1/files/upload')
      .set('Authorization', `Bearer ${owner.token!}`)
      .field('kind', 'photo').attach('file', png, 'pet.png');
    expect(uploaded.status).toBe(201);
    await request(app).post(`/api/v1/pets/${pet.body.id}/photos`)
      .set('Authorization', `Bearer ${owner.token!}`)
      .send({ fileId: uploaded.body.id, sortOrder: 0, isMain: true });
    await pool.query("UPDATE photos SET status = 'CONFIRMED' WHERE pet_id = $1", [pet.body.id]);
    await confirmTraits(pet.body.id);
    await request(app).post(`/api/v1/pets/${pet.body.id}/publish`).set('Authorization', `Bearer ${owner.token!}`);
    const listing = (await request(app).get('/api/v1/moderation/queue').set('Authorization', `Bearer ${admin.token}`))
      .body.find((l: { pet_name: string }) => l.pet_name === pet.body.name);
    await request(app).patch(`/api/v1/moderation/listings/${listing.id}`)
      .set('Authorization', `Bearer ${admin.token}`).send({ decision: 'PUBLISHED' });
    const guest = await request(app).get(`/api/v1/files/${uploaded.body.id}/content`);
    expect(guest.status).toBe(200);
  });

  it('6-7. Адаптив проверяется вручную; RBAC и безопасность на сервере', async () => {
    const user = await makeUser();
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${user.token!}`)).status).toBe(403);
    const other = await makeUser();
    const breed = await pool.query<{ id: string }>("SELECT id FROM breed LIMIT 1");
    const pet = await createPet(user.token!, breed.rows[0].id, `Чужой-${unique()}`);
    expect((await request(app).get(`/api/v1/pets/${pet.body.id}`).set('Authorization', `Bearer ${other.token}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/catalog?q=<script>alert(1)</script>')).status).toBe(200);
  });
});
