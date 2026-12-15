import { useState } from 'react'
import { metric, type Units } from './simulation-controls'
import type { Performance } from './engine'

const whole = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const signed = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })

const stationLabels: Record<number, string> = {
  0: 'Air extérieur',
  2: 'Entrée d’air',
  3: 'Compresseur',
  4: 'Combustion',
  5: 'Turbine',
  7: 'Postcombustion',
  8: 'Tuyère',
  13: 'Soufflante',
  15: 'Turbine basse pression',
}

function isSolvable(point: Performance) {
  return [point.exitVelocityFps, point.airflowLbPerSecond, point.fuelLbPerHour, point.netThrustLbf]
    .every(Number.isFinite)
}

function difference(value: number, reference: number | undefined) {
  if (reference === undefined || reference === 0) return null
  return `${signed.format((value - reference) / Math.abs(reference) * 100)} %`
}

export function PerformancePanel({ point, reference, referenceLabel, onReference, units }: {
  point: Performance
  reference?: Performance
  referenceLabel: string
  onReference?: () => void
  units: Units
}) {
  const useMetric = units === 'metric'
  const valid = isSolvable(point)
  const baseline = reference && isSolvable(reference) ? reference : undefined
  const metrics = [
    {
      name: 'Poussée nette',
      value: whole.format(point.netThrustLbf * (useMetric ? metric.force : 1)),
      unit: useMetric ? 'N' : 'lbf',
      delta: difference(point.netThrustLbf, baseline?.netThrustLbf),
    },
    {
      name: 'Débit de carburant',
      value: whole.format(point.fuelLbPerHour * (useMetric ? metric.mass : 1)),
      unit: useMetric ? 'kg/h' : 'lb/h',
      delta: difference(point.fuelLbPerHour, baseline?.fuelLbPerHour),
    },
    {
      name: 'Débit d’air',
      value: decimal.format(point.airflowLbPerSecond * (useMetric ? metric.mass : 1)),
      unit: useMetric ? 'kg/s' : 'lb/s',
      delta: difference(point.airflowLbPerSecond, baseline?.airflowLbPerSecond),
    },
    {
      name: 'Conso. spécifique',
      value: decimal.format(point.specificFuelConsumption * (useMetric ? metric.mass / metric.force : 1)),
      unit: useMetric ? 'kg/(N·h)' : 'lb/(lbf·h)',
      delta: difference(point.specificFuelConsumption, baseline?.specificFuelConsumption),
    },
  ]

  return (
    <section className="performance" aria-labelledby="performance-title">
      <div className="performance-heading">
        <h2 id="performance-title">Résultats</h2>
        <div className="performance-meta">
          <p>Mach {decimal.format(point.mach)} · Rapport de pression moteur {valid ? decimal.format(point.enginePressureRatio) : '—'}</p>
          {valid && onReference && (
            <button className="project-button reference-action" type="button" onClick={onReference}>Prendre ce point comme référence</button>
          )}
        </div>
      </div>

      {!valid && <p className="simulation-notice" role="status">Ces réglages mènent à un point que le modèle NASA ne peut pas calculer.</p>}
      {valid && point.belowRamjetMinimumMach && (
        <p className="simulation-notice" role="status">Le modèle NASA donne une poussée nulle sous Mach 0,3 pour le statoréacteur.</p>
      )}
      {valid && point.temperatureLimitExceeded && (
        <p className="simulation-notice" role="status">Une limite de température des matériaux du modèle NASA est dépassée.</p>
      )}

      <dl className="metrics">
        {metrics.map((item, index) => (
          <div className={index === 0 ? 'metric-card metric-thrust' : 'metric-card'} key={item.name}>
            <dt>{item.name}</dt>
            <dd>
              <strong>{valid ? item.value : '—'}</strong> {item.unit}
              {valid && item.delta && (
                <small><b className="metric-delta">{item.delta}</b> vs {referenceLabel}</small>
              )}
            </dd>
          </div>
        ))}
      </dl>

    </section>
  )
}

function axisTicks(values: number[]) {
  const maximum = Math.max(1, ...values)
  const minimum = Math.min(0, ...values)
  const quarter = (maximum - minimum) / 4
  const order = 10 ** Math.floor(Math.log10(quarter))
  const step = ([1, 2, 2.5, 5, 10].find(factor => factor * order >= quarter) ?? 10) * order
  const lower = Math.floor(minimum / step) * step
  const upper = Math.ceil(maximum / step) * step
  return Array.from({ length: Math.round((upper - lower) / step) + 1 }, (_, index) => upper - index * step)
}

interface StationProfileProps {
  point: Performance
  reference?: Performance
  units: Units
  currentLabel: string
  referenceLabel: string
  selectedStation: number
  onSelectStation: (id: number) => void
}

export function StationProfile({
  point, reference, units, currentLabel, referenceLabel, selectedStation, onSelectStation,
}: StationProfileProps) {
  const [chart, setChart] = useState<'pressure' | 'temperature'>('pressure')
  const [hover, setHover] = useState<number | null>(null)
  const [inspection, setInspection] = useState<{ from: number; station: number } | null>(null)
  const useMetric = units === 'metric'
  const isPressure = chart === 'pressure'
  const unit = isPressure ? (useMetric ? 'kPa' : 'psi') : (useMetric ? 'K' : '°R')

  function quantity(station: Performance['stations'][number]) {
    return isPressure ? station.pressurePsi * (useMetric ? metric.pressure : 1)
      : station.temperatureR * (useMetric ? metric.temperature : 1)
  }

  if (!isSolvable(point)) return null
  const values = point.stations.map(quantity)
  const referenceValues = reference?.stations.map(quantity)
  if (!values.every(Number.isFinite)) return null
  const comparison = referenceValues?.every(Number.isFinite) ? referenceValues : undefined
  const ticks = axisTicks([...values, ...(comparison ?? [])])
  const top = ticks[0]
  const bottom = ticks[ticks.length - 1]
  const x = (index: number) => (index + 0.5) * 100 / values.length
  const y = (value: number) => (top - value) * 100 / (top - bottom)
  const line = (series: number[]) => series.map((value, index) => `${x(index)},${y(value)}`).join(' ')
  const examined = inspection?.from === selectedStation ? inspection.station : selectedStation
  const activeIndex = Math.max(0, point.stations.findIndex(station => station.id === (hover ?? examined)))
  const active = point.stations[activeIndex]
  const read = (value: number) => `${decimal.format(value)} ${unit}`

  return (
    <section className="station-card" aria-labelledby="station-title" data-quantity={chart}>
      <div className="station-heading">
        <h2 id="station-title">Profil par station</h2>
        <div className="segmented-control" aria-label="Grandeur affichée" role="group">
          <button type="button" aria-pressed={isPressure} onClick={() => setChart('pressure')}>Pression</button>
          <button type="button" aria-pressed={!isPressure} onClick={() => setChart('temperature')}>Température</button>
        </div>
      </div>

      <div className="plot-legend" aria-label="Légende des courbes">
        <span><i className="plot-key" /> {currentLabel}</span>
        {comparison && <span><i className="plot-key reference-key" /> {referenceLabel}</span>}
      </div>
      <figure className="station-figure">
        <div className="plot-axis" aria-hidden="true">
          <span className="axis-unit">{unit}</span>
          {ticks.map(value => <span key={value} style={{ top: `${y(value)}%` }}>{decimal.format(value)}</span>)}
        </div>
        <div className="station-graph">
          <div className="plot-area" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              {ticks.map(value => (
                <line key={value} className="plot-gridline" x1="0" x2="100" y1={y(value)} y2={y(value)} />
              ))}
              <line className="plot-guide" x1={x(activeIndex)} x2={x(activeIndex)} y1="0" y2="100" />
              <path className="plot-area-fill" d={`M ${x(0)},100 L ${line(values)} L ${x(values.length - 1)},100 Z`} />
              {comparison && <polyline className="plot-reference" points={line(comparison)} />}
              <polyline className="plot-current" points={line(values)} />
            </svg>
            {values.map((value, index) => (
              <span key={point.stations[index].id} className="plot-dot" data-active={index === activeIndex}
                style={{ left: `${x(index)}%`, top: `${y(value)}%` }} />
            ))}
            {comparison && (
              <span className="plot-reference-dot" style={{ left: `${x(activeIndex)}%`, top: `${y(comparison[activeIndex])}%` }} />
            )}
          </div>
          <div className="plot-stations" aria-label="Stations du moteur" role="group">
            {point.stations.map(({ id }, index) => (
              <button key={id} type="button" aria-pressed={id === examined} data-active={index === activeIndex}
                title={stationLabels[id]}
                aria-label={`Station ${id}, ${stationLabels[id]}, ${currentLabel} ${read(values[index])}${comparison ? `, ${referenceLabel} ${read(comparison[index])}` : ''}`}
                onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(id)} onBlur={() => setHover(null)}
                onClick={() => {
                  setInspection({ from: selectedStation, station: id })
                  onSelectStation(id)
                }}>
                {id}
              </button>
            ))}
          </div>
        </div>
        <figcaption className="plot-readout">
          <strong>{active.id} · {stationLabels[active.id]}</strong>
          <span>{currentLabel} <b>{read(values[activeIndex])}</b></span>
          {comparison && <span>{referenceLabel} <b>{read(comparison[activeIndex])}</b></span>}
        </figcaption>
      </figure>
      <p className="station-note">Valeurs ambiantes à la station 0 et valeurs totales dans le moteur.</p>
    </section>
  )
}
