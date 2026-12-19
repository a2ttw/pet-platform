import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';
import { hashPassword } from '../common/security';
import { pool } from '../db/pool';

const app = createApp();
const createdUsers: string[] = [];
const unique = () => `${Date.now()}${Math.floor(Math.random() * 100000)}`;

async function makeUser(role = 'USER') {
  const email = `${role.toLowerCase()}-${unique()}@example.com`;
  const hash = await hashPassword('password123');
  const roleRow = await pool.query<{ id: string }>('SELECT id FROM role WHERE name = $1', [role]);
  const user = await pool.query<{ id: string }>(
    `INSERT INTO "user" (email, role_id, password_hash, name, email_confirmed_at, consent_pd_at)
     VALUES ($1, $2, $3, 'Тест', now(), now()) RETURNING id`,
    [email, roleRow.rows[0].id, hash],
  );
  createdUsers.push(user.rows[0].id);
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'password123' });
  expect(login.status).toBe(200);
  return { id: user.rows[0].id, email, token: login.body.accessToken as string };
}

afterAll(async () => {
  for (const id of createdUsers) {
    await pool.query('DELETE FROM "user" WHERE id = $1', [id]);
  }
});

describe('Этап 3: взаимодействие и модерация', () => {
  it('публичные справочники доступны без авторизации', async () => {
    const response = await request(app).get('/api/v1/dictionaries');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.species)).toBe(true);
    expect(response.body.species.length).toBeGreaterThan(0);
    expect(response.body.complaintReasons.length).toBeGreaterThan(0);
  });

  it('диалог доступен только участникам; сообщение создаёт уведомление и счётчик непрочитанных', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const outsider = await makeUser();

    const created = await request(app).post('/api/v1/dialogs')
      .set('Authorization', `Bearer ${a.token}`).send({ participantId: b.id });
    expect(created.status).toBe(201);
    const dialogId = created.body.id;

    const sent = await request(app).post(`/api/v1/dialogs/${dialogId}/messages`)
      .set('Authorization', `Bearer ${a.token}`).send({ text: 'Привет!' });
    expect(sent.status).toBe(201);

    const dialogs = await request(app).get('/api/v1/dialogs')
      .set('Authorization', `Bearer ${b.token}`);
    expect(dialogs.status).toBe(200);
    expect(dialogs.body[0].unread).toBe(1);

    const notifications = await request(app).get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${b.token}`);
    expect(notifications.body.some((n: { type: string }) => n.type === 'MESSAGE')).toBe(true);

    const denied = await request(app).get(`/api/v1/dialogs/${dialogId}/messages`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(denied.status).toBe(403);

    const read = await request(app).patch(`/api/v1/dialogs/${dialogId}/read`)
      .set('Authorization', `Bearer ${b.token}`);
    expect(read.status).toBe(200);
    const after = await request(app).get('/api/v1/dialogs').set('Authorization', `Bearer ${b.token}`);
    expect(after.body[0].unread).toBe(0);
  });

  it('решение по жалобе блокирует пользователя и уведомляет жалобщика', async () => {
    const complainant = await makeUser();
    const target = await makeUser();
    const admin = await makeUser('ADMIN');

    const complaint = await request(app).post('/api/v1/complaints')
      .set('Authorization', `Bearer ${complainant.token}`)
      .send({ reason: 'SPAM', targetType: 'USER', targetId: target.id, text: 'Спам в сообщениях' });
    expect(complaint.status).toBe(201);

    const resolved = await request(app).patch(`/api/v1/complaints/${complaint.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ decision: 'RESOLVED', action: 'BLOCK_USER', resolution: 'Подтверждено нарушение' });
    expect(resolved.status).toBe(200);

    const blockedLogin = await request(app).post('/api/v1/auth/login')
      .send({ email: target.email, password: 'password123' });
    expect(blockedLogin.status).toBe(401);

    const notes = await request(app).get('/api/v1/notifications')
      .set('Authorization', `Bearer ${complainant.token}`);
    expect(notes.body.some((n: { type: string }) => n.type === 'COMPLAINT_RESOLVED')).toBe(true);
  });

  it('фильтр жалоб разделяет выполненные и невыполненные', async () => {
    const complainant = await makeUser();
    const target = await makeUser();
    const admin = await makeUser('ADMIN');
    const created = await request(app).post('/api/v1/complaints')
      .set('Authorization', `Bearer ${complainant.token}`)
      .send({ reason: 'SPAM', targetType: 'USER', targetId: target.id, text: 'Фильтр: новая жалоба' });
    expect(created.status).toBe(201);
    const id = created.body.id as string;

    const open = await request(app).get('/api/v1/complaints?status=open')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(open.body.some((c: { id: string }) => c.id === id)).toBe(true);
    const resolvedBefore = await request(app).get('/api/v1/complaints?status=resolved')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(resolvedBefore.body.some((c: { id: string }) => c.id === id)).toBe(false);

    const decision = await request(app).patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ decision: 'RESOLVED', action: 'NONE', resolution: 'Проверено' });
    expect(decision.status).toBe(200);

    const openAfter = await request(app).get('/api/v1/complaints?status=open')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(openAfter.body.some((c: { id: string }) => c.id === id)).toBe(false);
    const resolvedAfter = await request(app).get('/api/v1/complaints?status=resolved')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(resolvedAfter.body.some((c: { id: string }) => c.id === id)).toBe(true);
  });

  it('один диалог на пару пользователей', async () => {
    const first = await makeUser();
    const second = await makeUser();
    const a = await request(app).post('/api/v1/dialogs')
      .set('Authorization', `Bearer ${first.token}`).send({ participantId: second.id });
    expect(a.status).toBe(201);
    const b = await request(app).post('/api/v1/dialogs')
      .set('Authorization', `Bearer ${second.token}`).send({ participantId: first.id });
    expect(b.status).toBe(200);
    expect(b.body.id).toBe(a.body.id);
  });

  it('токен файла открывает файл администратору в новой вкладке', async () => {
    const admin = await makeUser('ADMIN');
    const png = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000100f6d3f4a80000000049454e44ae426082',
      'hex',
    );
    const uploaded = await request(app).post('/api/v1/files/upload')
      .set('Authorization', `Bearer ${admin.token}`)
      .field('kind', 'photo').attach('file', png, 'pixel.png');
    expect(uploaded.status).toBe(201);
    const denied = await request(app).get(`/api/v1/files/${uploaded.body.id}/content`);
    expect(denied.status).toBe(403);
    const token = await request(app).post(`/api/v1/files/${uploaded.body.id}/view-token`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(token.status).toBe(200);
    const opened = await request(app).get(`/api/v1/files/${uploaded.body.id}/content?token=${token.body.token}`);
    expect(opened.status).toBe(200);
  });

  it('изменение и удаление карточки: повторная модерация и архив', async () => {
    const owner = await makeUser();
    const admin = await makeUser('ADMIN');
    const breed = await pool.query<{ id: string }>('SELECT id FROM breed LIMIT 1');
    const pet = await request(app).post('/api/v1/pets')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: `Редакт-${unique()}`, breedId: breed.rows[0].id, sex: 'UNKNOWN' });
    expect(pet.status).toBe(201);
    await pool.query(
      `UPDATE verification SET vaccination_status='CONFIRMED', sterilization_status='CONFIRMED',
         training_status='CONFIRMED' WHERE id = (SELECT verification_id FROM pet WHERE id = $1)`,
      [pet.body.id],
    );
    await request(app).post(`/api/v1/pets/${pet.body.id}/publish`).set('Authorization', `Bearer ${owner.token}`);
    const queue = await request(app).get('/api/v1/moderation/queue')
      .set('Authorization', `Bearer ${admin.token}`);
    const listing = queue.body.find((item: { pet_id: string }) => item.pet_id === pet.body.id);
    const published = await request(app).patch(`/api/v1/moderation/listings/${listing.id}`)
      .set('Authorization', `Bearer ${admin.token}`).send({ decision: 'PUBLISHED' });
    expect(published.status).toBe(200);

    const edited = await request(app).patch(`/api/v1/pets/${pet.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`).send({ description: 'Изменено после публикации' });
    expect(edited.status).toBe(200);
    expect(edited.body.listing_status).toBe('PENDING');
    expect(edited.body.vaccination_status).toBe('PENDING');

    const deleted = await request(app).delete(`/api/v1/pets/${pet.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(deleted.status).toBe(204);
    expect((await request(app).get(`/api/v1/pets/${pet.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)).status).toBe(404);
  });

  it('владелец удаляет фотографию и документ из карточки', async () => {
    const owner = await makeUser();
    const auth = `Bearer ${owner.token}`;
    const breed = (await pool.query<{ id: string }>('SELECT id FROM breed LIMIT 1')).rows[0].id;
    const doctype = (await pool.query<{ id: string }>('SELECT id FROM doctype LIMIT 1')).rows[0].id;
    const pet = await request(app).post('/api/v1/pets').set('Authorization', auth)
      .send({ name: `Удаление-${unique()}`, breedId: breed, sex: 'UNKNOWN' });
    const png = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000100f6d3f4a80000000049454e44ae426082',
      'hex',
    );
    const photoFile = await request(app).post('/api/v1/files/upload').set('Authorization', auth)
      .field('kind', 'photo').attach('file', png, 'pixel.png');
    const photo = await request(app).post(`/api/v1/pets/${pet.body.id}/photos`).set('Authorization', auth)
      .send({ fileId: photoFile.body.id, sortOrder: 0, isMain: true });
    expect(photo.status).toBe(201);

    const docFile = await request(app).post('/api/v1/files/upload').set('Authorization', auth)
      .field('kind', 'document').attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), 'doc.pdf');
    const doc = await request(app).post(`/api/v1/pets/${pet.body.id}/documents`).set('Authorization', auth)
      .send({ fileId: docFile.body.id, docTypeId: doctype, docNumber: 'VET-1' });
    expect(doc.status).toBe(201);

    const photoId = (await pool.query<{ id: string }>('SELECT id FROM photos WHERE pet_id = $1', [pet.body.id])).rows[0].id;
    expect((await request(app).delete(`/api/v1/pets/${pet.body.id}/photos/${photoId}`).set('Authorization', auth)).status).toBe(204);
    expect((await request(app).delete(`/api/v1/pets/${pet.body.id}/documents/${doc.body.id}`).set('Authorization', auth)).status).toBe(204);

    const after = await request(app).get(`/api/v1/pets/${pet.body.id}`).set('Authorization', auth);
    expect(after.body.has_photo).toBe(false);
    expect(after.body.documents.length).toBe(0);
  });

  it('админские маршруты закрыты для обычного пользователя', async () => {
    const user = await makeUser();
    const admin = await makeUser('ADMIN');
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${user.token}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/audit').set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
  });
});
