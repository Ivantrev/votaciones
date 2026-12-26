-- Reparto de votos por grupo en cada votación, con el porcentaje de cada sentido
-- dentro del grupo. Excluye "No vota". Un porcentaje < 100 en algún sentido
-- indica que el grupo no votó unido en esa votación

DROP VIEW IF EXISTS reparto_grupo_votacion;
CREATE VIEW reparto_grupo_votacion AS
SELECT v.id AS votacion_id,
       s.numero AS sesion_numero,
       v.numero AS numero,
       g.siglas AS siglas,
       vo.sentido AS sentido,
       count(*) AS votos,
       round((count(*) / sum(count(*)) OVER (PARTITION BY g.siglas, v.id)) * 100, 1) AS porcentaje
FROM voto vo
JOIN grupo_parlamentario g ON vo.grupo_id = g.id
JOIN votacion v ON vo.votacion_id = v.id
JOIN sesion s ON v.sesion_id = s.id
WHERE vo.sentido <> 'No vota'
GROUP BY v.id, s.numero, v.numero, g.siglas, vo.sentido;

-- Reparto de votos por grupo y votación (Sí / No / Abstención / No vota).
-- Una fila por (votación, grupo). Los totales por votación coinciden con los oficiales.

DROP VIEW IF EXISTS votos_grupo_votacion;
CREATE VIEW votos_grupo_votacion AS
SELECT v.id AS votacion_id,
       s.numero AS sesion,
       v.numero AS votacion,
       g.siglas AS siglas,
       count(*) FILTER (WHERE vo.sentido = 'Sí') AS votos_si,
       count(*) FILTER (WHERE vo.sentido = 'No') AS votos_no,
       count(*) FILTER (WHERE vo.sentido = 'Abstención') AS abstenciones,
       count(*) FILTER (WHERE vo.sentido = 'No vota') AS no_votan
FROM voto vo
JOIN grupo_parlamentario g ON g.id = vo.grupo_id
JOIN votacion v ON vo.votacion_id = v.id
JOIN sesion s ON v.sesion_id = s.id
GROUP BY v.id, s.numero, v.numero, g.siglas;