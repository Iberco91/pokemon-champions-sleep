// Cálculo de Strength (calorías) semanal real para Snorlax — Fase 6
// (CLAUDE.md sección 1.4). Usa los datos confirmados en
// src/data/sleepBerries.js y src/data/sleepRecipes.js. La producción por
// hora viene de sleepProduction.js (modelo real por ayuda: % de ingrediente,
// slots desbloqueados y berries por ayuda). Antes (hasta 2026-11-27) se
// usaba "carry limit × ayudas por hora", que inflaba a los Pokémon con
// Inventory Up.
//
// Aproximación explícita: el proyecto no modela ventanas de sueño activas
// (el juego solo produce durante la sesión de sueño, no 24/7), así que se
// asume producción continua durante toda la semana (168h). Esto no afecta el
// ranking relativo entre Pokémon del optimizer, solo la magnitud absoluta
// del número reportado — mismo nivel de fidelity que el resto de la app.

import { FAVORITE_BERRY_MULTIPLIER, berryStrengthForLevel, getBerryBaseValue } from '../data/sleepBerries.js'
import { AVERAGE_WEEKLY_CRIT_MULTIPLIER, ingredientValues, recipeLevelBonusTable } from '../data/sleepRecipes.js'
import { computeHourlyProduction } from './sleepProduction.js'

const WEEKLY_HOURS = 24 * 7

// Strength semanal de berries que aporta un Pokémon (todas las especies
// entregan su berry asignada además de su especialidad, según CLAUDE.md 1.1).
export function computeWeeklyBerryStrength(entry, species, { areaBonus = 0, isFavorite = false } = {}) {
  if (!species) return 0
  const baseValue = getBerryBaseValue(species.berry_type)
  if (!baseValue) return 0
  const weeklyCount = (computeHourlyProduction(entry, species)?.berriesPerHour ?? 0) * WEEKLY_HOURS
  const perBerry =
    berryStrengthForLevel(baseValue, entry.level ?? 1, areaBonus) * (isFavorite ? FAVORITE_BERRY_MULTIPLIER : 1)
  return Math.round(weeklyCount * perBerry)
}

// Unidades semanales de cada ingrediente, solo de los slots desbloqueados al
// nivel actual del Pokémon y con la cantidad real de cada slot.
export function computeIngredientWeeklyCounts(entry, species) {
  const perHour = computeHourlyProduction(entry, species)?.ingredientsPerHour ?? {}
  return Object.fromEntries(Object.entries(perHour).map(([name, units]) => [name, units * WEEKLY_HOURS]))
}

// Valor real que aportarían `weeklyCount` unidades de un ingrediente si se
// cocinan en `recipe` a `recipeLevel`, incluyendo el bonus fijo de la receta
// y el promedio semanal de "Extra Tasty". 0 si el ingrediente no forma parte
// de la receta.
export function computeIngredientContributionValue(ingredientName, weeklyCount, recipe, recipeLevel) {
  const usesIngredient = recipe.ingredients.some((item) => item.name === ingredientName)
  if (!usesIngredient || !weeklyCount) return 0
  const level = Math.min(70, Math.max(1, Math.round(recipeLevel) || 1))
  const unitValue = (ingredientValues[ingredientName] ?? 0) * recipeLevelBonusTable[level] * (1 + recipe.bonus / 100)
  return weeklyCount * unitValue * AVERAGE_WEEKLY_CRIT_MULTIPLIER
}

// Suma, para toda la Box, cuánto valor semanal real podría aportarle su
// producción combinada de ingredientes a `recipe`. Sirve para elegir la
// receta objetivo real del tipo de plato de la semana (la que el box puede
// efectivamente cocinar), no la de mayor valor "en el papel".
export function scoreRecipeForBox(recipe, box, recipeLevel) {
  return box.reduce((total, entry) => {
    if (!entry.species) return total
    const weeklyCounts = computeIngredientWeeklyCounts(entry, entry.species)
    const entryValue = Object.entries(weeklyCounts).reduce(
      (sum, [ingredientName, weeklyCount]) =>
        sum + computeIngredientContributionValue(ingredientName, weeklyCount, recipe, recipeLevel),
      0,
    )
    return total + entryValue
  }, 0)
}
