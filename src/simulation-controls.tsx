import { useState } from 'react'
import type { InputLimits } from './design-file'
import type { FlightConditions, EngineDesign, EngineType } from './engine'

export type Units = 'metric' | 'imperial'
export type StageId = 'admission' | 'soufflante' | 'compresseur' | 'combustion' | 'turbine' | 'postcombustion' | 'tuyere'

export const metric = {
  speed: 1.609,
  length: 0.3048,
  area: 0.3048 * 0.3048,
  force: 4.448,
  mass: 0.4536,
  pressure: 6.891,
  temperature: 0.555555,
}

interface NumberSettingProps {
  label: string
  value: number
  onValue: (value: number) => void
  min: number
  max?: number
  scale?: number
  unit?: string
}

export function NumberSetting({ label, value, onValue, min, max = Infinity, scale = 1, unit }: NumberSettingProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const displayMin = min * scale
  const displayMax = max * scale
  const displayValue = Math.min(displayMax, Math.max(displayMin, Number((value * scale).toPrecision(10))))

  return (
    <label className="number-setting">
      <span>{label}</span>
      <span className="number-control">
        <input
          type="number"
          min={displayMin}
          max={Number.isFinite(displayMax) ? displayMax : undefined}
          step="any"
          required
          value={draft ?? displayValue}
          onChange={event => {
            const input = event.currentTarget
            setDraft(input.value)
            if (input.value && input.validity.valid) {
              onValue(Math.min(max, Math.max(min, input.valueAsNumber / scale)))
            }
          }}
          onBlur={() => setDraft(null)}
        />
        {unit && <span className="number-unit">{unit}</span>}
      </span>
    </label>
  )
}

interface FlightPanelProps {
  units: Units
  flight: FlightConditions
  engineType: EngineType
  limits: InputLimits
  onChange: (flight: FlightConditions) => void
  testing: boolean
}

export function FlightPanel({ units, flight, engineType, limits, onChange, testing }: FlightPanelProps) {
  const useMetric = units === 'metric'

  return (
    <section className="flight-panel" aria-label="Conditions de vol">
      <div className="flight-heading">
        <h2>Conditions de vol</h2>
        <p>{testing ? 'Géométrie du point de conception' : 'Point de conception'}</p>
      </div>
      <NumberSetting
        label="Vitesse"
        value={flight.speedMph}
        onValue={speedMph => onChange({ ...flight, speedMph })}
        min={0}
        max={limits.speedMph}
        scale={useMetric ? metric.speed : 1}
        unit={useMetric ? 'km/h' : 'mph'}
      />
      <NumberSetting
        label="Altitude"
        value={flight.altitudeFt}
        onValue={altitudeFt => onChange({ ...flight, altitudeFt })}
        min={0}
        max={limits.altitudeFt}
        scale={useMetric ? metric.length : 1}
        unit={useMetric ? 'm' : 'ft'}
      />
      <NumberSetting
        label="Commande des gaz"
        value={flight.throttlePercent}
        onValue={throttlePercent => onChange({ ...flight, throttlePercent })}
        min={30}
        max={100}
        unit="%"
      />
      {engineType === 'afterburner' && (
        <label className="manual-setting flight-reheat">
          <input type="checkbox" checked={flight.afterburnerEnabled !== false}
            onChange={event => onChange({ ...flight, afterburnerEnabled: event.target.checked })} />
          Activer la postcombustion
        </label>
      )}
    </section>
  )
}

interface ComponentSettingsProps {
  stage: StageId
  design: EngineDesign
  limits: InputLimits
  onChange: (design: EngineDesign) => void
  units: Units
  testing: boolean
  inletRecovery: number
  nozzleAreaRatio: number
  throatRatio: number
  exitRatio: number
}

export function ComponentSettings({
  stage, design, limits, onChange, units, testing, inletRecovery, nozzleAreaRatio, throatRatio, exitRatio,
}: ComponentSettingsProps) {
  const useMetric = units === 'metric'

  function setting(
    key: Exclude<keyof EngineDesign, "type">,
    label: string,
    min: number,
    max: number,
    scale?: number,
    unit?: string,
  ) {
    const value = design[key]
    if (value === null) return null

    return (
      <NumberSetting
        key={key}
        label={label}
        min={min}
        max={max}
        value={value}
        scale={scale}
        unit={unit}
        onValue={next => onChange({ ...design, [key]: next })}
      />
    )
  }

  const fields = {
    admission: (
      <>
        {setting('areaFt2', 'Section d’entrée', limits.minimumAreaFt2, limits.maximumAreaFt2, useMetric ? metric.area : 1, useMetric ? 'm²' : 'ft²')}
        <label className="manual-setting">
          <input
            type="checkbox"
            checked={design.inletRecovery !== null}
            onChange={event => onChange({ ...design, inletRecovery: event.target.checked ? Math.max(0.5, inletRecovery) : null })}
          />
          Récupération manuelle
        </label>
        {setting('inletRecovery', 'Récupération de pression', 0.5, 1, 100, '%')}
      </>
    ),
    soufflante: (
      <>
        {setting('fanPressureRatio', 'Rapport de pression de la soufflante', 1, limits.fanPressureRatio)}
        {setting('fanEfficiency', 'Rendement de la soufflante', 0.5, 1, 100, '%')}
        {setting('bypassRatio', 'Taux de dilution', 0, limits.bypassRatio)}
      </>
    ),
    compresseur: (
      <>
        {setting('compressorRatio', 'Rapport de compression', 1, limits.compressorRatio)}
        {setting('compressorEfficiency', 'Rendement du compresseur', 0.5, 1, 100, '%')}
      </>
    ),
    combustion: (
      <>
        {setting('burnerTemperatureR', 'Température maximale', 1000, limits.burnerTemperatureR, useMetric ? metric.temperature : 1, useMetric ? 'K' : '°R')}
        {setting('burnerEfficiency', 'Rendement de combustion', 0.5, 1, 100, '%')}
        {setting('burnerPressureRatio', 'Rapport de pression', 0.5, limits.burnerPressureRatio)}
      </>
    ),
    turbine: setting('turbineEfficiency', 'Rendement de la turbine', 0.5, 1, 100, '%'),
    postcombustion: setting('afterburnerTemperatureR', 'Température de postcombustion', 1000,
      limits.afterburnerTemperatureR, useMetric ? metric.temperature : 1, useMetric ? 'K' : '°R'),
    tuyere: (
      <>
        {setting('nozzleEfficiency', 'Rendement de la tuyère', 0.5, 1, 100, '%')}
        {design.type === 'ramjet' ? (
          <>
            <label className="manual-setting">
              <input type="checkbox" checked={design.ramjetThroatRatio !== null}
                onChange={event => onChange({ ...design, ramjetThroatRatio: event.target.checked
                  ? (Number.isFinite(throatRatio) ? throatRatio : 0.4) : null })} />
              Section du col manuelle
            </label>
            {setting('ramjetThroatRatio', 'Rapport col / entrée', 0.1, 1.5)}
            <label className="manual-setting">
              <input type="checkbox" checked={design.ramjetExitRatio !== null}
                onChange={event => onChange({ ...design, ramjetExitRatio: event.target.checked
                  ? (Number.isFinite(exitRatio) ? exitRatio : 3) : null })} />
              Section de sortie manuelle
            </label>
            {setting('ramjetExitRatio', 'Rapport sortie / col', 1, 10)}
          </>
        ) : (
          <>
            <label className="manual-setting">
              <input
                type="checkbox"
                checked={design.nozzleAreaRatio !== null}
                onChange={event => onChange({
                  ...design,
                  nozzleAreaRatio: event.target.checked
                    ? Math.max(0.1, Math.min(1, Number.isFinite(nozzleAreaRatio) ? nozzleAreaRatio : 0.35))
                    : null,
                })}
              />
              Section de sortie manuelle
            </label>
            {setting('nozzleAreaRatio', 'Rapport de sections A8/A2', 0.1, 1)}
          </>
        )}
      </>
    ),
  }

  return (
    <fieldset className="component-settings" aria-label="Paramètres du composant" disabled={testing}>
      {fields[stage]}
    </fieldset>
  )
}
