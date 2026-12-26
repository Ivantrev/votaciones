with reparto as(SELECT v.id as id, s.numero as sesion_numero, v.numero as numero, g.siglas as siglas, vo.sentido as sentido, count(*) as votos, round((count(*)/sum(count(*)) over (partition by g.siglas, v.id))*100,1) as porcentaje 
FROM voto vo
JOIN grupo_parlamentario g ON vo.grupo_id = g.id 
join votacion v on vo.votacion_id = v.id 
join sesion s on v.sesion_id = s.id
where vo.sentido <> 'No vota' group by v.id, s.numero, v.numero, g.siglas, vo.sentido)

select siglas, COUNT(DISTINCT id) as division from reparto WHERE porcentaje < 100 group by siglas order by division desc;

select numero, siglas, sentido, votos, porcentaje from reparto WHERE porcentaje < 100 order by numero, siglas, sentido;

SELECT s.numero as sesion, v.numero as votacion,
       v.votos_si, v.votos_no, v.abstenciones, v.no_votan,
       COUNT(*) FILTER (WHERE vo.sentido = 'Sí') AS contados_si,
       COUNT(*) FILTER (WHERE vo.sentido = 'No') AS contados_no,
       COUNT(*) FILTER (WHERE vo.sentido = 'Abstención') AS contados_abst,
       COUNT(*) FILTER (WHERE vo.sentido = 'No vota') AS contados_no_votan
       
FROM votacion v
LEFT JOIN voto vo ON vo.votacion_id = v.id 
LEFT JOIN sesion s ON s.id = v.sesion_id 
GROUP BY s.numero, v.id 
HAVING COUNT(*) FILTER (WHERE vo.sentido = 'Sí') <> v.votos_si
    OR COUNT(*) FILTER (WHERE vo.sentido = 'No') <> v.votos_no
    OR COUNT(*) FILTER (WHERE vo.sentido = 'Abstención') <> v.abstenciones 
    OR COUNT(*) FILTER (WHERE vo.sentido = 'No vota') <> v.no_votan 
ORDER BY s.numero, v.numero;

select sum(votos_si + votos_no + abstenciones + no_votan) as suma from votacion v;

-- Porcentaje de votaciones en las que cada grupo se dividió
-- (al menos un miembro votó distinto del resto, excluyendo "No vota").
-- Se calcula sobre las votaciones en las que el grupo participó.

SELECT siglas, COUNT(DISTINCT votacion_id) AS votaciones, COUNT(DISTINCT votacion_id) FILTER (WHERE porcentaje < 100) as con_division, round(100.0* COUNT(DISTINCT votacion_id) FILTER (WHERE porcentaje < 100)/COUNT(DISTINCT votacion_id),1) as pct_division
FROM reparto_grupo_votacion
GROUP BY siglas
ORDER BY con_division DESC;

-- Iniciativas cuyo texto de expediente contiene una palabra (aquí: "vivienda"),
-- una fila por iniciativa. Una iniciativa votada por puntos cuenta varias votaciones.
-- Comprobación (palabra "vivienda"): 22 iniciativas, 71 votaciones.

select left(v.texto_expediente, 120) as texto, count(*) as votaciones, min(s.fecha) as primera_fecha 
from votacion v 
join sesion s on s.id  = v.sesion_id 
where  v.texto_expediente  ilike '%vivienda%' group by v.texto_expediente order by primera_fecha;

-- Reparto de votos por grupo en una votación concreta (ejemplo: sesión 34, votación 3).

select g.siglas,
COUNT(*) FILTER (WHERE vo.sentido = 'Sí') as votos_si,
COUNT(*) FILTER (WHERE vo.sentido = 'No') as votos_no,
COUNT(*) FILTER (WHERE vo.sentido = 'Abstención') as abstenciones,
COUNT(*) FILTER (WHERE vo.sentido = 'No vota') as no_votan
from voto vo 
join grupo_parlamentario g on g.id = vo.grupo_id 
join votacion v on vo.votacion_id = v.id 
join sesion s on v.sesion_id = s.id
where s.numero = 34 and v.numero = 3 group by g.siglas order by g.siglas;

-- Comprobación: las sumas coinciden con los totales oficiales de votacion (160/182/0/7).

select votos_si, votos_no, abstenciones, no_votan
from votacion v join sesion s on v.sesion_id = s.id
where s.numero = 34 and v.numero = 3;