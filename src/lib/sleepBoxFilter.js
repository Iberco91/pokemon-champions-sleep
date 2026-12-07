import { getBerryName, getPokemonTypeFromBerry } from '../data/sleepBerries.js'
import { getEvolutionFamily } from '../data/sleepData.js'

// Cantidad de Pokémon visibles en la Box cuando no hay búsqueda ni filtros.
export const RECENT_BOX_LIMIT = 5

export const emptyBoxFilters = {
  query: '',
  type: '',
  specialty: '',
  ingredient: '',
  berry: '',
}

export function hasActiveBoxFilters(filters) {
  return Object.values(filters).some((value) => String(value).trim() !== '')
}

// Minúsculas y sin tildes, para que "flabebe" encuentre "Flabébé".
function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

function entryIngredients(entry) {
  return [entry.ingredient_a, entry.ingredient_b, entry.ingredient_c].filter(Boolean)
}

// True when the query partially matches any species of the entry's evolution
// line, so searching "Charmander" also finds Charmeleon and Charizard.
function matchesEvolutionLine(speciesName, query) {
  if (!speciesName) return false
  return getEvolutionFamily(speciesName).some((name) => normalizeText(name).includes(query))
}

// Filtra la box por nombre de especie (incluye toda su línea evolutiva) o
// mote (coincidencia parcial) y por tipo, especialidad, ingrediente
// (cualquiera de los slots A/B/C elegidos) y berry. Los filtros vacíos no
// restringen.
export function filterSleepBox(box, filters) {
  const query = normalizeText(filters.query)
  return box.filter((entry) => {
    const species = entry.species
    if (query) {
      const matchesName =
        matchesEvolutionLine(species?.name, query) || normalizeText(entry.nickname).includes(query)
      if (!matchesName) return false
    }
    if (filters.type && getPokemonTypeFromBerry(species?.berry_type) !== filters.type) return false
    if (filters.specialty && species?.specialty !== filters.specialty) return false
    if (filters.ingredient && !entryIngredients(entry).includes(filters.ingredient)) return false
    if (filters.berry && getBerryName(species?.berry_type) !== filters.berry) return false
    return true
  })
}
