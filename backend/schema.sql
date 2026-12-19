CREATE SCHEMA IF NOT EXISTS procurement;
CREATE TABLE IF NOT EXISTS procurement."Procured Data metadata" (
  id uuid PRIMARY KEY,
  metadata jsonb NOT NULL,
  active boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_dataset ON procurement."Procured Data metadata" (active) WHERE active;
CREATE TABLE IF NOT EXISTS procurement."Procured Data" (
  dataset_id uuid NOT NULL REFERENCES procurement."Procured Data metadata"(id),
  line integer NOT NULL,
  grn_date date NOT NULL,
  month text NOT NULL,
  fy integer NOT NULL,
  vendor text NOT NULL,
  code text NOT NULL,
  number text NOT NULL,
  category text NOT NULL,
  category_raw text NOT NULL,
  material jsonb NOT NULL,
  plastic numeric,
  recycled numeric,
  PRIMARY KEY (dataset_id, line)
);
CREATE INDEX IF NOT EXISTS grn_period ON procurement."Procured Data" (dataset_id, fy, month, line);
