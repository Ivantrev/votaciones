import json
from datetime import datetime
from pathlib import Path
import psycopg
import getpass
import sys

LEGISLATURA_ID = 15
carpeta = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("datos/XV")

archivos = sorted(
    ruta for ruta in carpeta.rglob("*.json")
    if not ruta.name.startswith("registro_descarga")
)
print(len(archivos), "archivos encontrados")

def cargar_votacion(ruta, cur):
    # --- 1. Leer el JSON y preparar las variables ---
    with open(ruta, encoding="utf-8") as f:
        datos = json.load(f)

    info = datos["informacion"]
    tot = datos["totales"]

    numero_sesion = info["sesion"]
    fecha = datetime.strptime(info["fecha"], "%d/%m/%Y").date()
    numero_votacion = info["numeroVotacion"]
    titulo = info["titulo"].strip()
    texto_expediente = info["textoExpediente"].strip()
    titulo_subgrupo = info["tituloSubGrupo"].strip() or None
    texto_subgrupo = info["textoSubGrupo"].strip() or None
    asentimiento = tot["asentimiento"]
    presentes = tot["presentes"]
    votos_si = tot["afavor"]
    votos_no = tot["enContra"]
    abstenciones = tot["abstenciones"]
    no_votan = tot["noVotan"]

    # --- 2. Sesión ---
    cur.execute(
        """
        INSERT INTO sesion (legislatura_id, numero, fecha)
        VALUES (%s, %s, %s)
        ON CONFLICT (legislatura_id, numero) DO NOTHING
        """,
        (LEGISLATURA_ID, numero_sesion, fecha),
    )
    cur.execute(
        "SELECT id FROM sesion WHERE legislatura_id = %s AND numero = %s",
        (LEGISLATURA_ID, numero_sesion),
    )
    sesion_id = cur.fetchone()[0]

    # --- 3. Votación ---
    cur.execute(
        """
        INSERT INTO votacion
            (sesion_id, numero, titulo, texto_expediente,
             titulo_subgrupo, texto_subgrupo, asentimiento,
             presentes, votos_si, votos_no, abstenciones, no_votan)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (sesion_id, numero) DO NOTHING
        """,
        (sesion_id, numero_votacion, titulo, texto_expediente,
         titulo_subgrupo, texto_subgrupo, asentimiento,
         presentes, votos_si, votos_no, abstenciones, no_votan),
    )
    cur.execute(
        "SELECT id FROM votacion WHERE sesion_id = %s AND numero = %s",
        (sesion_id, numero_votacion),
    )
    votacion_id = cur.fetchone()[0]

    # --- 4. Diputados, grupos y votos ---
    for v in datos["votaciones"]:
        nombre = v["diputado"].strip()
        siglas = v["grupo"].strip()
        sentido = v["voto"].strip()

        cur.execute(
            """
            INSERT INTO diputado (nombre)
            SELECT %s
            WHERE NOT EXISTS (
                SELECT 1 FROM diputado WHERE nombre = %s
            )
            """,
            (nombre, nombre),
        )
        cur.execute(
            """
            INSERT INTO grupo_parlamentario (legislatura_id, siglas)
            SELECT %s, %s
            WHERE NOT EXISTS (
                SELECT 1 FROM grupo_parlamentario
                WHERE legislatura_id = %s AND siglas = %s
            )
            """,
            (LEGISLATURA_ID, siglas, LEGISLATURA_ID, siglas),
        )
        cur.execute(
            """
            INSERT INTO voto (votacion_id, diputado_id, grupo_id, sentido)
            SELECT %s, d.id, g.id, %s
            FROM diputado d, grupo_parlamentario g
            WHERE d.nombre = %s
              AND g.legislatura_id = %s
              AND g.siglas = %s
            ON CONFLICT (votacion_id, diputado_id) DO NOTHING
            """,
            (votacion_id, sentido, nombre, LEGISLATURA_ID, siglas),
        )

    return votacion_id


# --- Programa principal ---
password = getpass.getpass("Contraseña de PostgreSQL: ")

conn = psycopg.connect(
    host="localhost", port=5432,
    dbname="congreso", user="postgres", password=password
)

for ruta in archivos:
    try:
        with conn.transaction():
            with conn.cursor() as cur:
                cargar_votacion(ruta, cur)
        print("OK", ruta.name)
    except Exception as e:
        print("ERROR", ruta.name, e)

conn.close()