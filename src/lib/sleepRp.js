// Cálculo real de RP (Fase 7 — CLAUDE.md 1.1). Puerto fiel de la fórmula de
// nerolis-lab/nerolis-lab (common/src/utils/rp-utils/rp.ts, Apache-2.0),
// verificado 2026-08-29 contra un caso real: Gengar nv.65, Ribbon 3, Skill
// Level 6, sub-skills Sleep EXP Bonus/Inventory Up M/Ingredient Finder M,
// naturaleza Quiet, ingredientes Fiery Herb/Tasty Mushroom/Pure Oil → RP 6539.
// Reemplaza el placeholder `estimateRp = nivel * 15`.

import { getNatureStatFactor, natureOptions, subskillLevels } from '../data/sleepData.js'
import { getActiveSubskills, computeFrequencyMultiplier } from './sleepStats.js'
import { getBerryBaseValue, berryStrengthForLevel } from '../data/sleepBerries.js'
import { ingredientValues } from '../data/sleepRecipes.js'
import { getIngredientSlotOptions, getIngredientQuantity } from '../data/sleepIngredientSlots.js'
import {
  mainSkillRpTable,
  getIngredientGrowthFactor,
  INGREDIENT_FINDER_AMOUNTS,
  SKILL_TRIGGER_AMOUNTS,
  MISC_RP_SUBSKILL_FACTORS,
  floorWithCorrection,
} from '../data/sleepRpTables.js'

export function getIngredientChance(entry, species, nature) {
  const subskills = getActiveSubskills(entry)
  const finderMultiplier =
    Math.round(
      (1 +
        (subskills.includes('Ingredient Finder M') ? INGREDIENT_FINDER_AMOUNTS['Ingredient Finder M'] : 0) +
        (subskills.includes('Ingredient Finder S') ? INGREDIENT_FINDER_AMOUNTS['Ingredient Finder S'] : 0)) *
        100,
    ) / 100
  const natureFactor = getNatureStatFactor(nature, 'Ingredient Finding')
  return floorWithCorrection(((species.ingredient_percentage ?? 0) / 100) * natureFactor * finderMultiplier, 4)
}

function getSkillChance(entry, species, nature) {
  const subskills = getActiveSubskills(entry)
  const triggerMultiplier =
    Math.round(
      (1 +
        (subskills.includes('Skill Trigger M') ? SKILL_TRIGGER_AMOUNTS['Skill Trigger M'] : 0) +
        (subskills.includes('Skill Trigger S') ? SKILL_TRIGGER_AMOUNTS['Skill Trigger S'] : 0)) *
        100,
    ) / 100
  const natureFactor = getNatureStatFactor(nature, 'Main Skill Chance')
  return floorWithCorrection(((species.skill_percentage ?? 0) / 100) * natureFactor * triggerMultiplier, 4)
}

// helpFactor: representación de "ayudas por hora" propia de la fórmula de RP
// (distinta en su redondeo a computeFrequencySeconds, que sirve para mostrar
// la frecuencia — misma base, uso distinto, igual que en la fuente original).
function getHelpFactor(entry, species, nature) {
  // nerolis-lab trunca el multiplicador a 4 decimales (computeFrequencyMultiplier
  // lo redondea para mostrar la frecuencia).
  const multiplier = floorWithCorrection(computeFrequencyMultiplier(entry, species, nature, { raw: true }), 4)
  return 5 * floorWithCorrection(3600 / (species.base_frequency_seconds * multiplier), 2)
}

// ingredientsValue = promedio de (cantidad recolectada × valor del
// ingrediente) entre los slots ya desbloqueados al nivel actual. La cantidad
// por slot/ingrediente ya viene fija en speciesIngredientSlots.js (son los
// mismos números reales del juego, ya ajustados por especialidad — un
// Pokémon de tipo Ingredients trae el doble de cantidad en sus slots que uno
// de otra especialidad, sin que el código tenga que aplicar ningún factor
// aparte). CORREGIDO 2026-09-03: la versión anterior reconstruía "amount"
// a mano (baseStrength/dropValue con factores 1/2.25/3.6 inventados) en vez
// de usar la cantidad real — coincidía por casualidad en algunos casos
// (ej. Gengar) pero daba mal en otros (detectado con una Gardevoir real:
// RP del sistema 6099 vs RP del juego 6046). Fórmula real verificada contra
// nerolis-lab/nerolis-lab (common/src/utils/rp-utils/rp.ts, método
// `ingredientFactor`).
function getIngredientFactor(entry, species, helpFactor, ingredientChance) {
  const level = entry.level ?? 1
  const tiers = [
    { slot: 'a', unlockLevel: 1, ingredient: entry.ingredient_a },
    { slot: 'b', unlockLevel: 30, ingredient: entry.ingredient_b },
    { slot: 'c', unlockLevel: 60, ingredient: entry.ingredient_c },
  ].filter((tier) => tier.ingredient && level >= tier.unlockLevel)

  if (tiers.length === 0) return 0

  const total = tiers.reduce((sum, tier) => {
    const quantity = getIngredientQuantity(species.name, tier.slot, tier.ingredient) ?? 0
    const value = ingredientValues[tier.ingredient] ?? 0
    return sum + quantity * value
  }, 0)
  const ingredientsValue = Math.floor(total / tiers.length)
  const ingredientGrowth = getIngredientGrowthFactor(level)

  return floorWithCorrection(helpFactor * ingredientChance * ingredientsValue * ingredientGrowth, 2)
}

function getBerryFactor(entry, species, helpFactor, ingredientChance) {
  const level = entry.level ?? 1
  const berriesPerDrop = (species.specialty === 'Berries' ? 2 : 1) + (getActiveSubskills(entry).includes('Berry Finding S') ? 1 : 0)
  const baseValue = getBerryBaseValue(species.berry_type)
  const berryValue = berriesPerDrop * berryStrengthForLevel(baseValue, level)
  return floorWithCorrection(helpFactor * (1 - ingredientChance) * berryValue, 2)
}

function getSkillFactor(entry, species, helpFactor, skillChance) {
  const skillLevel = entry.skill_level ?? 1
  const skillValue = mainSkillRpTable[species.main_skill]?.[skillLevel - 1] ?? 0
  return floorWithCorrection(helpFactor * skillChance * skillValue, 2)
}

function getMiscFactor(entry, nature) {
  const energyFactor = getNatureStatFactor(nature, 'Energy Recovery')
  const convertedNatureEnergy = energyFactor < 1 ? 0.92 : energyFactor > 1 ? 1.08 : 1
  const subskillBonus = getActiveSubskills(entry).reduce(
    (sum, skill) => sum + (MISC_RP_SUBSKILL_FACTORS[skill] ?? 0),
    0,
  )
  // Truncado, no redondeado (nerolis-lab: floorWithIEEE754Correction). Con
  // Math.round un Bewear con solo Inventory Up M (1,139) quedaba en 1,14 y
  // daba 2811 RP contra 2786 del juego (usuario 2026-11-17).
  return floorWithCorrection(convertedNatureEnergy * (1 + subskillBonus), 2)
}

// RP total del Pokémon a su nivel, sub-skills, naturaleza, ingredientes,
// Ribbon y nivel de Main Skill actuales. Devuelve null si falta la especie.
export function computeRp(entry, species, nature) {
  if (!species) return null

  const helpFactor = getHelpFactor(entry, species, nature)
  const ingredientChance = getIngredientChance(entry, species, nature)
  const skillChance = getSkillChance(entry, species, nature)

  const ingredientFactor = getIngredientFactor(entry, species, helpFactor, ingredientChance)
  const berryFactor = getBerryFactor(entry, species, helpFactor, ingredientChance)
  const skillFactor = getSkillFactor(entry, species, helpFactor, skillChance)
  const miscFactor = getMiscFactor(entry, nature)

  return Math.round(miscFactor * (ingredientFactor + berryFactor + skillFactor))
}

// --- RP ideal (techo teórico) ------------------------------------------
//
// En vez de juzgar el RP contra cortes fijos por nivel (ej. "6000 a nivel
// 60 es bueno"), se calcula cuál sería el RP máximo de ESTE MISMO Pokémon
// (misma especie, mismo nivel, mismo Ribbon y mismo nivel de Main Skill —
// es decir, la misma inversión ya hecha) si sus sub-skills, naturaleza e
// ingredientes (estos solo en Ingredientes) fueran los ideales de la
// estructura del puntaje. El cociente RP real / RP ideal da un %
// de eficiencia comparable entre niveles y especies (mismo enfoque que usan
// calculadoras de IV de la comunidad, ej. nitoyon/pokesleep-tool), y es lo
// que sleepScoring.js combina con el score estructural existente.
//
// Se excluyen "Skill Level Up S/M" (no tienen ningún término en la fórmula de
// RP — el nivel de Main Skill se toma directo de entry.skill_level).
// Inventory Up S/M/L sí entran (corregido 2026-11-16): antes se excluían
// porque su factor (0.071/0.139/0.181) perdía contra las sub-skills de 0.221,
// pero esas (Sleep EXP, Dream Shard, etc.) ya no cuentan en el puntaje, y un
// Bulbasaur con Inventory Up L superaba el techo (5262 contra 5245).
export const RP_SUBSKILL_CANDIDATES = [
  'Inventory Up S',
  'Inventory Up M',
  'Inventory Up L',
  'Berry Finding S',
  'Helping Speed S',
  'Helping Speed M',
  'Ingredient Finder S',
  'Ingredient Finder M',
  'Skill Trigger S',
  'Skill Trigger M',
  'Helping Bonus',
]
// Set ideal de sub-skills de un especialista en Ingredientes (usuario
// 2026-11-16): el que da el máximo en la estructura del puntaje
// (sleepScoring.js#INGREDIENT_SUBSKILL_POINTS). El techo de RP de esa
// especialidad se calcula con este set, igual que ya se exige AAA y la
// naturaleza óptima: el 100% es el ejemplar con la estructura ideal. Sin
// Berry Finding S, que en Ingredientes no cuenta en el RP del puntaje.
export const INGREDIENT_IDEAL_SUBSKILLS = [
  'Ingredient Finder M',
  'Ingredient Finder S',
  'Helping Speed M',
  'Inventory Up L',
  'Helping Bonus',
]

// Lo mismo para Skills (usuario 2026-11-16): el set que da el máximo en su
// estructura (sleepScoring.js#SKILLS_SUBSKILL_POINTS, 13+13+10+7+7 = 50). Sin
// esto la fórmula de RP prefería Berry Finding S sobre Skill Trigger S
// (Sableye, Dedenne).
const SKILLS_IDEAL_SUBSKILLS = ['Skill Trigger M', 'Skill Trigger S', 'Helping Speed M', 'Helping Speed S', 'Helping Bonus']

// Berries: Berry Finding S (obligatoria) + las 3 deseadas, que juntas dan el
// máximo de su estructura (sleepScoring.js#BERRY_SUBSKILL_POINTS, 25+18+12 = 55).
const BERRY_IDEAL_SUBSKILLS = ['Berry Finding S', 'Helping Speed M', 'Helping Bonus', 'Helping Speed S']

const IDEAL_RP_SUBSKILLS_BY_SPECIALTY = {
  Berries: BERRY_IDEAL_SUBSKILLS,
  Ingredients: INGREDIENT_IDEAL_SUBSKILLS,
  Skills: SKILLS_IDEAL_SUBSKILLS,
}

// "Sleep EXP Bonus" (y Dream Shard / Research EXP / Energy Recovery Bonus) también suben el RP
// real, pero no cuentan en el puntaje (decisión del usuario 2026-11-09, ver
// sleepScoring.js#NON_SCORING_RP_SUBSKILLS), así que quedan fuera del techo:
// si no, el techo exigiría una sub-skill que el puntaje no premia. Su factor
// es el mismo que Helping Bonus, así que el techo no baja por esto.

function* combinations(items, size) {
  if (size === 0) {
    yield []
    return
  }
  for (let i = 0; i <= items.length - size; i += 1) {
    for (const rest of combinations(items.slice(i + 1), size - 1)) {
      yield [items[i], ...rest]
    }
  }
}

// Naturaleza óptima por especialidad (CLAUDE.md sección 1.2). Vive aquí y no
// en sleepScoring.js porque el techo de RP también la usa (ver abajo).
export const OPTIMAL_NATURE_STAT_BY_SPECIALTY = {
  Berries: 'Helping Speed',
  Ingredients: 'Ingredient Finding',
  Skills: 'Main Skill Chance',
}

function isAaaCombo({ ingredient_a, ingredient_b, ingredient_c }) {
  const filled = [ingredient_a, ingredient_b, ingredient_c].filter(Boolean)
  return new Set(filled).size <= 1
}

// El techo de RP se busca solo entre los ejemplares que sacan el máximo en la
// parte estructural del puntaje (usuario 2026-11-11): en Ingredientes, solo
// combos AAA; en todas las especialidades, solo naturalezas con su stat
// óptimo en positivo. Antes el techo era el RP más alto de cualquier combo, y
// la fórmula del juego a veces prefiere un ingrediente B/C más valioso (ej.
// Blastoise Moomoo/Moomoo/Cacao) o una naturaleza + Helping Speed, así que un
// ejemplar AAA perfecto no podía llegar a 100%. En la práctica un solo
// ingrediente sirve más para cocinar, por eso AAA es el ideal.
//
// La elección de ingrediente por slot no depende de sub-skills/naturaleza:
// en getIngredientFactor, helpFactor e ingredientChance multiplican el
// resultado como un escalar común, así que buscar el combo que maximiza el
// factor con escalares fijos en 1 da el mismo orden que con los reales.
function findBestIngredientCombo(entry, species, requireAaa = species.specialty === 'Ingredients') {
  const level = entry.level ?? 1
  const slotUnlockLevels = { ingredient_a: 1, ingredient_b: 30, ingredient_c: 60 }
  const slotLetters = { ingredient_a: 'a', ingredient_b: 'b', ingredient_c: 'c' }

  const optionsByField = Object.keys(slotUnlockLevels).map((field) => {
    if (level < slotUnlockLevels[field]) return [entry[field] ?? null]
    const names = getIngredientSlotOptions(species.name, slotLetters[field]).map((opt) => opt.name)
    return names.length ? names : [entry[field] ?? null]
  })

  let best = null
  let bestValue = -Infinity
  for (const ingredient_a of optionsByField[0]) {
    for (const ingredient_b of optionsByField[1]) {
      for (const ingredient_c of optionsByField[2]) {
        const candidate = { ...entry, ingredient_a, ingredient_b, ingredient_c }
        if (requireAaa && !isAaaCombo(candidate)) continue
        const value = getIngredientFactor(candidate, species, 1, 1)
        if (value > bestValue) {
          bestValue = value
          best = { ingredient_a, ingredient_b, ingredient_c }
        }
      }
    }
  }
  // Si la especie no tiene ningún combo AAA posible, se usa el mejor de todos.
  if (!best && requireAaa) return findBestIngredientCombo(entry, species, false)
  return best ?? { ingredient_a: entry.ingredient_a ?? null, ingredient_b: entry.ingredient_b ?? null, ingredient_c: entry.ingredient_c ?? null }
}

// Sub-skills y naturaleza sí interactúan entre sí (afectan helpFactor,
// ingredientChance, skillChance y miscFactor a la vez), así que se prueban
// juntas por fuerza bruta contra la fórmula real de RP.
function findBestRpForSubskillsAndNature(baseEntry, species) {
  const level = baseEntry.level ?? 1
  const unlockedLevels = subskillLevels.filter((lvl) => level >= lvl)

  const optimalStat = OPTIMAL_NATURE_STAT_BY_SPECIALTY[species.specialty]
  const optimalNatures = natureOptions.filter((nature) => nature.positive === optimalStat)
  const naturesToTry = optimalNatures.length ? optimalNatures : natureOptions

  // El techo exige el set ideal de la estructura de cada especialidad (ver
  // IDEAL_RP_SUBSKILLS_BY_SPECIALTY); si no, la fórmula de RP prefiere dos
  // Inventory Up o Berry Finding S y el ejemplar ideal no llega a 100%. En
  // Berries el set ideal tiene 4, así que el quinto slot se elige por RP
  // entre el resto.
  const required = IDEAL_RP_SUBSKILLS_BY_SPECIALTY[species.specialty] ?? []
  const slotCount = unlockedLevels.length
  const fillers = RP_SUBSKILL_CANDIDATES.filter((skill) => !required.includes(skill))

  function* subskillCombos() {
    if (required.length >= slotCount) {
      yield* combinations(required, slotCount)
      return
    }
    for (const rest of combinations(fillers, Math.min(fillers.length, slotCount - required.length))) {
      yield [...required, ...rest]
    }
  }

  let bestRp = -Infinity
  for (const combo of subskillCombos()) {
    const candidateEntry = { ...baseEntry }
    unlockedLevels.forEach((lvl, index) => {
      candidateEntry[`subskill_${lvl}`] = combo[index] ?? null
    })
    for (const nature of naturesToTry) {
      const rp = computeRp(candidateEntry, species, nature)
      if (rp != null && rp > bestRp) bestRp = rp
    }
  }
  return bestRp === -Infinity ? null : bestRp
}

const idealRpCache = new Map()

// RP máximo teórico alcanzable por este Pokémon a su nivel/Ribbon/nivel de
// Main Skill actuales (ver nota arriba). Devuelve null si falta la especie.
export function computeIdealRp(entry, species) {
  if (!species) return null
  const level = entry.level ?? 1
  // Solo en Ingredientes los ingredientes son parte del puntaje (y "¿Qué le
  // falta?" los sugiere). En Berries y Skills el techo usa los ingredientes
  // que el Pokémon ya tiene (usuario 2026-11-16): si no, un Sableye perfecto
  // quedaba en 99% por un ingrediente que no se puntúa ni se puede cambiar.
  const scoresIngredients = species.specialty === 'Ingredients'
  const ingredientKey = scoresIngredients ? '' : `|${entry.ingredient_a}|${entry.ingredient_b}|${entry.ingredient_c}`
  const cacheKey = `${species.id}|${level}|${entry.ribbon_level ?? 0}|${entry.skill_level ?? 1}${ingredientKey}`
  if (idealRpCache.has(cacheKey)) return idealRpCache.get(cacheKey)

  const idealIngredients = scoresIngredients
    ? findBestIngredientCombo(entry, species)
    : { ingredient_a: entry.ingredient_a ?? null, ingredient_b: entry.ingredient_b ?? null, ingredient_c: entry.ingredient_c ?? null }
  const baseEntry = { ...entry, ...idealIngredients }
  const idealRp = findBestRpForSubskillsAndNature(baseEntry, species)

  idealRpCache.set(cacheKey, idealRp)
  return idealRp
}
