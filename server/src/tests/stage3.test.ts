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

  it('админские маршруты закрыты для обычного пользователя', async () => {
    const user = await makeUser();
    const admin = await makeUser('ADMIN');
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${user.token}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/audit').set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
  });
});
