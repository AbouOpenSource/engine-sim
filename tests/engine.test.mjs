import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { ok } from 'node:assert/strict'
import ts from 'typescript'

const source = await readFile(new URL('../src/engine.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { analyzeEngine, areaFromDiameter, defaultDesign, defaultFlight, diameterFromArea } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
)
const reference = JSON.parse(await readFile(new URL('./java-reference.json', import.meta.url), 'utf8'))

const flight = (speedMph, altitudeFt, throttlePercent) => ({ speedMph, altitudeFt, throttlePercent })
const customDesign = {
  ...defaultDesign,
  areaFt2: 2.7,
  inletRecovery: 0.95,
  compressorRatio: 10,
  compressorEfficiency: 0.92,
  burnerTemperatureR: 2700,
  burnerEfficiency: 0.96,
  burnerPressureRatio: 0.97,
  turbineEfficiency: 0.92,
  nozzleEfficiency: 0.9,
  nozzleAreaRatio: 0.17,
}
const cases = {
  'default-design': [defaultDesign, defaultFlight],
  'default-test': [defaultDesign, defaultFlight, flight(0, 0, 80)],
  'default-cruise': [defaultDesign, defaultFlight, flight(540, 30000, 86)],
  'custom-design': [customDesign, flight(350, 10000, 100)],
  'custom-test': [customDesign, flight(350, 10000, 100), flight(450, 25000, 88)],
  'supersonic-design': [defaultDesign, flight(1150, 42000, 100)],
  'low-pressure-design': [{ ...defaultDesign, compressorRatio: 1.4 }, flight(0, 0, 90)],
}

for (const [name, inputs] of Object.entries(cases)) {
  test(`NASA Java parity: ${name}`, () => {
    const point = analyzeEngine(...inputs).current
    const actual = [
      point.netThrustLbf, point.fuelLbPerHour, point.airflowLbPerSecond,
      point.specificFuelConsumption, point.enginePressureRatio, point.engineTemperatureRatio,
      point.geometry.nozzleAreaFt2, point.geometry.turbineInletAreaFt2,
      point.nozzlePressureRatio, point.exitVelocityFps, point.thermalEfficiency,
      ...point.stations.flatMap(({ pressurePsi, temperatureR }) => [pressurePsi, temperatureR]),
    ]
    actual.forEach((value, index) => {
      const expected = reference[name][index]
      const tolerance = 1e-10 * Math.max(1, Math.abs(expected))
      ok(Math.abs(value - expected) <= tolerance, `field ${index}: ${value} vs ${expected}`)
    })
  })
}

test('NASA Java parity: frontal area, diameter and weight', () => {
  const cases = [
    [2, null, 1.5957697955504146, 493.90565139273497, 13.818006868573928],
    [4, null, 2.256759287292738, 1396.9761414646473, 9.770806359250917],
    [4, 600, 2.256759287292738, 600, 22.749305611240974],
  ]

  for (const [areaFt2, weightLbf, diameter, weight, thrustToWeight] of cases) {
    const { current } = analyzeEngine({ ...defaultDesign, areaFt2, weightLbf }, defaultFlight)
    ok(Math.abs(diameterFromArea(areaFt2) - diameter) < 1e-10)
    ok(Math.abs(areaFromDiameter(diameter) - areaFt2) < 1e-10)
    ok(Math.abs(current.weightLbf - weight) < 1e-10)
    ok(Math.abs(current.netThrustLbf / current.weightLbf - thrustToWeight) < 1e-10)
  }
})

const variants = JSON.parse(await readFile(new URL('./java-variants-reference.json', import.meta.url), 'utf8'))
const reheat = { ...defaultDesign, type: 'afterburner', afterburnerTemperatureR: 2900 }
const fan = { ...defaultDesign, type: 'turbofan', areaFt2: 4, bypassRatio: 1.6, fanPressureRatio: 1.55, fanEfficiency: 0.93 }
const ramjet = { ...defaultDesign, type: 'ramjet' }

const variantCases = {
  'afterburner-design': [reheat, flight(350, 5000, 100)],
  'afterburner-test': [reheat, flight(350, 5000, 100), flight(450, 22000, 90)],
  'afterburner-test-off': [reheat, flight(350, 5000, 100), { ...flight(450, 22000, 90), afterburnerEnabled: false }],
  'turbofan-design': [fan, flight(300, 5000, 100)],
  'turbofan-test': [fan, flight(300, 5000, 100), flight(500, 28000, 90)],
  'ramjet-design': [ramjet, flight(1500, 35000, 100)],
  'ramjet-test': [ramjet, flight(1500, 35000, 100), flight(1900, 27000, 88)],
  'ramjet-low-mach': [ramjet, flight(1500, 35000, 100), flight(200, 0, 100)],
  'ramjet-automatic': [{ ...ramjet, ramjetThroatRatio: null, ramjetExitRatio: null }, flight(1850, 27000, 100)],
}

for (const [name, inputs] of Object.entries(variantCases)) {
  test(`NASA Java parity: ${name}`, () => {
    const { current: point } = analyzeEngine(...inputs)
    const nozzleGeometry = inputs[0].type === 'ramjet'
      ? [point.geometry.throatRatio, point.geometry.exitRatio]
      : [point.nozzleAreaFt2, point.geometry.turbineInletAreaFt2]
    const values = [
      point.netThrustLbf, point.fuelLbPerHour, point.airflowLbPerSecond, point.specificFuelConsumption,
      point.enginePressureRatio, point.engineTemperatureRatio, point.weightLbf, point.exitVelocityFps,
      point.thermalEfficiency, point.mach, ...nozzleGeometry,
    ]
    values.forEach((value, index) => {
      const expected = variants[name][index]
      ok(Math.abs(value - expected) <= 1e-10 * Math.max(1, Math.abs(expected)),
        `field ${index}: ${value} vs ${expected}`)
    })
  })
}
