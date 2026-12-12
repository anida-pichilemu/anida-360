-- ============================================================================
-- ANIDA 360° — Esquema inicial para Cloudflare D1 (SQLite)
-- Ejecutar con:
--   npx wrangler d1 execute anida-360-db --file=./schema.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS pasajes (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  localidad TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  audio_r2_key TEXT NOT NULL,
  json_r2_key TEXT NOT NULL,
  duracion_seg REAL NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_pasajes_localidad
  ON pasajes (localidad);

CREATE INDEX IF NOT EXISTS idx_pasajes_creado_en
  ON pasajes (creado_en DESC);

-- ============================================================================
-- Registros semilla opcionales (Secano Costero, Región de O'Higgins, Chile)
-- Descomentar tras subir los archivos homónimos al bucket R2 `anida-360-media`.
-- ============================================================================
-- INSERT OR IGNORE INTO pasajes (
--   id, titulo, localidad, descripcion, audio_r2_key, json_r2_key, duracion_seg
-- ) VALUES
--   (
--     'pichilemu-petrel-alba',
--     'Alba en Humedal Petrel',
--     'Pichilemu',
--     'Coro matinal de siete colores y trile entre totorales con brisa pacífica.',
--     'pasajes/pichilemu-petrel.wav',
--     'pasajes/pichilemu-petrel.json',
--     48.0
--   ),
--   (
--     'cahuil-estero-salinas',
--     'Marea baja en las salinas',
--     'Cáhuil',
--     'Taguas, pilpilenes y murmullo estuarial en los bordes de las cuarteles de sal.',
--     'pasajes/cahuil-salinas.wav',
--     'pasajes/cahuil-salinas.json',
--     54.0
--   ),
--   (
--     'punta-de-lobos-rompiente',
--     'Acantilado y viento sur',
--     'Punta de Lobos',
--     'Rompiente oceánica profunda, gaviotines y churrete costero sobre los farellones.',
--     'pasajes/punta-de-lobos.wav',
--     'pasajes/punta-de-lobos.json',
--     52.0
--   );
