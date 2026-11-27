// Comparador evolutivo / sustitución de box (Fase 5 — CLAUDE.md sección 1.3).
// Proyecta el rendimiento de cada Pokémon de una misma línea evolutiva a un
// nivel objetivo (ej. 30 o 50) reutilizando el motor de stats de sleepStats.js,
// el modelo de producción real de sleepProduction.js y el scoring de la Fase 4
// (sleepScoring.js).

import { getEvolutionFamily } from '../data/sleepData.js'
import { computeCarryLimit } from './sleepStats.js'
import { computeHourlyProduction } from './sleepProduction.js'
import { evaluateSleepPokemon } from './sleepScoring.js'

// Proyecta una entry del box a un nivel objetivo: los sub-skills ya asignados
// y los slots de ingrediente (B en nv.30, C en nv.60) se activan según el
// nivel objetivo, igual que en el box real una vez que el Pokémon suba de
// nivel. La "Mejor proyección" se decide por la calidad del ejemplar (ver
// rankProjections). La producción real y el carry limit se muestran como
// información; el carry limit no multiplica la producción (sleepProduction.js).
export function projectEntryAtLevel(entry, species, nature, targetLevel) {
  const projectedEntry = { ...entry, level: targetLevel }
  const carryLimit = computeCarryLimit(projectedEntry, species)
  const production = computeHourlyProduction(projectedEntry, species, nature)
  const evaluation = species ? evaluateSleepPokemon({ entry: projectedEntry, species, nature }) : null

  return {
    entry,
    species,
    targetLevel,
    carryLimit,
    frequencySeconds: production?.frequencySeconds ?? null,
    production,
    evaluation,
  }
}

// Busca en el box otros ejemplares de la misma especie o línea evolutiva que
// la del Pokémon indicado.
export function findEvolutionFamilyInBox(box, speciesName) {
  const family = getEvolutionFamily(speciesName)
  return box.filter((entry) => family.includes(entry.species?.name))
}

// Ordena de mayor a menor calidad del ejemplar (empate: mayor fuerza por
// hora) y marca la mejor. Usuario 2026-11-27: la fuerza por hora valora los
// ingredientes sueltos, sin el bonus del plato, así que premiaba Berry
// Finding S en un Fuecoco (Ingredients) por sobre uno AAA de mejor calidad —
// el mismo sesgo que sleepScoring.js ya excluye. La calidad decide; la
// producción real queda como información.
export function rankProjections(projections) {
  const sorted = [...projections].sort(
    (a, b) =>
      (b.evaluation?.score ?? 0) - (a.evaluation?.score ?? 0) ||
      (b.production?.strengthPerHour ?? 0) - (a.production?.strengthPerHour ?? 0),
  )
  return sorted.map((projection, index) => ({ ...projection, isBest: index === 0 && sorted.length > 1 }))
}
