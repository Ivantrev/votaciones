# Votaciones del Congreso — XV Legislatura

Herramienta para consultar las votaciones del Congreso de los Diputados a partir de sus datos abiertos. Permite buscar por palabra en el texto de las iniciativas, ver cómo votó cada grupo parlamentario y comprobar si los diputados de un grupo votaron igual o se repartieron entre opciones distintas. Cada votación enlaza con su fuente oficial.

El proyecto muestra los votos tal como los publica el Congreso. No interpreta por qué vota cada grupo ni clasifica las iniciativas por tema.

Es además un **proyecto de aprendizaje de SQL**: la lógica de datos vive en PostgreSQL y no en el código de Python (ver [Qué SQL se practica](#qué-sql-se-practica)).

![Búsqueda](docs/captura.png)

![Detalle de una iniciativa y reparto por grupo](docs/captura_detalle.png)

## Qué se puede hacer

1. **Buscar** una palabra en el texto de las iniciativas (por ejemplo, "vivienda").
2. **Elegir una iniciativa** y ver sus votaciones. Si se votó por puntos, aparece cada punto con su enlace al JSON oficial.
3. **Elegir una votación** y ver cuántos diputados de cada grupo votaron Sí, No, Abstención o No vota.

## Datos y fuente

- **Fuente:** Congreso de los Diputados, datos abiertos de votaciones: <https://www.congreso.es/es/opendata/votaciones>.
- **Alcance:** XV Legislatura. 147 días con votaciones, 144 sesiones, 2175 votaciones y 760.518 votos individuales.
- **Fecha de descarga:** 25/12/2026.
- Los textos y los votos se guardan y se muestran **sin modificar**, como pide el aviso legal del sitio del Congreso, y cada votación enlaza con su archivo original.

## Cómo está hecho

- **PostgreSQL** como núcleo del proyecto: la lógica de datos está en SQL, no en Python.
- **Esquema relacional** (`sql/schema.sql`): `legislatura`, `sesion`, `grupo_parlamentario`, `votacion`, `diputado` y `voto`, con claves primarias y foráneas, restricciones `UNIQUE` y `CHECK`.
- **Carga repetible**: los cargadores se pueden ejecutar varias veces sin duplicar datos.
- **Vistas** (`sql/vistas.sql`): `votos_grupo_votacion` (reparto de votos por grupo y votación) y `reparto_grupo_votacion` (porcentaje de cada sentido dentro del grupo, con funciones de ventana).
- **Búsqueda de texto completo** en español sobre el texto del expediente, con un índice `GIN`.
- **Interfaz** en Streamlit, que solo ejecuta consultas SQL y muestra el resultado.

## Qué SQL se practica

Proyecto hecho para aprender SQL a partir de cero, con datos reales. Cada técnica está aplicada a un problema concreto del proyecto:

| Técnica | Dónde se usa | Archivo |
|---|---|---|
| Diseño relacional: claves primarias y foráneas, `UNIQUE`, `CHECK`, columnas `IDENTITY` | Las seis tablas y sus relaciones | `sql/schema.sql` |
| Carga repetible: `INSERT ... SELECT`, `ON CONFLICT DO NOTHING`, `WHERE NOT EXISTS` | Cargar sin duplicar datos al relanzar | `scripts/cargar_votaciones.py` |
| `JOIN` (interno y `LEFT JOIN`) | Unir votos, grupos, votaciones y sesiones; detectar votaciones sin votos | `sql/consultas.sql` |
| Agregación: `GROUP BY`, `HAVING`, `COUNT(DISTINCT ...)` | Totales por grupo y por votación | `sql/consultas.sql`, `sql/vistas.sql` |
| Agregación condicional: `COUNT(*) FILTER (WHERE ...)` | Reparto Sí / No / Abstención / No vota por grupo | `sql/vistas.sql` |
| Funciones de ventana: `SUM(...) OVER (PARTITION BY ...)` | Porcentaje de cada sentido dentro del grupo | `sql/vistas.sql` |
| Expresiones de tabla comunes (`WITH`) | Consulta de cohesión por grupo | `sql/consultas.sql` |
| Vistas | Consultas guardadas que consume la interfaz | `sql/vistas.sql` |
| Validación de datos con SQL | Comparar totales oficiales con votos contados | `sql/consultas.sql` |
| Búsqueda de texto completo: `to_tsvector`, `plainto_tsquery` | Buscar por palabra, con variantes | `app/app.py` |
| Índices y `EXPLAIN ANALYZE` | Índice `GIN` y medición antes y después | `sql/schema.sql` |
| Consultas parametrizadas | Pasar la palabra buscada sin concatenar texto | `app/app.py` |

## Rendimiento de la búsqueda

Con el índice, buscar "pensión" pasó de recorrer toda la tabla a usar el índice:

| | Plan | Tiempo (`EXPLAIN ANALYZE`) |
|---|---|---|
| Sin índice | `Seq Scan` | ≈ 74,6 ms |
| Con índice `GIN` | `Bitmap Index Scan` | ≈ 0,13 ms |

Es una medición con una sola ejecución de cada tipo, orientativa.

## Verificación de los datos

Para cada votación se comparan los totales oficiales (Sí, No, Abstención, No vota) con los votos individuales cargados (`sql/consultas.sql`).

- **2173 de 2175** votaciones coinciden exactamente en los cuatro sentidos.
- Las otras dos no traen votos individuales en la fuente (ver limitaciones).
- La suma de los totales oficiales es 761.218; hay 760.518 votos cargados, y la diferencia (700) son esas dos votaciones.

## Ejemplo de resultado

Porcentaje de votaciones en las que cada grupo se dividió (al menos un diputado votó distinto del resto del grupo, entre quienes votaron):

| Grupo | Votaciones | Con división | % |
|---|---|---|---|
| GMx | 2173 | 1735 | 79,8 |
| GP | 2171 | 137 | 6,3 |
| GSUMAR | 2173 | 84 | 3,9 |
| GS | 2173 | 65 | 3,0 |
| GVOX | 2171 | 56 | 2,6 |
| GEH Bildu | 2167 | 44 | 2,0 |
| GR | 2169 | 37 | 1,7 |
| GV (EAJ-PNV) | 2147 | 23 | 1,1 |
| GJxCAT | 2152 | 13 | 0,6 |

Cifras de cálculo propio sobre los datos del Congreso. Basta un solo diputado distinto para contar una división, y los grupos con más miembros tienen más ocasiones de que ocurra, por lo que los porcentajes no son una medida de "calidad" ni de disciplina.

## Decisiones de método

- **Grupo parlamentario, no partido.** El Congreso publica y vota por grupo, y un grupo no equivale necesariamente a un partido. Las siglas se guardan tal como vienen.
- **Datos literales.** No se corrigen, resumen ni etiquetan los textos. La búsqueda devuelve las votaciones cuyo texto contiene la palabra; no las clasifica por tema.
- **Texto completo en lugar de `LIKE`.** `ILIKE '%pensión%'` encuentra letras dentro de otras palabras: devolvió 6 votaciones, entre ellas tres de "suspensión". La búsqueda de texto completo entiende palabras y variantes (pensión, pensiones) y devolvió 5 con las dos formas.
- **Identificar cada votación por su `id`.** El número de votación solo es único dentro de su sesión, así que las consultas agrupan por el identificador interno.
- **El grupo se guarda por voto**, no solo por diputado.
- **Los porcentajes excluyen "No vota"**, para que un solo diputado ausente no cuente como división. Son cálculo propio; los totales oficiales se muestran aparte.

## Cómo se hizo

Proyecto de aprendizaje de SQL. El modelo de datos y las consultas analíticas los he escrito yo, con un asistente de IA como mentor que me guiaba sin darme la solución. El código de Python (carga de datos e interfaz) lo generó el asistente y yo lo he revisado, ejecutado y verificado contra la fuente oficial.

## Limitaciones

- **5 días sin JSON de votaciones**: 27/09/2023, 29/09/2023, 16/11/2023, 18/01/2024 y 02/10/2026. En la web del Congreso solo ofrecen un archivo ZIP; el del 02/10/2026 contiene solo imágenes. Esas votaciones no están en la base de datos.
- **2 votaciones sin votos individuales** en la fuente (sesión 89, votación 5, y sesión 202, votación 21): solo tienen los totales. Se desconoce el motivo.
- **4 votos con grupo vacío** en la fuente (dos diputados, en las sesiones 2 y 90), que se guardan tal cual.
- **Totales por debajo de 350** en algunas votaciones: la suma oficial queda 32 votos por debajo de 350 × 2175. Está en los propios totales del Congreso; no se ha comprobado la causa.
- **Homónimos.** El diputado se identifica por su nombre (los datos no traen identificador). Dos diputados con el mismo nombre se unirían en uno. La comprobación contra los totales oficiales no ha detectado ningún caso.
- **Nombre completo de los grupos**: la fuente solo trae siglas.

## Cómo reproducirlo

Requisitos: PostgreSQL, Python 3.10 o superior y Chrome o Edge.

1. **Instalar dependencias:** `pip install -r requirements.txt`
2. **Crear la base de datos** `congreso` y ejecutar `sql/schema.sql` y `sql/vistas.sql`.
3. **Descargar los datos.** Abre <https://www.congreso.es/es/opendata/votaciones>, pega `scripts/descargar_votaciones.js` en la consola del navegador (F12) y elige la carpeta `datos/XV`. Pon `MAX_DIAS = null` para descargarlos todos.
4. **Cargar las votaciones:** `python scripts/cargar_votaciones.py` (pide la contraseña de PostgreSQL).
5. **Recoger los enlaces oficiales.** Igual que el paso 3, con `scripts/recoger_urls.js`; guarda `urls_fuente.json` en `datos/datos_url/`. Luego: `python scripts/cargar_urls.py`.
6. **Configurar la aplicación.** Crea `.streamlit/secrets.toml` en la raíz del proyecto:
   ```toml
   [db]
   host = "localhost"
   port = 5432
   dbname = "congreso"
   user = "postgres"
   password = "tu_contraseña"
   ```
7. **Lanzarla desde la raíz:** `streamlit run app/app.py`

Los scripts de descarga se ejecutan en el navegador, solo hablan con `congreso.es` y hacen pausas entre peticiones para no sobrecargar el servidor.

## Estructura

```
├── app/           interfaz (Streamlit)
├── scripts/       descarga y carga de datos
├── sql/           esquema, vistas y consultas
├── datos/         datos descargados (no se suben)
└── requirements.txt
```
