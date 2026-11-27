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
//
// Proyección a la forma final (usuario 2026-11-27): para que un Charmander y
// un Charizard se comparen en igualdad, las cifras informativas (frecuencia,
// prob. de ingrediente, producción, carry limit) se calculan con la especie
// final de la línea, que es en lo que el Pokémon se va a convertir. La calidad
// del ejemplar se sigue evaluando con su especie actual: no cambia con la
// forma, porque se mide contra el ideal de su propia especie (verificado con
// un mismo build como Charmander y como Charizard → 78% en ambos).
// `finalSpecies` viene de resolveFinalEvolution; null = sin proyección.
export function projectEntryAtLevel(entry, species, nature, targetLevel, finalSpecies = null) {
  const projectedEntry = { ...entry, level: targetLevel }
  const productionSpecies = finalSpecies ?? species
  const carryLimit = computeCarryLimit(projectedEntry, productionSpecies)
  const production = computeHourlyProduction(projectedEntry, productionSpecies, nature)
  const evaluation = species ? evaluateSleepPokemon({ entry: projectedEntry, species, nature }) : null

  return {
    entry,
    species,
    productionSpecies,
    isProjected: Boolean(finalSpecies && finalSpecies.name !== species?.name),
    targetLevel,
    carryLimit,
    frequencySeconds: production?.frequencySeconds ?? null,
    production,
    evaluation,
  }
}

// Forma final de la línea evolutiva de `species`, buscada en el catálogo de
// especies. Devuelve:
//   { finalSpecies: species }      si ya es forma final (o no evoluciona);
//   { finalSpecies: <final> }      si la línea tiene una sola forma final;
//   { finalSpecies: null, branchOptions: [...] } si la línea se ramifica
//   (Eevee, Ralts, Slowpoke, Toxel) y aún no se sabe en qué evolucionará, o
//   si el catálogo todavía no cargó.
export function resolveFinalEvolution(species, catalog) {
  if (!species) return { finalSpecies: null, branchOptions: [] }
  if ((species.remaining_evolutions ?? 0) === 0) return { finalSpecies: species, branchOptions: [] }
  const family = getEvolutionFamily(species.name)
  const finals = catalog.filter((candidate) => family.includes(candidate.name) && candidate.remaining_evolutions === 0)
  if (finals.length === 1) return { finalSpecies: finals[0], branchOptions: [] }
  return { finalSpecies: null, branchOptions: finals.map((candidate) => candidate.name) }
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
