import json
import getpass
from pathlib import Path
import psycopg
import sys

LEGISLATURA_ID = 15
ruta = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("datos/datos_url/urls_fuente.json")

datos = json.loads(ruta.read_text(encoding="utf-8"))
print(len(datos["urls"]), "URL en el archivo")

# La contraseña se pide al ejecutar: no queda escrita en el código
password = getpass.getpass("Contraseña de PostgreSQL: ")

conn = psycopg.connect(
    host="localhost", port=5432,
    dbname="congreso", user="postgres", password=password
)

actualizadas = 0
sin_votacion = []

with conn.transaction():
    with conn.cursor() as cur:
        for u in datos["urls"]:
            cur.execute(
                """
                UPDATE votacion v
                SET url_fuente = %s
                FROM sesion s
                WHERE v.sesion_id = s.id
                  AND s.legislatura_id = %s
                  AND s.numero = %s
                  AND v.numero = %s
                """,
                (u["url"], LEGISLATURA_ID, u["sesion"], u["votacion"]),
            )
            if cur.rowcount == 1:
                actualizadas += 1
            else:
                sin_votacion.append((u["sesion"], u["votacion"]))

conn.close()
print("Votaciones actualizadas:", actualizadas)
print("URL sin votacion en la base de datos:", sin_votacion)