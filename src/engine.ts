// EngineSim equations adapted from Tom Benson, NASA Glenn Research Center,
// EngineSimU, Turbo.java (getFreeStream, getThermo, getGeo and getPerform).
// The solver uses the original internal units and station numbering.
export const engineTypes = ['turbojet', 'afterburner', 'turbofan', 'ramjet'] as const
export type EngineType = (typeof engineTypes)[number]

export const engineNames: Record<EngineType, string> = {
  turbojet: 'Turboréacteur simple',
  afterburner: 'Turboréacteur avec postcombustion',
  turbofan: 'Turboréacteur à double flux',
  ramjet: 'Statoréacteur',
}

export interface FlightConditions {
  speedMph: number
  altitudeFt: number
  throttlePercent: number
  afterburnerEnabled?: boolean
}

export interface EngineDesign {
  type: EngineType
  afterburnerTemperatureR: number
  fanPressureRatio: number
  fanEfficiency: number
  bypassRatio: number
  ramjetThroatRatio: number | null
  ramjetExitRatio: number | null
  areaFt2: number
  weightLbf: number | null
  inletRecovery: number | null
  compressorRatio: number
  compressorEfficiency: number
  burnerTemperatureR: number
  burnerEfficiency: number
  burnerPressureRatio: number
  turbineEfficiency: number
  nozzleEfficiency: number
  nozzleAreaRatio: number | null
}

export const defaultFlight: FlightConditions = {
  speedMph: 0,
  altitudeFt: 0,
  throttlePercent: 100,
}

export const defaultDesign: EngineDesign = {
  type: 'turbojet',
  afterburnerTemperatureR: 2500,
  fanPressureRatio: 2,
  fanEfficiency: 1,
  bypassRatio: 1,
  ramjetThroatRatio: 0.4,
  ramjetExitRatio: 3,
  areaFt2: 2,
  weightLbf: null,
  inletRecovery: null,
  compressorRatio: 8,
  compressorEfficiency: 1,
  burnerTemperatureR: 2500,
  burnerEfficiency: 1,
  burnerPressureRatio: 1,
  turbineEfficiency: 1,
  nozzleEfficiency: 1,
  nozzleAreaRatio: null,
}

interface Station {
  id: number
  pressurePsi: number
  temperatureR: number
}

interface FlowPathGeometry {
  nozzleAreaFt2: number
  turbineInletAreaFt2: number
  nozzleReferenceAreaFt2: number
  lowTurbineAreaFt2: number
  throatRatio: number
  exitRatio: number
}

const gammaAir = 1.4
const gasConstant = 1718
const gravity = 32.2
const fuelHeatingValue = 18600

function gamma(temperature: number) {
  return -7.6942651e-13 * temperature * temperature * temperature
    + 1.3764661e-08 * temperature * temperature
    - 7.8185709e-05 * temperature + 1.436914
}

function specificHeat(temperature: number) {
  return -4.4702130e-13 * temperature * temperature * temperature
    - 5.1286514e-10 * temperature * temperature
    + 2.8323331e-05 * temperature + 0.2245283
}

function correctedAirflow(mach: number, flowGamma: number) {
  const exponent = (flowGamma + 1) / (2 * (flowGamma - 1))
  const weight = Math.pow(1 + 0.5 * (flowGamma - 1) * mach * mach, exponent)
  return 0.50161 * Math.sqrt(flowGamma) * mach / weight
}

function freeStream({ altitudeFt, speedMph }: FlightConditions) {
  let temperatureR: number
  let pressurePsf: number
  if (altitudeFt < 36152) {
    temperatureR = 518.6 - 3.56 * altitudeFt / 1000
    pressurePsf = 2116 * Math.pow(temperatureR / 518.6, 5.256)
  } else if (altitudeFt < 82345) {
    temperatureR = 389.98
    pressurePsf = 2116 * 0.2236 * Math.exp((36000 - altitudeFt) / (53.35 * 389.98))
  } else {
    temperatureR = 389.98 + 1.645 * (altitudeFt - 82345) / 1000
    pressurePsf = 2116 * 0.02456 * Math.pow(temperatureR / 389.98, -11.388)
  }

  const soundSpeed = Math.sqrt(gammaAir * gasConstant * temperatureR)
  const speedFps = speedMph * 5280 / 3600
  const mach = speedFps / soundSpeed
  const totalTemperatureR = temperatureR * (1 + 0.5 * (gammaAir - 1) * mach * mach)
  const totalPressurePsf = pressurePsf * Math.pow(totalTemperatureR / temperatureR, gammaAir / (gammaAir - 1))

  return {
    speedFps,
    soundSpeed,
    mach,
    ambient: { pressurePsi: pressurePsf / 144, temperatureR },
    total: { pressurePsi: totalPressurePsf / 144, temperatureR: totalTemperatureR },
  }
}

function matchTurbineTemperatureRatio(areaRatio: number, burnerGamma: number, turbineEfficiency: number) {
  // The NASA off-design iteration keeps its initial guesses and stop condition.
  let residual = 0.2
  let temperatureRatio = 1
  let candidate = 0.5
  for (let iteration = 0; Math.abs(residual) > 0.001 && iteration < 20; iteration++) {
    const newResidual = areaRatio - Math.sqrt(candidate) * Math.pow(
      1 - (1 / turbineEfficiency) * (1 - candidate),
      -burnerGamma / (burnerGamma - 1),
    )
    const derivative = (newResidual - residual) / (candidate - temperatureRatio)
    residual = newResidual
    temperatureRatio = candidate
    candidate = temperatureRatio - residual / derivative
  }
  return temperatureRatio
}


function machFromAirflow(flow: number, flowGamma: number, supersonic: boolean) {
  if (flow > correctedAirflow(1, flowGamma)) return 1

  let air = 0.25618
  let mach = supersonic ? 1.703 : 0.5
  let nextMach = mach - 0.2
  for (let iteration = 1; Math.abs(flow - air) > 0.0001 && iteration < 20; iteration++) {
    const nextAir = correctedAirflow(nextMach, flowGamma)
    const derivative = (nextAir - air) / (nextMach - mach)
    air = nextAir
    mach = nextMach
    nextMach = mach + (flow - air) / derivative
  }
  return mach
}

function rayleighPressureLoss(mach: number, temperatureRatio: number, temperature: number) {
  const beforeGamma = gamma(temperature)
  const afterGamma = gamma(temperature * temperatureRatio)
  const inletFlow = correctedAirflow(mach, beforeGamma)
  let previousMach = 0.4
  let exitMach = 0.5
  let pressureRatio = 0.95
  for (let iteration = 0; Math.abs(exitMach - previousMach) > 0.0001; iteration++) {
    // Guard against non-convergent combinations in an interactive browser.
    if (iteration === 100) return NaN
    previousMach = exitMach
    const incomingMomentum = 1 + beforeGamma * mach * mach
    const outgoingMomentum = 1 + afterGamma * exitMach * exitMach
    const incomingPressure = Math.pow(1 + 0.5 * (beforeGamma - 1) * mach * mach, beforeGamma / (beforeGamma - 1))
    const outgoingPressure = Math.pow(
      1 + 0.5 * (afterGamma - 1) * exitMach * exitMach,
      afterGamma / (afterGamma - 1),
    )
    pressureRatio = incomingMomentum * outgoingPressure / outgoingMomentum / incomingPressure
    exitMach = machFromAirflow(inletFlow * Math.sqrt(temperatureRatio) / pressureRatio, afterGamma, false)
  }
  return pressureRatio
}

function compressionWork(temperature: number, ratio: number, efficiency: number) {
  const flowGamma = gamma(temperature)
  return specificHeat(temperature) * temperature / efficiency
    * (Math.pow(ratio, (flowGamma - 1) / flowGamma) - 1)
}

function compressionPressureRatio(inlet: number, outlet: number, efficiency: number) {
  const flowGamma = gamma(inlet)
  return Math.pow(1 + efficiency * (outlet / inlet - 1), flowGamma / (flowGamma - 1))
}

function designTurbine(inlet: number, work: number, efficiency: number) {
  const flowGamma = gamma(inlet)
  const cp = specificHeat(inlet)
  const temperature = inlet - work / cp
  return {
    temperature,
    temperatureRatio: temperature / inlet,
    pressureRatio: Math.pow(1 - work / cp / inlet / efficiency, flowGamma / (flowGamma - 1)),
  }
}

function testTurbine(inlet: number, areaRatio: number, efficiency: number) {
  const flowGamma = gamma(inlet)
  const temperatureRatio = matchTurbineTemperatureRatio(areaRatio, flowGamma, efficiency)
  return {
    temperature: inlet * temperatureRatio,
    temperatureRatio,
    pressureRatio: Math.pow(1 - (1 / efficiency) * (1 - temperatureRatio), flowGamma / (flowGamma - 1)),
  }
}

function burnerCycle(design: EngineDesign, inlet: number, burner: number, geometry?: FlowPathGeometry) {
  const isFan = design.type === 'turbofan'
  const bypassRatio = isFan ? design.bypassRatio : 0
  const compressorEfficiency = Math.max(0.5, design.compressorEfficiency)
  const turbineEfficiency = Math.max(0.5, design.turbineEfficiency)
  let fan = inlet
  let fanPressureRatio = 1
  let compressor = inlet
  let compressorRatio = 1
  let turbine = { temperature: burner, temperatureRatio: 1, pressureRatio: 1 }
  let lowTurbine = { ...turbine }

  if (design.type !== 'ramjet') {
    if (geometry) {
      const intermediateArea = isFan ? geometry.lowTurbineAreaFt2 : geometry.nozzleReferenceAreaFt2
      turbine = testTurbine(burner, intermediateArea / Math.max(0.02, geometry.turbineInletAreaFt2), turbineEfficiency)
      lowTurbine = { temperature: turbine.temperature, temperatureRatio: 1, pressureRatio: 1 }
      if (isFan) {
        lowTurbine = testTurbine(turbine.temperature, geometry.nozzleReferenceAreaFt2 / intermediateArea, turbineEfficiency)
        const fanWork = specificHeat(turbine.temperature) * (lowTurbine.temperature - turbine.temperature) / (1 + bypassRatio)
        fan = inlet + -fanWork / specificHeat(inlet)
        fanPressureRatio = compressionPressureRatio(inlet, fan, design.fanEfficiency)
      }
      const turbineWork = specificHeat(burner) * (turbine.temperature - burner)
      compressor = fan + -turbineWork / specificHeat(fan)
      compressorRatio = compressionPressureRatio(fan, compressor, compressorEfficiency)
    } else {
      const fanWork = isFan ? compressionWork(inlet, design.fanPressureRatio, design.fanEfficiency) : 0
      fanPressureRatio = isFan ? design.fanPressureRatio : 1
      fan = inlet + fanWork / specificHeat(inlet)
      compressorRatio = Math.max(0.5, design.compressorRatio)
      const work = compressionWork(fan, compressorRatio, compressorEfficiency)
      compressor = fan + work / specificHeat(fan)
      turbine = designTurbine(burner, work, turbineEfficiency)
      lowTurbine = isFan
        ? designTurbine(turbine.temperature, (1 + bypassRatio) * fanWork, turbineEfficiency)
        : { temperature: turbine.temperature, temperatureRatio: 1, pressureRatio: 1 }
    }
  }

  const temperatureRatio = lowTurbine.temperatureRatio * turbine.temperatureRatio
    * (burner / compressor) * (compressor / fan) * (fan / inlet)
  const pressureRatio = lowTurbine.pressureRatio * turbine.pressureRatio
    * design.burnerPressureRatio * compressorRatio * fanPressureRatio

  return { fan, fanPressureRatio, compressor, compressorRatio, turbine, lowTurbine, pressureRatio, temperatureRatio }
}

function nozzleAndTurbineAreas(
  design: EngineDesign,
  coreArea: number,
  cycle: ReturnType<typeof burnerCycle>,
  reheatPressure: number,
  reheatTemperature: number,
): FlowPathGeometry {
  const maximumNozzleRatio = Math.min(1, 0.75 * Math.sqrt(reheatTemperature * cycle.temperatureRatio)
    / (reheatPressure * cycle.pressureRatio))
  const nozzleRatio = Math.min(design.nozzleAreaRatio ?? maximumNozzleRatio, maximumNozzleRatio)
  const nozzleAreaFt2 = nozzleRatio * coreArea
  const nozzleReferenceAreaFt2 = nozzleAreaFt2 * reheatPressure / Math.sqrt(reheatTemperature)

  return {
    nozzleAreaFt2,
    nozzleReferenceAreaFt2,
    lowTurbineAreaFt2: nozzleAreaFt2 * cycle.lowTurbine.pressureRatio * reheatPressure
      / Math.sqrt(reheatTemperature * cycle.lowTurbine.temperatureRatio),
    turbineInletAreaFt2: nozzleAreaFt2 * cycle.turbine.pressureRatio * cycle.lowTurbine.pressureRatio * reheatPressure
      / Math.sqrt(reheatTemperature * cycle.turbine.temperatureRatio * cycle.lowTurbine.temperatureRatio),
    throatRatio: 0,
    exitRatio: 1,
  }
}

function ramjetGeometry(
  design: EngineDesign,
  mach: number,
  inletRecovery: number,
  burnerGamma: number,
  cycle: ReturnType<typeof burnerCycle>,
): FlowPathGeometry {
  const chokedFlow = correctedAirflow(1, burnerGamma)
  const throatRatio = design.ramjetThroatRatio ?? Math.min(1.5, Math.max(0.1,
    correctedAirflow(mach, gammaAir) * Math.sqrt(cycle.temperatureRatio)
      / (chokedFlow * cycle.pressureRatio * inletRecovery),
  ))
  const exitMach = Math.sqrt((2 / (burnerGamma - 1)) * (
    (1 + 0.5 * (gammaAir - 1) * mach * mach)
      * Math.pow(cycle.pressureRatio * inletRecovery, (burnerGamma - 1) / burnerGamma) - 1
  ))
  const exitRatio = design.ramjetExitRatio ?? Math.min(10, Math.max(1, chokedFlow / correctedAirflow(exitMach, burnerGamma)))

  return {
    nozzleAreaFt2: design.areaFt2 * throatRatio * exitRatio,
    nozzleReferenceAreaFt2: design.areaFt2 * throatRatio,
    turbineInletAreaFt2: 0,
    lowTurbineAreaFt2: 0,
    throatRatio,
    exitRatio,
  }
}

export function diameterFromArea(areaFt2: number) {
  return Math.sqrt(4 * areaFt2 / 3.14159)
}

export function areaFromDiameter(diameterFt: number) {
  return 3.14159 * diameterFt * diameterFt / 4
}

function estimatedWeight(design: EngineDesign, area: number) {
  if (design.weightLbf !== null) return design.weightLbf
  if (design.type === 'ramjet') {
    return 0.1242 * area * (515.2 + 515.2 * 6 + 170.2 * 3) * Math.sqrt(area / 1.753)
  }

  const compressorStages = Math.min(15, Math.trunc(1 + design.compressorRatio / 1.5))
  const turbineStages = 1 + Math.trunc(compressorStages / 4)
  if (design.type === 'turbofan') {
    return 0.0932 * area * ((1 + design.bypassRatio) * 293.02 * 4 + 293.02 * (compressorStages - 3)
      + 515.2 + 515.2 * (turbineStages + 1) + 515.2 * 2) * Math.sqrt(area / 6.965)
  }

  const bladeHeight = Math.sqrt(2 / 3.1415926)
  const stageLength = 0.2 * bladeHeight + 0.02
  const reheated = design.type === 'afterburner'
  return (reheated ? 0.100 : 0.132) * Math.sqrt(area * area * area)
    * (293.02 * (compressorStages * stageLength) + 515.2 * bladeHeight
      + 515.2 * (turbineStages * stageLength) + (reheated ? 400.2 * (3 * bladeHeight) : 515.2 * bladeHeight))
}

function runEngine(design: EngineDesign, flight: FlightConditions, testGeometry?: FlowPathGeometry) {
  const { ambient, total, speedFps, soundSpeed, mach } = freeStream(flight)
  const inletRecovery = design.inletRecovery ?? (mach > 1 ? 1 - 0.075 * Math.pow(mach - 1, 1.35) : 1)
  const isRamjet = design.type === 'ramjet'
  const isFan = design.type === 'turbofan'
  const reheated = design.type === 'afterburner' && flight.afterburnerEnabled !== false
  const bypassRatio = isFan ? design.bypassRatio : 0
  const coreArea = design.areaFt2 / (1 + bypassRatio)
  const burnerTemperature = design.burnerTemperatureR * flight.throttlePercent / 100
  const cycle = burnerCycle(design, total.temperatureR, burnerTemperature, testGeometry)
  const { turbine, lowTurbine } = cycle
  const exitGamma = gamma(turbine.temperature)
  const reheatTemperatureRatio = reheated ? design.afterburnerTemperatureR / lowTurbine.temperature : 1
  let reheatPressureRatio = 1

  function reheatLoss(area: number) {
    const combustorMach = machFromAirflow(correctedAirflow(1, exitGamma) * area / coreArea, exitGamma, false)
    return rayleighPressureLoss(combustorMach, reheatTemperatureRatio, lowTurbine.temperature)
  }

  if (reheated) reheatPressureRatio = reheatLoss(testGeometry ? Math.max(0.02, testGeometry.turbineInletAreaFt2) : 0.418)
  let geometry = testGeometry ?? (isRamjet
    ? ramjetGeometry(design, mach, inletRecovery, exitGamma, cycle)
    : nozzleAndTurbineAreas(design, coreArea, cycle, reheatPressureRatio, reheatTemperatureRatio))

  // Java uses the previous turbine area for Rayleigh loss, then updates the
  // geometry. Repeat that coupling for a stable, order-independent design.
  if (reheated && !testGeometry) {
    for (let iteration = 0; iteration < 30; iteration++) {
      const pressureRatio = reheatLoss(geometry.turbineInletAreaFt2)
      const converged = Math.abs(pressureRatio - reheatPressureRatio) < 1e-13
      reheatPressureRatio = pressureRatio
      geometry = nozzleAndTurbineAreas(design, coreArea, cycle, reheatPressureRatio, reheatTemperatureRatio)
      if (converged || !Number.isFinite(pressureRatio)) break
    }
  }

  const nozzleAreaFt2 = testGeometry && !isRamjet
    ? geometry.nozzleReferenceAreaFt2 * Math.sqrt(reheatTemperatureRatio) / reheatPressureRatio
    : geometry.nozzleAreaFt2
  const enginePressureRatio = reheatPressureRatio * cycle.pressureRatio
  const engineTemperatureRatio = reheatTemperatureRatio * cycle.temperatureRatio
  const nozzleTotalPressure = enginePressureRatio * inletRecovery * total.pressurePsi
  const nozzlePressureRatio = nozzleTotalPressure / ambient.pressurePsi
  const nozzleExponent = (exitGamma - 1) / exitGamma
  const nozzleEfficiency = Math.max(0.8, design.nozzleEfficiency)
  let grossSpecificThrust: number
  let airflowLbPerSecond: number
  let exitVelocityFps: number

  if (isRamjet) {
    airflowLbPerSecond = correctedAirflow(1, exitGamma) * 144 * design.areaFt2 * geometry.throatRatio
      * enginePressureRatio * inletRecovery * total.pressurePsi / 14.7
      / Math.sqrt(engineTemperatureRatio * total.temperatureR / 518)
    const exitMach = machFromAirflow(correctedAirflow(1, exitGamma) / geometry.exitRatio, exitGamma, true)
    exitVelocityFps = exitMach * Math.sqrt(exitGamma * gasConstant * engineTemperatureRatio * total.temperatureR
      * nozzleEfficiency / (1 + 0.5 * (exitGamma - 1) * exitMach * exitMach))
    const exitPressure = Math.pow(1 + 0.5 * (exitGamma - 1) * exitMach * exitMach, -exitGamma / (exitGamma - 1))
      * enginePressureRatio * inletRecovery * total.pressurePsi
    grossSpecificThrust = (exitVelocityFps + (exitPressure - ambient.pressurePsi) * geometry.exitRatio
      * geometry.throatRatio * design.areaFt2 / airflowLbPerSecond / 144) / gravity
  } else {
    airflowLbPerSecond = correctedAirflow(1, exitGamma) * 144 * nozzleAreaFt2 * nozzleTotalPressure / 14.7
      / Math.sqrt(engineTemperatureRatio * total.temperatureR / 518)
    exitVelocityFps = Math.sqrt(2 * gasConstant / nozzleExponent * engineTemperatureRatio * total.temperatureR
      * nozzleEfficiency * (1 - Math.pow(1 / nozzlePressureRatio, nozzleExponent)))
    const exitPressure = nozzlePressureRatio <= 1.893 ? ambient.pressurePsi : 0.52828 * nozzleTotalPressure
    grossSpecificThrust = (exitVelocityFps + (exitPressure - ambient.pressurePsi) * 144
      * nozzleAreaFt2 / airflowLbPerSecond) / gravity
  }

  const inletPressure = total.pressurePsi * inletRecovery
  const fanPressure = inletPressure * cycle.fanPressureRatio
  let bypassExitVelocity = 0
  let ramDrag = speedFps / gravity
  if (isFan) {
    const fanNozzleRatio = fanPressure / ambient.pressurePsi
    const fanExponent = (gammaAir - 1) / gammaAir
    bypassExitVelocity = Math.sqrt(2 * gasConstant / fanExponent * cycle.fan * nozzleEfficiency
      * (1 - Math.pow(1 / fanNozzleRatio, fanExponent)))
    const fanExitPressure = fanNozzleRatio <= 1.893 ? ambient.pressurePsi : 0.52828 * fanPressure
    grossSpecificThrust += (bypassRatio * bypassExitVelocity
      + (fanExitPressure - ambient.pressurePsi) * 144 * bypassRatio * coreArea / airflowLbPerSecond) / gravity
    ramDrag += speedFps * bypassRatio / gravity
  }

  let netSpecificThrust = grossSpecificThrust - ramDrag
  const belowRamjetMinimumMach = isRamjet && mach < 0.3
  if (belowRamjetMinimumMach) {
    netSpecificThrust = 0
    grossSpecificThrust = 0
  }
  const burnerTemperatureRatio = burnerTemperature / cycle.compressor
  const fuelAirRatio = (burnerTemperatureRatio - 1)
    / (Math.max(0.8, design.burnerEfficiency) * fuelHeatingValue
      / (specificHeat(cycle.compressor) * cycle.compressor) - burnerTemperatureRatio)
    + (reheatTemperatureRatio - 1)
      / (fuelHeatingValue / (specificHeat(turbine.temperature) * lowTurbine.temperature) - reheatTemperatureRatio)
  const netThrustLbf = netSpecificThrust > 0 ? netSpecificThrust * airflowLbPerSecond : 0
  const specificFuelConsumption = netSpecificThrust > 0 ? 3600 * fuelAirRatio / netSpecificThrust : 0
  const fuelLbPerHour = specificFuelConsumption * netThrustLbf
  const compressorPressure = fanPressure * cycle.compressorRatio
  const burnerPressure = compressorPressure * design.burnerPressureRatio
  const turbinePressure = burnerPressure * turbine.pressureRatio
  const lowTurbinePressure = turbinePressure * lowTurbine.pressureRatio
  const reheatedPressure = lowTurbinePressure * reheatPressureRatio
  const reheatedTemperature = lowTurbine.temperature * reheatTemperatureRatio
  const stations: Station[] = [
    { id: 0, ...ambient },
    { id: 2, pressurePsi: inletPressure, temperatureR: total.temperatureR },
  ]
  if (isFan) stations.push({ id: 13, pressurePsi: fanPressure, temperatureR: cycle.fan })
  if (!isRamjet) stations.push({ id: 3, pressurePsi: compressorPressure, temperatureR: cycle.compressor })
  stations.push({ id: 4, pressurePsi: burnerPressure, temperatureR: burnerTemperature })
  if (!isRamjet) stations.push({ id: 5, pressurePsi: turbinePressure, temperatureR: turbine.temperature })
  if (isFan) stations.push({ id: 15, pressurePsi: lowTurbinePressure, temperatureR: lowTurbine.temperature })
  if (design.type === 'afterburner') {
    stations.push({ id: 7, pressurePsi: reheatedPressure, temperatureR: reheatedTemperature })
  }
  stations.push({ id: 8, pressurePsi: reheatedPressure, temperatureR: reheatedTemperature })

  const soundSpeedSquared = soundSpeed * soundSpeed
  const coreKineticTerm = (1 + fuelAirRatio) * (exitVelocityFps * exitVelocityFps / soundSpeedSquared)
  const thermalEfficiency = soundSpeedSquared * (isFan
    ? coreKineticTerm + bypassRatio * (bypassExitVelocity * bypassExitVelocity / soundSpeedSquared) - (1 + bypassRatio) * mach * mach
    : coreKineticTerm - mach * mach)
    / (2 * gravity * fuelAirRatio * fuelHeatingValue * 778.16)

  return {
    geometry,
    netThrustLbf,
    weightLbf: estimatedWeight(design, coreArea),
    grossThrustLbf: grossSpecificThrust * airflowLbPerSecond,
    fuelLbPerHour,
    airflowLbPerSecond,
    specificFuelConsumption,
    enginePressureRatio,
    engineTemperatureRatio,
    compressorPressureRatio: cycle.compressorRatio,
    inletRecovery,
    nozzleAreaFt2,
    nozzleAreaRatio: nozzleAreaFt2 / coreArea,
    nozzlePressureRatio,
    exitVelocityFps,
    mach,
    thermalEfficiency,
    belowRamjetMinimumMach,
    temperatureLimitExceeded: total.temperatureR > 900 || cycle.fan > 1500 || cycle.compressor > 1500
      || burnerTemperature > 2500 || (!isRamjet && turbine.temperature > 2500)
      || reheatedTemperature > (isRamjet ? 4500 : design.type === 'afterburner' ? 4100 : 2500),
    stations,
  }
}

export type Performance = ReturnType<typeof runEngine>

export function analyzeEngine(design: EngineDesign, designFlight: FlightConditions, testFlight?: FlightConditions) {
  const reference = runEngine(design, designFlight)
  return {
    reference,
    current: testFlight ? runEngine(design, testFlight, reference.geometry) : reference,
  }
}
