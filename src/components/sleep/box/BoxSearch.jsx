import { berryTypes } from '../../../data/sleepBerries.js'
import { ingredientOptions } from '../../../data/sleepData.js'
import { emptyBoxFilters, hasActiveBoxFilters } from '../../../lib/sleepBoxFilter.js'

const fieldClass = 'px-[0.6rem] py-[0.45rem] rounded-[0.6rem] border border-amber-200 bg-[#fffef9] text-sm'
const labelClass = 'flex flex-col gap-1 text-xs font-semibold text-gray-600'

const specialtyLabels = { Berries: 'Berries', Ingredients: 'Ingredientes', Skills: 'Skills' }
const typeOptions = [...new Set(Object.values(berryTypes))].sort((a, b) => a.localeCompare(b, 'es'))
const berryOptions = Object.keys(berryTypes).sort()
const sortedIngredients = [...ingredientOptions].sort()

export default function BoxSearch({ filters, onChange }) {
  function handleChange(event) {
    const { name, value } = event.target
    onChange({ ...filters, [name]: value })
  }

  return (
    <div className="mb-3 p-[0.6rem] rounded-lg bg-amber-50 border border-amber-200 flex flex-col gap-2">
      <input
        type="search"
        name="query"
        value={filters.query}
        onChange={handleChange}
        placeholder="Buscar por especie o mote..."
        aria-label="Buscar por especie o mote"
        className={fieldClass}
      />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label className={labelClass}>
          Tipo
          <select name="type" value={filters.type} onChange={handleChange} className={fieldClass}>
            <option value="">Todos</option>
            {typeOptions.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Especialidad
          <select name="specialty" value={filters.specialty} onChange={handleChange} className={fieldClass}>
            <option value="">Todas</option>
            {Object.entries(specialtyLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Ingrediente
          <select name="ingredient" value={filters.ingredient} onChange={handleChange} className={fieldClass}>
            <option value="">Todos</option>
            {sortedIngredients.map((ingredient) => (
              <option key={ingredient} value={ingredient}>
                {ingredient}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Berry
          <select name="berry" value={filters.berry} onChange={handleChange} className={fieldClass}>
            <option value="">Todas</option>
            {berryOptions.map((berry) => (
              <option key={berry} value={berry}>
                {berry} ({berryTypes[berry]})
              </option>
            ))}
          </select>
        </label>
      </div>
      {hasActiveBoxFilters(filters) && (
        <button
          type="button"
          onClick={() => onChange(emptyBoxFilters)}
          className="self-start text-xs font-semibold text-amber-700 underline"
        >
          Limpiar búsqueda y filtros
        </button>
      )}
    </div>
  )
}
