import { hashPassword } from '../src/common/security';
import { pool } from '../src/db/pool';

const DEMOS = [
  { email: 'demo@example.com', role: 'USER', name: 'Демо владелец' },
  { email: 'admin@example.com', role: 'ADMIN', name: 'Демо администратор' },
];

async function main() {
  const hash = await hashPassword('Demo12345');
  for (const demo of DEMOS) {
    await pool.query('DELETE FROM "user" WHERE email = $1', [demo.email]);
    const role = await pool.query<{ id: string }>('SELECT id FROM role WHERE name = $1', [demo.role]);
    await pool.query(
      `INSERT INTO "user" (email, role_id, password_hash, name, email_confirmed_at, consent_pd_at)
       VALUES ($1, $2, $3, $4, now(), now())`,
      [demo.email, role.rows[0].id, hash, demo.name],
    );
    console.log(`${demo.email} / Demo12345 (${demo.role})`);
  }
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
