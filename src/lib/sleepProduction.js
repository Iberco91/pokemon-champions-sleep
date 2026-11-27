// Real per-help production model of a Pokémon Sleep helper, shared by the
// evolution comparator (CLAUDE.md 1.3) and the team Optimizer (1.4).
//
// Each help brings EITHER ingredients (probability = ingredient chance) OR
// berries (the rest). Same rules as the RP formula ported from nerolis-lab
// (sleepRp.js), already verified against in-game RP:
//   - Ingredient chance = species % × nature (Ingredient Finding) × Ingredient
//     Finder S/M.
//   - The ingredient comes from one of the slots unlocked at the Pokémon's
//     level (A at 1, B at 30, C at 60), picked evenly; each slot brings its
//     real in-game quantity (sleepIngredientSlots.js).
//   - Berries per help: 2 for Berries specialists, 1 otherwise, +1 with
//     Berry Finding S.
//
// The carry limit (bag size) does NOT multiply production: it only caps how
// much is stored while the user sleeps. Before 2026-11-27 the app computed
// "carry limit × helps per hour", so Inventory Up looked like it doubled
// production (two Fuecoco with the same frequency ranked 20.9 vs 10 units/h).
// Bag overflow during the night is not modeled yet.

import { natureOptions } from '../data/sleepData.js'
import { getBerryBaseValue, berryStrengthForLevel } from '../data/sleepBerries.js'
import { ingredientValues } from '../data/sleepRecipes.js'
import { getIngredientQuantity } from '../data/sleepIngredientSlots.js'
import { computeFrequencySeconds, getActiveSubskills } from './sleepStats.js'
import { getIngredientChance } from './sleepRp.js'

const SECONDS_PER_HOUR = 3600

export const INGREDIENT_SLOT_UNLOCKS = [
  { slot: 'a', field: 'ingredient_a', unlockLevel: 1 },
  { slot: 'b', field: 'ingredient_b', unlockLevel: 30 },
  { slot: 'c', field: 'ingredient_c', unlockLevel: 60 },
]

export function getEntryNature(entry) {
  return natureOptions.find((option) => option.name === entry.nature) ?? null
}

export function getBerriesPerDrop(entry, species) {
  const base = species.specialty === 'Berries' ? 2 : 1
  return base + (getActiveSubskills(entry).includes('Berry Finding S') ? 1 : 0)
}

// Hourly production at the entry's own level. `nature` defaults to the
// entry's saved nature. Returns null without species.
export function computeHourlyProduction(entry, species, nature = getEntryNature(entry), { areaBonus = 0 } = {}) {
  if (!species) return null
  const level = entry.level ?? 1
  const frequencySeconds = computeFrequencySeconds(entry, species, nature)
  const helpsPerHour = frequencySeconds ? SECONDS_PER_HOUR / frequencySeconds : 0

  const unlockedSlots = INGREDIENT_SLOT_UNLOCKS.filter(
    (tier) => entry[tier.field] && level >= tier.unlockLevel,
  )
  // Without any ingredient registered, every help counts as berries.
  const ingredientChance = unlockedSlots.length > 0 ? getIngredientChance(entry, species, nature) : 0

  const berriesPerHour = helpsPerHour * (1 - ingredientChance) * getBerriesPerDrop(entry, species)

  const ingredientsPerHour = {}
  for (const tier of unlockedSlots) {
    const name = entry[tier.field]
    const quantity = getIngredientQuantity(species.name, tier.slot, name) ?? 0
    const units = (helpsPerHour * ingredientChance * quantity) / unlockedSlots.length
    ingredientsPerHour[name] = (ingredientsPerHour[name] ?? 0) + units
  }
  const totalIngredientsPerHour = Object.values(ingredientsPerHour).reduce((sum, units) => sum + units, 0)

  // Raw strength per hour: berries at their level strength + ingredients at
  // their base value (without the dish bonus, which depends on the recipe).
  const berryStrength = berryStrengthForLevel(getBerryBaseValue(species.berry_type) ?? 0, level, areaBonus)
  const ingredientStrength = Object.entries(ingredientsPerHour).reduce(
    (sum, [name, units]) => sum + units * (ingredientValues[name] ?? 0),
    0,
  )
  const strengthPerHour = berriesPerHour * berryStrength + ingredientStrength

  return {
    frequencySeconds,
    helpsPerHour,
    ingredientChance,
    berriesPerHour,
    ingredientsPerHour,
    totalIngredientsPerHour,
    strengthPerHour,
  }
}

// Ingredient chance shown in the UI (includes the nature factor, unlike the
// species base %).
export function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`
}
