import { pool } from './pool';

const ROLES = ['USER', 'MODERATOR', 'ADMIN'];
const SPECIES = ['Кошка', 'Собака'];
const BREEDS: Array<[string, string]> = [
  ['Кошка', 'Британская короткошёрстная'],
  ['Кошка', 'Сиамская'],
  ['Кошка', 'Мейн-кун'],
  ['Собака', 'Лабрадор'],
  ['Собака', 'Немецкая овчарка'],
  ['Собака', 'Корги'],
];
const REGIONS = ['Кировская область', 'Московская область', 'Санкт-Петербург', 'Новосибирская область'];
const DOCTYPES = ['Ветеринарный паспорт', 'Справка о прививках', 'Результаты исследований', 'Договор с клиникой'];

export async function seed(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const name of ROLES) {
      await client.query('INSERT INTO role (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
    }
    for (const name of REGIONS) {
      await client.query('INSERT INTO region (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
    }
    for (const name of SPECIES) {
      await client.query('INSERT INTO species (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
    }
    for (const [speciesName, breedName] of BREEDS) {
      await client.query(
        `INSERT INTO breed (species_id, name)
         SELECT s.id, $2 FROM species s WHERE s.name = $1
         ON CONFLICT (species_id, name) DO NOTHING`,
        [speciesName, breedName],
      );
    }
    for (const name of DOCTYPES) {
      await client.query('INSERT INTO doctype (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
    }
    await client.query('COMMIT');
    console.log('Seed completed: roles, regions, species, breeds, document types');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seed()
    .then(() => pool.end())
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
