-- Susi Labs (susilabs.in) — Initial PostgreSQL Schema
-- Run with: psql "$DATABASE_URL" -f db/migrations/001_initial_schema.sql

CREATE TABLE IF NOT EXISTS sketch_enquiries (
  id UUID PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  reply_method TEXT NOT NULL CHECK (reply_method IN ('email', 'phone', 'whatsapp')),
  contact_value TEXT NOT NULL,
  description TEXT NOT NULL,
  approximate_dimensions TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1,
  deadline TEXT NOT NULL DEFAULT '',
  material_hint TEXT NOT NULL DEFAULT '',
  file_meta JSONB,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'reviewing', 'quoted', 'approved', 'completed', 'archived')),
  staff_notes TEXT NOT NULL DEFAULT '',
  adjusted_price_paise BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sketch_enquiries_created_at ON sketch_enquiries (created_at DESC);

CREATE TABLE IF NOT EXISTS slice_jobs (
  id UUID PRIMARY KEY,
  visitor_session_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'checking_model', 'slicing', 'preparing_preview', 'completed', 'failed', 'cancelled')),
  file_meta JSONB NOT NULL,
  options JSONB NOT NULL,
  metrics JSONB,
  pricing JSONB,
  layer_preview_path TEXT,
  error_message TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 2,
  claimed_by TEXT,
  lease_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_slice_jobs_queue ON slice_jobs (status, lease_expires_at, created_at);
CREATE INDEX IF NOT EXISTS idx_slice_jobs_visitor ON slice_jobs (visitor_session_id);

CREATE TABLE IF NOT EXISTS quote_requests (
  id UUID PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  visitor_session_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('sliced_quote', 'manual_quote')),
  job_id UUID REFERENCES slice_jobs(id) ON DELETE SET NULL,
  file_meta JSONB,
  options JSONB NOT NULL,
  metrics JSONB,
  quote_snapshot JSONB,
  customer_name TEXT NOT NULL,
  customer_contact TEXT NOT NULL,
  pin_code TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'reviewing', 'quoted', 'approved', 'completed', 'archived')),
  staff_notes TEXT NOT NULL DEFAULT '',
  adjusted_price_paise BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_requests_created_at ON quote_requests (created_at DESC);

CREATE TABLE IF NOT EXISTS pricing_config (
  version TEXT PRIMARY KEY,
  config_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
