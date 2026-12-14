import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from '../src/common/security';
import { config } from '../src/config/env';
import { pool } from '../src/db/pool';

const PETS = [
  {
    name: 'Барсик', species: 'Кошка', breed: 'Британская короткошёрстная', sex: 'MALE',
    birth: '2022-05-14', weight: 5.4, color: 'дымчатый', microchip: '981000000000001',
    pedigree: 'RUI-2022-014', title: 'Чемпион выставки 2024', temperament: 'Спокойный, ласковый',
    breeding: 'FOR_BREEDING', place: 'Киров', breeder: 'Питомник «Уют»',
    description: 'Крепкая кошка с хорошим характером, приучена к лотку и клепке.',
    photo: 'cat1.jpg',
  },
  {
    name: 'Муся', species: 'Кошка', breed: 'Мейн-кун', sex: 'FEMALE',
    birth: '2021-09-03', weight: 7.1, color: 'рыжий полосатый', microchip: '981000000000002',
    pedigree: 'RUI-2021-088', title: 'Лучший помёт 2023', temperament: 'Игривая, контактная',
    breeding: 'FOR_BREEDING', place: 'Москва', breeder: 'Заводчик Е. Смирнова',
    description: 'Крупная здоровая кошка, отличные показатели для племенной работы.',
    photo: 'cat2.jpg',
  },
  {
    name: 'Рекс', species: 'Собака', breed: 'Лабрадор', sex: 'MALE',
    birth: '2020-03-21', weight: 32, color: 'чёрный', microchip: '981000000000003',
    pedigree: 'RKF-2020-552', title: 'Сертификат дрессировки', temperament: 'Уравновешенный',
    breeding: 'NOT_FOR_BREEDING', place: 'Санкт-Петербург', breeder: 'Кеннель «Друг»',
    description: 'Взрослый пёс, обучен основным командам, любит детей.',
    photo: 'dog1.jpg',
  },
  {
    name: 'Луна', species: 'Собака', breed: 'Корги', sex: 'FEMALE',
    birth: '2023-07-11', weight: 11, color: 'рыжий', microchip: '981000000000004',
    pedigree: 'RKF-2023-119', title: '', temperament: 'Энергичная',
    breeding: 'NONE', place: 'Новосибирск', breeder: '',
    description: 'Весёлая собака, ищет любящего хозяина.',
    photo: 'dog2.jpg',
  },
  {
    name: 'Тишка', species: 'Кошка', breed: 'Сиамская', sex: 'FEMALE',
    birth: '2024-01-30', weight: 3.8, color: 'сиамский', microchip: '',
    pedigree: '', title: '', temperament: 'Ласковая',
    breeding: 'NONE', place: 'Кировская область', breeder: '',
    description: 'Молодая кошка, полностью привита.',
    photo: 'cat3.jpg',
  },
];

async function main() {
  const hash = await hashPassword('Demo12345');
  const roleUser = await pool.query<{ id: string }>("SELECT id FROM role WHERE name = 'USER'");
  const roleAdmin = await pool.query<{ id: string }>("SELECT id FROM role WHERE name = 'ADMIN'");

  const oldUsers = await pool.query<{ id: string }>(
    'SELECT id FROM "user" WHERE email IN ($1,$2)', ['demo@example.com', 'admin@example.com'],
  );
  const demoAccounts = [
    ['demo@example.com', roleUser.rows[0].id, 'Демо владелец'],
    ['admin@example.com', roleAdmin.rows[0].id, 'Демо администратор'],
  ] as const;
  for (const [email] of demoAccounts) {
    await pool.query('DELETE FROM "user" WHERE email = $1', [email]);
  }
  for (const user of oldUsers.rows) {
    await pool.query('DELETE FROM file WHERE uploaded_by = $1', [user.id]);
  }
  for (const [email, roleId, name] of demoAccounts) {
    await pool.query(
      `INSERT INTO "user" (email, role_id, password_hash, name, email_confirmed_at, consent_pd_at)
       VALUES ($1, $2, $3, $4, now(), now())`,
      [email, roleId, hash, name],
    );
  }
  const demo = await pool.query<{ id: string }>("SELECT id FROM \"user\" WHERE email = 'demo@example.com'");
  const admin = await pool.query<{ id: string }>("SELECT id FROM \"user\" WHERE email = 'admin@example.com'");
  const demoId = demo.rows[0].id;
  const adminId = admin.rows[0].id;

  const doctype = await pool.query<{ id: string }>("SELECT id FROM doctype WHERE name = 'Ветеринарный паспорт'");
  const pdfPath = path.join(config.uploadDir, 'vet-passport.pdf');
  fs.mkdirSync(config.uploadDir, { recursive: true });
  fs.writeFileSync(pdfPath, '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

  const listingIds: string[] = [];
  for (let i = 0; i < PETS.length; i += 1) {
    const p = PETS[i];
    const breed = await pool.query<{ id: string }>(
      `SELECT b.id FROM breed b JOIN species s ON s.id = b.species_id
        WHERE s.name = $1 AND b.name = $2 LIMIT 1`, [p.species, p.breed],
    );
    const region = await pool.query<{ id: string }>('SELECT id FROM region LIMIT 1');

    const verification = await pool.query<{ id: string }>(
      `INSERT INTO verification (document_status, photo_status, moderation_status, comment_status,
        vaccination_status, checked_by, checked_at)
       VALUES ('CONFIRMED','CONFIRMED','CONFIRMED','CONFIRMED','CONFIRMED',$1,now()) RETURNING id`,
      [adminId],
    );
    const pet = await pool.query<{ id: string }>(
      `INSERT INTO pet (owner_id, breed_id, region_id, verification_id, name, sex, birth_date, weight_kg,
        color, description, microchip_number, pedigree_number, title, temperament, breeding_status,
        birth_place, breeder_name, is_vaccinated, is_sterilized, is_trained)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`,
      [demoId, breed.rows[0].id, region.rows[0]?.id ?? null, verification.rows[0].id, p.name, p.sex,
        p.birth, p.weight, p.color, p.description, p.microchip || null, p.pedigree || null,
        p.title || null, p.temperament, p.breeding, p.place, p.breeder || null,
        i % 2 === 0, i % 3 === 0, i % 2 === 1],
    );
    const petId = pet.rows[0].id;

    const imagePath = path.join(config.uploadDir, p.photo);
    if (fs.existsSync(imagePath)) {
      const stat = fs.statSync(imagePath);
      const file = await pool.query<{ id: string }>(
        `INSERT INTO file (storage_path, uploaded_by, original_name, mime_type, size_bytes)
         VALUES ($1,$2,$3,'image/jpeg',$4) RETURNING id`,
        [imagePath, demoId, p.photo, stat.size],
      );
      await pool.query(
        "INSERT INTO photos (pet_id, file_id, sort_order, is_main, status) VALUES ($1,$2,0,true,'CONFIRMED')",
        [petId, file.rows[0].id],
      );
      if (i < 2) {
        const dupPath = path.join(config.uploadDir, `dup-${p.photo}`);
        fs.copyFileSync(imagePath, dupPath);
        const second = await pool.query<{ id: string }>(
          `INSERT INTO file (storage_path, uploaded_by, original_name, mime_type, size_bytes)
           VALUES ($1,$2,$3,'image/jpeg',$4) RETURNING id`,
          [dupPath, demoId, `dup-${p.photo}`, stat.size],
        );
        await pool.query("INSERT INTO photos (pet_id, file_id, sort_order, status) VALUES ($1,$2,1,'CONFIRMED')", [petId, second.rows[0].id]);
      }
    }

    if (i < 3) {
      const uniquePdfPath = path.join(config.uploadDir, `vet-passport-${i}.pdf`);
      fs.copyFileSync(pdfPath, uniquePdfPath);
      const stat = fs.statSync(uniquePdfPath);
      const file = await pool.query<{ id: string }>(
        `INSERT INTO file (storage_path, uploaded_by, original_name, mime_type, size_bytes)
         VALUES ($1,$2,$3,'application/pdf',$4) RETURNING id`,
        [uniquePdfPath, demoId, `vet-passport-${i}.pdf`, stat.size],
      );
      await pool.query(
        `INSERT INTO vetdoc (pet_id, file_id, doc_type_id, doc_number, issued_at, organization, status)
         VALUES ($1,$2,$3,$4,$5,$6,'CONFIRMED')`,
        [petId, file.rows[0].id, doctype.rows[0].id, `VET-${1000 + i}`, '2024-02-10', 'Ветклиника «Здоровье»'],
      );
    }

    const listing = await pool.query<{ id: string }>(
      `INSERT INTO listing (pet_id, moderated_by, title, description, status, published_at, moderated_at)
       VALUES ($1,$2,$3,$4,'PUBLISHED',now(),now()) RETURNING id`,
      [petId, adminId, p.name, p.description],
    );
    listingIds.push(listing.rows[0].id);
  }

  const commentTexts = [
    'Очень красивый питомец!',
    'Какие документы подтверждены?',
    'Отличные характеристики, видно что владелец ответственно подходит.',
    'Интересно посмотреть фото в другом ракурсе.',
    'Поддерживаю!',
  ];
  for (let i = 0; i < listingIds.length; i += 1) {
    await pool.query(
      `INSERT INTO comment (listing_id, author_id, text) VALUES ($1,$2,$3)`,
      [listingIds[i], i % 2 === 0 ? adminId : demoId, commentTexts[i]],
    );
  }

  const dialog = await pool.query<{ id: string }>(
    "INSERT INTO dialog (initiator_id, last_message_at) VALUES ($1, now()) RETURNING id", [demoId],
  );
  await pool.query('INSERT INTO participant (dialog_id, user_id) VALUES ($1,$2),($1,$3)', [dialog.rows[0].id, demoId, adminId]);
  await pool.query(
    `INSERT INTO message (dialog_id, sender_id, text, sent_at) VALUES
       ($1,$2,'Здравствуйте! Анкета Барсика уже опубликована?',now() - interval '2 hour'),
       ($1,$3,'Да, все анкеты прошли модерацию.',now() - interval '1 hour'),
       ($1,$2,'Спасибо! Добавлю ещё фотографию.',now())`,
    [dialog.rows[0].id, demoId, adminId],
  );
  await pool.query(
    `INSERT INTO notification (user_id, type, title, text, link) VALUES
       ($1,'MESSAGE','Новое сообщение','Да, все анкеты прошли модерацию.','/messages'),
       ($2,'COMMENT','Новый комментарий','Очень красивый питомец!','/catalog')`,
    [demoId, demoId],
  );

  const complaint = await pool.query<{ id: string }>(
    `INSERT INTO complaint (complainant_id, reason, target_type, target_id, text, status, resolved_by, resolved_at, resolution)
     VALUES ($1,'INACCURATE_DATA','LISTING',$2,'Проверьте возраст в анкете','RESOLVED',$3,now(),'Сведения сверены с владельцем') RETURNING id`,
    [demoId, listingIds[2], adminId],
  );
  await pool.query(
    `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
     VALUES ($1,'COMPLAINT_RESOLVED','COMPLAINT',$2,$3::jsonb)`,
    [adminId, complaint.rows[0].id, JSON.stringify({ decision: 'RESOLVED', action: 'NONE' })],
  );

  console.log(`Seeded ${PETS.length} pets, ${listingIds.length} listings, comments, dialog and complaint`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
