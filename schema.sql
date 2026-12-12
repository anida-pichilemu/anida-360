-- ============================================================================
-- ANIDA 360° — Esquema unificado para Cloudflare D1 (SQLite)
-- Soporta los 3 tipos de contenido (`paisaje`, `ultrasonico`, `recorrido_360`)
-- y la tabla `registros_especies` para fichas individuales filtradas en D1/R2.
-- Ejecutar con:
--   npx wrangler d1 execute anida-360-db --remote --file=./schema.sql
-- ============================================================================

-- 1. Pasajes Sonoros (paisaje audible 20 Hz - 20 kHz y espectro ultrasonico 20 kHz - 96 kHz)
CREATE TABLE IF NOT EXISTS pasajes (
  id TEXT PRIMARY KEY,
  tipo_contenido TEXT NOT NULL DEFAULT 'paisaje',
  titulo TEXT NOT NULL,
  localidad TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  audio_r2_key TEXT NOT NULL,
  json_r2_key TEXT NOT NULL,
  duracion_seg REAL NOT NULL DEFAULT 0,
  sample_rate INTEGER NOT NULL DEFAULT 48000,
  tipo_registro TEXT NOT NULL DEFAULT 'pasaje',
  especie_nombre TEXT NOT NULL DEFAULT '',
  especie_cientifica TEXT NOT NULL DEFAULT '',
  ficha_json TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_pasajes_localidad
  ON pasajes (localidad);

CREATE INDEX IF NOT EXISTS idx_pasajes_tipo_contenido
  ON pasajes (tipo_contenido);

CREATE INDEX IF NOT EXISTS idx_pasajes_creado_en
  ON pasajes (creado_en DESC);

-- 2. Registros Individuales de Especies (fichas y audio aislado por ave en D1 + R2)
CREATE TABLE IF NOT EXISTS registros_especies (
  id TEXT PRIMARY KEY,
  pasaje_origen_id TEXT NOT NULL DEFAULT '',
  titulo TEXT NOT NULL,
  localidad TEXT NOT NULL,
  especie_nombre TEXT NOT NULL,
  especie_cientifica TEXT NOT NULL DEFAULT '',
  habitat TEXT NOT NULL DEFAULT '',
  hz_min REAL NOT NULL DEFAULT 0,
  hz_max REAL NOT NULL DEFAULT 0,
  descripcion_canto TEXT NOT NULL DEFAULT '',
  ficha_json TEXT NOT NULL DEFAULT '{}',
  audio_r2_key TEXT NOT NULL,
  json_r2_key TEXT NOT NULL,
  duracion_seg REAL NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_registros_especies_localidad
  ON registros_especies (localidad);

CREATE INDEX IF NOT EXISTS idx_registros_especies_nombre
  ON registros_especies (especie_nombre);

CREATE INDEX IF NOT EXISTS idx_registros_especies_creado_en
  ON registros_especies (creado_en DESC);

-- 3. Recorridos 360° (inmersión territorial multi-cámara con calibración de horizonte)
CREATE TABLE IF NOT EXISTS recorridos (
  id TEXT PRIMARY KEY,
  tipo_contenido TEXT NOT NULL DEFAULT 'recorrido_360',
  titulo TEXT NOT NULL,
  localidad TEXT NOT NULL,
  subtitulo TEXT NOT NULL DEFAULT '',
  ecosistema TEXT NOT NULL DEFAULT '',
  coordenadas_geo TEXT NOT NULL DEFAULT '',
  descripcion TEXT NOT NULL DEFAULT '',
  camara_modelo TEXT NOT NULL DEFAULT '',
  grabadora_audio TEXT NOT NULL DEFAULT '',
  yaw_inicial REAL NOT NULL DEFAULT 0,
  panorama_r2_key TEXT NOT NULL,
  panorama_tipo TEXT NOT NULL DEFAULT 'imagen',
  audio_r2_key TEXT NOT NULL DEFAULT '',
  json_r2_key TEXT NOT NULL DEFAULT '',
  hotspots_json TEXT NOT NULL DEFAULT '[]',
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_recorridos_localidad
  ON recorridos (localidad);

CREATE INDEX IF NOT EXISTS idx_recorridos_creado_en
  ON recorridos (creado_en DESC);

-- 4. Configuración de autenticación de administrador (PBKDF2 + clave de sesión)
CREATE TABLE IF NOT EXISTS admin_config (
  id TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
