import fs from 'node:fs';
import path from 'node:path';
import { config } from '../src/config/env';
import { pool } from '../src/db/pool';

async function main() {
  const tables = await pool.query<{
    table_name: string; column_name: string; data_type: string;
    is_nullable: boolean; is_pk: boolean; is_unique: boolean;
  }>(`
    SELECT c.relname AS table_name,
           a.attname AS column_name,
           format_type(a.atttypid, a.atttypmod) AS data_type,
           a.attnotnull AS is_nullable,
           EXISTS (SELECT 1 FROM pg_constraint co
                    WHERE co.conrelid = c.oid AND co.contype = 'p' AND a.attnum = ANY(co.conkey)) AS is_pk,
           EXISTS (SELECT 1 FROM pg_constraint co
                    WHERE co.conrelid = c.oid AND co.contype = 'u' AND a.attnum = ANY(co.conkey)) AS is_unique
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid
     WHERE n.nspname = 'public' AND c.relkind = 'r'
       AND c.relname <> 'schema_migrations' AND a.attnum > 0 AND NOT a.attisdropped
     ORDER BY c.relname, a.attnum
  `);

  const fks = await pool.query<{
    source_table: string; source_column: string; target_table: string; target_column: string;
  }>(`
    SELECT cl.relname AS source_table, a.attname AS source_column,
           cr.relname AS target_table, b.attname AS target_column
      FROM pg_constraint co
      JOIN LATERAL unnest(co.conkey, co.confkey) WITH ORDINALITY AS k(src_att, dst_att, ord) ON true
      JOIN pg_attribute a ON a.attrelid = co.conrelid AND a.attnum = k.src_att
      JOIN pg_attribute b ON b.attrelid = co.confrelid AND b.attnum = k.dst_att
      JOIN pg_class cl ON cl.oid = co.conrelid
      JOIN pg_class cr ON cr.oid = co.confrelid
     WHERE co.contype = 'f'
     ORDER BY cl.relname, a.attname
  `);

  const grouped: Record<string, typeof tables.rows[number][]> = {};
  for (const row of tables.rows) {
    (grouped[row.table_name] ||= []).push(row);
  }

  const output = {
    database: config.databaseUrl.replace(/:\/\/[^@]*@/, '://***@'),
    generatedAt: new Date().toISOString(),
    tableCount: Object.keys(grouped).length,
    tables: Object.entries(grouped).map(([name, columns]) => ({ name, columns })),
    foreignKeys: fks.rows,
  };
  const target = path.resolve(__dirname, '../../docs/schema.json');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(output, null, 2), 'utf8');
  console.log(`Exported ${output.tableCount} tables and ${fks.rows.length} FK columns to ${target}`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
