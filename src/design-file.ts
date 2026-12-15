import { defaultDesign, defaultFlight, engineTypes, type EngineType, type FlightConditions, type EngineDesign } from './engine'

export const defaultLimits = {
  speedMph: 1500,
  altitudeFt: 60000,
  minimumAreaFt2: 0.001,
  maximumAreaFt2: 50,
  compressorRatio: 50,
  burnerTemperatureR: 3200,
  burnerPressureRatio: 1,
  afterburnerTemperatureR: 4000,
  fanPressureRatio: 2,
  bypassRatio: 10,
}

export type InputLimits = typeof defaultLimits

export function validLimits(limits: InputLimits) {
  return limits.speedMph >= 0 && limits.altitudeFt >= 0
    && limits.minimumAreaFt2 > 0 && limits.maximumAreaFt2 > limits.minimumAreaFt2
    && limits.compressorRatio > 1 && limits.burnerTemperatureR > 1000 && limits.burnerPressureRatio > 0.5
    && limits.afterburnerTemperatureR > 1000 && limits.fanPressureRatio > 1 && limits.bypassRatio > 0
}

export function limitFlight(flight: FlightConditions, limits: InputLimits): FlightConditions {
  return {
    ...flight,
    speedMph: Math.min(flight.speedMph, limits.speedMph),
    altitudeFt: Math.min(flight.altitudeFt, limits.altitudeFt),
  }
}

export function limitDesign(design: EngineDesign, limits: InputLimits): EngineDesign {
  return {
    ...design,
    areaFt2: Math.max(limits.minimumAreaFt2, Math.min(design.areaFt2, limits.maximumAreaFt2)),
    compressorRatio: Math.min(design.compressorRatio, limits.compressorRatio),
    burnerTemperatureR: Math.min(design.burnerTemperatureR, limits.burnerTemperatureR),
    burnerPressureRatio: Math.min(design.burnerPressureRatio, limits.burnerPressureRatio),
    afterburnerTemperatureR: Math.min(design.afterburnerTemperatureR, limits.afterburnerTemperatureR),
    fanPressureRatio: Math.min(design.fanPressureRatio, limits.fanPressureRatio),
    bypassRatio: Math.min(design.bypassRatio, limits.bypassRatio),
  }
}

export interface DesignFile {
  version: 2
  design: EngineDesign
  designFlight: FlightConditions
  testFlight: FlightConditions | null
  limits: InputLimits
}

export function defaultProfile(type: EngineType): DesignFile {
  const ramjet = type === 'ramjet'
  return {
    version: 2,
    design: { ...defaultDesign, type },
    designFlight: ramjet ? { ...defaultFlight, speedMph: 1500, altitudeFt: 35000 } : defaultFlight,
    testFlight: null,
    limits: ramjet
      ? { ...defaultLimits, speedMph: 4500, altitudeFt: 100000, burnerTemperatureR: 4500 }
      : defaultLimits,
  }
}

function matchesNumbers<T extends object>(value: unknown, defaults: T): value is T {
  if (typeof value !== 'object' || value === null) return false
  const fields = value as Record<string, unknown>
  return Object.entries(defaults).every(([key, fallback]) => {
    const value = fields[key]
    return (typeof fallback === 'string' && typeof value === 'string')
      || (fallback === null && value === null)
      || (typeof value === 'number' && Number.isFinite(value))
  })
}

function inRange(value: number, minimum: number, maximum = Infinity) {
  return value >= minimum && value <= maximum
}

function validFlight(flight: FlightConditions) {
  return inRange(flight.speedMph, 0) && inRange(flight.altitudeFt, 0)
    && inRange(flight.throttlePercent, 30, 100)
    && (flight.afterburnerEnabled === undefined || typeof flight.afterburnerEnabled === 'boolean')
}

export function parseDesignFile(text: string): DesignFile {
  const data = JSON.parse(text) as (Omit<Partial<DesignFile>, 'version'> & { version?: number }) | null
  if (data?.version === 1 && data.design && data.limits) {
    const { type, afterburnerTemperatureR, fanPressureRatio, fanEfficiency, bypassRatio, ramjetThroatRatio,
      ramjetExitRatio, ...oldDesign } = defaultDesign
    const { afterburnerTemperatureR: _reheat, fanPressureRatio: _fan, bypassRatio: _bypass, ...oldLimits } = defaultLimits
    if (matchesNumbers(data.design, oldDesign) && matchesNumbers(data.limits, oldLimits)) {
      data.design = { ...defaultDesign, ...data.design, type: 'turbojet' }
      data.limits = { ...defaultLimits, ...data.limits }
      data.version = 2
    }
  }
  const designShape: EngineDesign = { ...defaultDesign, ramjetThroatRatio: null, ramjetExitRatio: null }
  if (data?.version !== 2 || !matchesNumbers(data.design, designShape) || !engineTypes.includes(data.design.type)
    || !matchesNumbers(data.designFlight, defaultFlight) || !validFlight(data.designFlight)
    || (data.testFlight !== null && (!matchesNumbers(data.testFlight, defaultFlight) || !validFlight(data.testFlight)))
    || !matchesNumbers(data.limits, defaultLimits) || !validLimits(data.limits)) {
    throw new Error('Le fichier ne contient pas une configuration EngineSim valide.')
  }

  const { design, limits } = data
  const efficiencies = [
    design.compressorEfficiency, design.burnerEfficiency, design.turbineEfficiency, design.nozzleEfficiency, design.fanEfficiency,
  ]
  if (!efficiencies.every(value => inRange(value, 0.5, 1))
    || (design.inletRecovery !== null && !inRange(design.inletRecovery, 0.5, 1))
    || (design.nozzleAreaRatio !== null && !inRange(design.nozzleAreaRatio, 0.1, 1))
    || (design.weightLbf !== null && !inRange(design.weightLbf, 10))
    || !inRange(design.areaFt2, Number.MIN_VALUE)
    || !inRange(design.compressorRatio, 1) || !inRange(design.burnerTemperatureR, 1000)
    || !inRange(design.burnerPressureRatio, 0.5)
    || !inRange(design.afterburnerTemperatureR, 1000)
    || !inRange(design.fanPressureRatio, 1) || !inRange(design.bypassRatio, 0)
    || (design.ramjetThroatRatio !== null && !inRange(design.ramjetThroatRatio, 0.1, 1.5))
    || (design.ramjetExitRatio !== null && !inRange(design.ramjetExitRatio, 1, 10))) {
    throw new Error('Le fichier contient des réglages hors plage.')
  }

  return {
    version: 2,
    design: limitDesign(design, limits),
    designFlight: limitFlight(data.designFlight, limits),
    testFlight: data.testFlight ? limitFlight(data.testFlight, limits) : null,
    limits,
  }
}
