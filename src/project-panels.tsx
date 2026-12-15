import { useRef, useState } from 'react'
import { parseDesignFile, validLimits, type DesignFile, type InputLimits } from './design-file'
import { metric, NumberSetting, type Units } from './simulation-controls'
import { areaFromDiameter, diameterFromArea, type Performance, type EngineDesign, type EngineType } from './engine'

const format = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

export function SizePanel({ design, point, limits, units, testing, onChange }: {
  design: EngineDesign
  point: Performance
  limits: InputLimits
  units: Units
  testing: boolean
  onChange: (design: EngineDesign) => void
}) {
  const useMetric = units === 'metric'
  const size = design.areaFt2
  const weightUnit = useMetric ? 'N' : 'lbf'

  return (
    <section className="project-panel" aria-labelledby="size-title">
      <div className="project-panel-heading">
        <h2 id="size-title">Dimensions</h2>
        {testing && <p>Dimensions du point de conception</p>}
      </div>
      <fieldset className="size-settings" aria-label="Dimensions du turboréacteur" disabled={testing}>
        <NumberSetting label="Section frontale" value={size}
          onValue={areaFt2 => onChange({ ...design, areaFt2 })}
          min={limits.minimumAreaFt2} max={limits.maximumAreaFt2}
          scale={useMetric ? metric.area : 1} unit={useMetric ? 'm²' : 'ft²'} />
        <NumberSetting label="Diamètre" value={diameterFromArea(size)}
          onValue={diameter => onChange({
            ...design,
            areaFt2: Math.max(limits.minimumAreaFt2, Math.min(limits.maximumAreaFt2, areaFromDiameter(diameter))),
          })}
          min={diameterFromArea(limits.minimumAreaFt2)} max={diameterFromArea(limits.maximumAreaFt2)}
          scale={useMetric ? metric.length : 1} unit={useMetric ? 'm' : 'ft'} />
        {design.weightLbf === null ? (
          <div className="size-result">
            <span>Poids estimé</span>
            <strong>{format.format(point.weightLbf * (useMetric ? metric.force : 1))} {weightUnit}</strong>
          </div>
        ) : (
          <NumberSetting label="Poids" value={design.weightLbf}
            onValue={weightLbf => onChange({ ...design, weightLbf })}
            min={10} scale={useMetric ? metric.force : 1} unit={weightUnit} />
        )}
        <label className="manual-setting">
          <input type="checkbox" checked={design.weightLbf !== null}
            onChange={event => onChange({ ...design, weightLbf: event.target.checked ? Math.max(10, point.weightLbf) : null })} />
          Saisir le poids
        </label>
      </fieldset>
      {Number.isFinite(point.exitVelocityFps) && (
        <p className="project-note">Rapport poussée/poids {format.format(point.netThrustLbf / point.weightLbf)}</p>
      )}
    </section>
  )
}

interface LimitField {
  key: keyof InputLimits
  label: string
  min: number
  scale?: number
  unit?: string
}

export function LimitsPanel({ limits, units, engineType, testing, onApply }: {
  limits: InputLimits
  units: Units
  testing: boolean
  onApply: (limits: InputLimits) => void
  engineType: EngineType
}) {
  const [draft, setDraft] = useState(limits)
  const [notice, setNotice] = useState('')
  const useMetric = units === 'metric'
  const fields: LimitField[] = [
    { key: 'speedMph', label: 'Vitesse maximale', min: 0, scale: useMetric ? metric.speed : 1, unit: useMetric ? 'km/h' : 'mph' },
    { key: 'altitudeFt', label: 'Altitude maximale', min: 0, scale: useMetric ? metric.length : 1, unit: useMetric ? 'm' : 'ft' },
    { key: 'minimumAreaFt2', label: 'Section minimale', min: 0, scale: useMetric ? metric.area : 1, unit: useMetric ? 'm²' : 'ft²' },
    { key: 'maximumAreaFt2', label: 'Section maximale', min: 0, scale: useMetric ? metric.area : 1, unit: useMetric ? 'm²' : 'ft²' },
    { key: 'compressorRatio', label: 'Rapport de compression maximal', min: 1 },
    { key: 'burnerTemperatureR', label: 'Température maximale T4', min: 1000, scale: useMetric ? metric.temperature : 1, unit: useMetric ? 'K' : '°R' },
    { key: 'burnerPressureRatio', label: 'Rapport maximal Pt4/Pt3', min: 0.5 },
  ]

  if (engineType === 'afterburner') {
    fields.push({ key: 'afterburnerTemperatureR', label: 'Température maximale T7', min: 1000,
      scale: useMetric ? metric.temperature : 1, unit: useMetric ? 'K' : '°R' })
  }
  if (engineType === 'turbofan') {
    fields.push({ key: 'fanPressureRatio', label: 'Rapport de soufflante maximal', min: 1 },
      { key: 'bypassRatio', label: 'Taux de dilution maximal', min: 0 })
  }
  const visibleFields = engineType === 'ramjet' ? fields.filter(({ key }) => key !== 'compressorRatio') : fields

  return (
    <section className="project-panel" aria-labelledby="limits-title">
      <div className="project-panel-heading">
        <h2 id="limits-title">Limites de saisie</h2>
        <p>{testing ? 'Modifiables en mode Conception.' : 'Appliquer les limites ramène les réglages hors plage à la borne autorisée.'}</p>
      </div>
      <form onSubmit={event => {
        event.preventDefault()
        if (!validLimits(draft)) {
          setNotice('Vérifie les bornes. La section minimale doit être positive et inférieure à la section maximale.')
          return
        }
        onApply(draft)
        setNotice('Limites appliquées.')
      }}>
        <fieldset className="limit-settings" aria-label="Bornes des paramètres" disabled={testing}>
          {visibleFields.map(({ key, ...field }) => (
            <NumberSetting key={key} {...field} value={draft[key]}
              onValue={value => {
                setDraft({ ...draft, [key]: value })
                setNotice('')
              }} />
          ))}
          <button className="project-button primary" type="submit">Appliquer</button>
        </fieldset>
        {notice && <p className="project-note" role="status">{notice}</p>}
      </form>
    </section>
  )
}

export function FilesPanel({ snapshot, onLoad }: {
  snapshot: DesignFile
  onLoad: (snapshot: DesignFile) => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')

  function save() {
    const blob = new Blob([JSON.stringify(snapshot, null, 2) + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'enginesim-conception.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function open(file?: File) {
    if (!file) return
    try {
      onLoad(parseDesignFile(await file.text()))
      setNotice(`« ${file.name} » chargé.`)
    } catch (error) {
      setNotice(error instanceof SyntaxError
        ? 'Ce fichier ne contient pas de JSON valide.'
        : error instanceof Error ? error.message : 'Impossible de lire ce fichier.')
    }
  }

  return (
    <section className="project-panel" aria-labelledby="files-title">
      <div className="project-panel-heading">
        <h2 id="files-title">Fichiers</h2>
        <p>Les fichiers JSON conservent la conception, les conditions de vol et les limites.</p>
      </div>
      <div className="file-actions">
        <button className="project-button primary" type="button" onClick={save}>Enregistrer la conception</button>
        <button className="project-button" type="button" onClick={() => picker.current?.click()}>Charger une conception</button>
        <button className="project-button" type="button" onClick={() => window.print()}>Imprimer les résultats</button>
        <input type="file" accept=".json,application/json" ref={picker} hidden
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            void open(file)
          }} />
      </div>
      {notice && <p className="project-note" role="status">{notice}</p>}
    </section>
  )
}
