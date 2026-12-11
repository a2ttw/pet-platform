import request from 'supertest';
import { createApp } from '../src/app';
import { hashPassword } from '../src/common/security';
import { pool } from '../src/db/pool';

const COUNT = Number(process.env.LOAD_COUNT || 1000);
const app = createApp();

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

async function main() {
  const email = `load-${Date.now()}@example.com`;
  const role = await pool.query<{ id: string }>("SELECT id FROM role WHERE name = 'ADMIN'");
  const breed = await pool.query<{ id: string }>('SELECT id FROM breed LIMIT 1');
  const region = await pool.query<{ id: string }>('SELECT id FROM region LIMIT 1');
  const hash = await hashPassword('LoadTest12345');
  const user = await pool.query<{ id: string }>(
    `INSERT INTO "user" (email, role_id, password_hash, name, email_confirmed_at, consent_pd_at)
     VALUES ($1, $2, $3, 'Нагрузка', now(), now()) RETURNING id`,
    [email, role.rows[0].id, hash],
  );
  const userId = user.rows[0].id;

  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (let i = 0; i < COUNT; i += 1) {
        const verification = await client.query<{ id: string }>('INSERT INTO verification DEFAULT VALUES RETURNING id');
        const pet = await client.query<{ id: string }>(
          `INSERT INTO pet (owner_id, breed_id, region_id, verification_id, name, sex, color, description)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [
            userId, breed.rows[0].id, region.rows[0]?.id ?? null, verification.rows[0].id,
            `Load-${i}`, i % 2 ? 'MALE' : 'FEMALE', 'чёрный', 'Нагрузочная анкета',
          ],
        );
        await client.query(
          `INSERT INTO listing (pet_id, title, description, status, published_at)
           VALUES ($1, $2, 'Нагрузочная анкета', 'PUBLISHED', now() - ($3 || ' seconds')::interval)`,
          [pet.rows[0].id, `Load-${i}`, String(i)],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'LoadTest12345' });
    if (login.status !== 200) throw new Error(`login failed: ${login.status}`);

    const samples: number[] = [];
    for (let i = 0; i < 30; i += 1) {
      const started = performance.now();
      const response = await request(app).get(`/api/v1/catalog?q=Load&page=${(i % 10) + 1}&limit=20`);
      samples.push(performance.now() - started);
      if (response.status !== 200) throw new Error(`catalog failed: ${response.status}`);
      if (response.body.items.length === 0) throw new Error('catalog returned no items');
    }

    console.log(`Catalog on ${COUNT} published listings, 30 requests`);
    console.log(`  median: ${percentile(samples, 0.5).toFixed(1)} ms`);
    console.log(`  p95:    ${percentile(samples, 0.95).toFixed(1)} ms`);
    console.log(`  max:    ${Math.max(...samples).toFixed(1)} ms`);
    console.log(`  limit:  2000 ms — ${percentile(samples, 0.95) < 2000 ? 'PASS' : 'FAIL'}`);
  } finally {
    await pool.query('DELETE FROM "user" WHERE id = $1', [userId]);
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
