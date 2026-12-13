import { pool } from '../src/db/pool';

const TYPES = ['MESSAGE', 'COMMENT', 'COMPLAINT', 'COMPLAINT_RESOLVED', 'MODERATION', 'SYSTEM'] as const;

const NOTES = [
  ['MESSAGE', 'Новое сообщение от администратора', 'Анкета Барсика прошла модерацию, можете опубликовать её в каталоге.', '/messages'],
  ['MESSAGE', 'Анна написала вам', 'Здравствуйте! Можно уточнить возраст питомца?', '/messages'],
  ['MESSAGE', 'Игорь написал вам', 'Спасибо за ответ, очень помогло!', '/messages'],
  ['MESSAGE', 'Мария написала вам', 'Когда планируете выложить новые фотографии?', '/messages'],
  ['COMMENT', 'Новый комментарий к анкете', 'Очень красивый питомец,的хорошие характеристики!', '/catalog'],
  ['COMMENT', 'Новый комментарий к анкете', 'Подскажите, прививки сделаны по возрасту?', '/catalog'],
  ['COMMENT', 'Новый комментарий к анкете', 'Видел вашу анкету в каталоге — отличная работа.', '/catalog'],
  ['COMPLAINT', 'Поступила жалоба на вашу анкету', 'Причина: недостоверные сведения. Проверьте дату рождения.', '/admin'],
  ['COMPLAINT', 'Поступила жалоба на ваш комментарий', 'Причина: спам. Администратор рассматривает жалобу.', '/admin'],
  ['COMPLAINT_RESOLVED', 'Жалоба рассмотрена', 'Сведения сверены с владельцем, нарушений не найдено.', '/notifications'],
  ['COMPLAINT_RESOLVED', 'Жалоба удовлетворена', 'Публикация временно скрыта до уточнения данных.', '/notifications'],
  ['MODERATION', 'Анкета опубликована', 'Анкета «Муся» прошла проверку и видна в каталоге.', '/catalog'],
  ['MODERATION', 'Статусы достоверности обновлены', 'Администратор подтвердил документы питомца «Барсик».', '/catalog'],
  ['MODERATION', 'Анкета отправлена на модерацию', 'Анкета «Тишка» ожидает проверки администратором.', '/notifications'],
  ['SYSTEM', 'Добро пожаловать', 'Заполните профиль и создайте первую карточку питомца.', '/cabinet'],
  ['SYSTEM', 'Напоминание о пароле', 'Вы обновили пароль. Если это были не вы — обратитесь к администратору.', '/auth'],
  ['SYSTEM', 'Согласие на обработку данных', 'Вы подтвердили согласие на обработку персональных данных.', '/cabinet'],
  ['MODERATION', 'Документ подтверждён', 'Ветеринарный паспорт питомца «Луна» проверен.', '/catalog'],
] as const;

async function main() {
  const demo = await pool.query<{ id: string }>('SELECT id FROM "user" WHERE email = $1', ['demo@example.com']);
  const admin = await pool.query<{ id: string }>('SELECT id FROM "user" WHERE email = $1', ['admin@example.com']);
  if (!demo.rowCount || !admin.rowCount) throw new Error('Сначала запустите npm run seed:activity');

  for (const userId of [demo.rows[0].id, admin.rows[0].id]) {
    await pool.query('DELETE FROM notification WHERE user_id = $1', [userId]);
  }

  for (let i = 0; i < NOTES.length; i += 1) {
    const [type, title, text, link] = NOTES[i];
    for (const userId of [demo.rows[0].id, admin.rows[0].id]) {
      const isRead = userId === admin.rows[0].id ? i % 3 === 0 : i % 4 === 0;
      const createdAt = new Date(Date.now() - (NOTES.length - i) * 3 * 60 * 60 * 1000);
      await pool.query(
        `INSERT INTO notification (user_id, type, title, text, link, is_read, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [userId, type, title, text, link, isRead, createdAt],
      );
    }
  }
  await pool.query(
    `INSERT INTO notification (user_id, type, title, text, link, is_read)
     VALUES ($1,'COMPLAINT','Новая жалоба на публикацию','Проверьте анкету «Рекс»: указан неверный возраст.','/admin',false)`,
    [admin.rows[0].id],
  );
  console.log(`Seeded ${NOTES.length * 2 + 1} notifications`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
