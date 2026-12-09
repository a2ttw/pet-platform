-- Добавляем недостающий индекс по внешнему ключу (правило schema-foreign-key-indexes).
CREATE INDEX IF NOT EXISTS idx_vetdoc_doc_type ON vetdoc (doc_type_id);
