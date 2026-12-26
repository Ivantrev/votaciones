import pandas as pd
import psycopg
import streamlit as st

st.title("Votaciones del Congreso - XV Legislatura")

st.caption(
    "Fuente: Congreso de los Diputados, datos abiertos de votaciones "
    "(https://www.congreso.es/es/opendata/votaciones). "
    "Datos de la XV Legislatura descargados el 25/12/2026. "
    "Los textos y los votos se muestran tal como los publica el Congreso, sin modificar."
)
st.caption(
    "Los votos se agrupan por grupo parlamentario, como los publica el Congreso: "
    "un grupo no equivale necesariamente a un partido. "
    "La búsqueda devuelve las votaciones cuyo texto contiene la palabra escrita; "
    "no clasifica las votaciones por tema."
)

@st.cache_data
def consultar(sql, params=None):
    cfg = st.secrets["db"]
    with psycopg.connect(
        host=cfg["host"], port=cfg["port"], dbname=cfg["dbname"],
        user=cfg["user"], password=cfg["password"],
    ) as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            columnas = [c.name for c in cur.description]
            return pd.DataFrame(cur.fetchall(), columns=columnas)
        


palabra = st.text_input("Buscar una palabra en las votaciones", "vivienda")

CONSULTA = """
    SELECT left(v.texto_expediente, 120) AS texto,
       count(*) AS votaciones,
       min(s.fecha) AS primera_fecha,
       v.texto_expediente AS texto_completo
    FROM votacion v
    JOIN sesion s ON v.sesion_id = s.id
    WHERE to_tsvector('spanish', v.texto_expediente) @@ plainto_tsquery('spanish', %s)
    GROUP BY v.texto_expediente
    ORDER BY primera_fecha
"""

DETALLE = """
    SELECT v.id AS votacion_id,
       s.numero AS sesion,
       v.numero AS votacion,
       v.titulo_subgrupo AS tipo,
       v.texto_subgrupo AS punto,
       v.url_fuente
    FROM votacion v
    JOIN sesion s ON v.sesion_id = s.id
    WHERE v.texto_expediente = %s
    ORDER BY s.numero, v.numero
"""
REPARTO = """
    SELECT siglas, votos_si, votos_no, abstenciones, no_votan
    FROM votos_grupo_votacion
    WHERE votacion_id = %s
    ORDER BY siglas
"""

if palabra:
    resultados = consultar(CONSULTA, (palabra,))
    st.dataframe(resultados.drop(columns="texto_completo"))

    if not resultados.empty:
        elegida = st.selectbox(
            "Elige una iniciativa para ver sus votaciones",
            resultados["texto_completo"],
            format_func=lambda t: t[:120],
        )
        detalle = consultar(DETALLE, (elegida,))
        st.dataframe(
            detalle.drop(columns="votacion_id"),
            hide_index=True,
            column_config={
                "url_fuente": st.column_config.LinkColumn("Fuente oficial", display_text="Ver JSON oficial")
            },
        )
        
        fila = st.selectbox(
            "Elige una votación para ver el reparto por grupo",
            detalle.index,
            format_func=lambda i: f"Sesión {detalle.loc[i, 'sesion']}, votación {detalle.loc[i, 'votacion']}: {detalle.loc[i, 'punto']}",
        )
        votacion_id = int(detalle.loc[fila, "votacion_id"])
        reparto = consultar(REPARTO, (votacion_id,))
        st.dataframe(reparto, hide_index=True)