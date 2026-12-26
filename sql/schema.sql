-- Esquema de la base de datos "congreso" (PostgreSQL).
-- Datos: votaciones del Congreso de los Diputados, XV Legislatura (datos abiertos).
-- Los textos y los votos se guardan tal como los publica el Congreso, sin modificar.

CREATE TABLE legislatura (
    id           SMALLINT PRIMARY KEY,
    numero       TEXT NOT NULL UNIQUE,      -- numeración romana, p. ej. 'XV'
    fecha_inicio DATE
);

CREATE TABLE sesion (
    id             SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    legislatura_id SMALLINT NOT NULL REFERENCES legislatura(id),
    numero         INTEGER  NOT NULL,       -- número de sesión según el Congreso
    fecha          DATE     NOT NULL,
    UNIQUE (legislatura_id, numero)
);

-- El Congreso publica y vota por grupo parlamentario, que no equivale a un partido.
-- En 4 votos (2 diputados) el grupo viene vacío en la fuente y se guarda como cadena vacía.
CREATE TABLE grupo_parlamentario (
    id             SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    legislatura_id SMALLINT NOT NULL REFERENCES legislatura(id),
    siglas         TEXT NOT NULL,           -- literal de la fuente
    nombre         TEXT NULL,               -- sin rellenar: la fuente no lo trae
    UNIQUE (legislatura_id, siglas)
);

CREATE TABLE votacion (
    id               INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sesion_id        SMALLINT NOT NULL REFERENCES sesion(id),
    numero           INTEGER  NOT NULL,     -- único solo dentro de su sesión
    titulo           TEXT NOT NULL,
    texto_expediente TEXT NOT NULL,
    titulo_subgrupo  TEXT NULL,             -- p. ej. "Votación separada por puntos"
    texto_subgrupo   TEXT NULL,             -- p. ej. "Punto 2.1"
    asentimiento     TEXT NULL,
    presentes        INTEGER NOT NULL,      -- totales oficiales
    votos_si         INTEGER NOT NULL,
    votos_no         INTEGER NOT NULL,
    abstenciones     INTEGER NOT NULL,
    no_votan         INTEGER NOT NULL,
    url_fuente       TEXT,                  -- JSON oficial de esta votación
    UNIQUE (sesion_id, numero)
);

-- Limitación conocida: si dos diputados compartieran nombre exacto, se unirían en uno.
-- La comprobación contra los totales oficiales no ha detectado ningún caso.
CREATE TABLE diputado (
    id     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre TEXT NOT NULL,
    CONSTRAINT diputado_nombre_unico UNIQUE (nombre)
);

-- El grupo se guarda por voto, no solo por diputado.
CREATE TABLE voto (
    votacion_id INTEGER  NOT NULL REFERENCES votacion(id),
    diputado_id INTEGER  NOT NULL REFERENCES diputado(id),
    grupo_id    SMALLINT NOT NULL REFERENCES grupo_parlamentario(id),
    sentido     TEXT     NOT NULL CHECK (sentido IN ('Sí', 'No', 'Abstención', 'No vota')),
    PRIMARY KEY (votacion_id, diputado_id)
);

-- Búsqueda de texto completo en español sobre el texto del expediente.
-- Las consultas deben usar exactamente esta expresión para aprovechar el índice.
CREATE INDEX idx_votacion_texto_fts
    ON votacion USING GIN (to_tsvector('spanish', texto_expediente));

-- Datos de partida
INSERT INTO legislatura (id, numero) VALUES (15, 'XV')
ON CONFLICT (id) DO NOTHING;