-- Add the organization-scoped Jory library catalogue.
-- The table stores metadata and source links, not copyrighted book files.
CREATE TABLE IF NOT EXISTS jory_library_books (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT,
  category TEXT NOT NULL,
  description TEXT,
  publisher TEXT,
  publication_year INTEGER,
  language TEXT,
  source_url TEXT NOT NULL,
  file_url TEXT,
  access_mode TEXT,
  license TEXT,
  file_format TEXT,
  tags TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at TEXT,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_jory_library_books_org_category
  ON jory_library_books(organization_id, category, is_active);
