import { StrictMode, useEffect, useRef, useState, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import turbojetSource from './assets/turboreacteur.svg?raw'
import turbojetUrl from './assets/turboreacteur.svg?url'
import afterburnerSource from './assets/postcombustion.svg?raw'
import afterburnerUrl from './assets/postcombustion.svg?url'
import turbofanSource from './assets/turbofan.svg?raw'
import turbofanUrl from './assets/turbofan.svg?url'
import ramjetSource from './assets/statoreacteur.svg?raw'
import ramjetUrl from './assets/statoreacteur.svg?url'
import { ComponentSettings, FlightPanel, type StageId, type Units } from './simulation-controls'
import { PerformancePanel, StationProfile } from './performance'
import { analyzeEngine, engineNames, engineTypes, type EngineDesign, type EngineType, type FlightConditions, type Performance } from './engine'
import { defaultProfile, limitDesign, limitFlight, type DesignFile, type InputLimits } from './design-file'
import { FilesPanel, LimitsPanel, SizePanel } from './project-panels'
import { RotorMosaic } from './RotorMosaic'
import './styles.css'
import { EngineLesson, Exercise } from './EngineLesson'

const panels = [
  ['components', 'Réglages moteur'],
  ['flight', 'Vol'],
  ['size', 'Dimensions'],
  ['limits', 'Limites'],
  ['files', 'Fichiers'],
] as const

const stageDefinitions = [
  {
    id: 'admission',
    station: 2,
    name: 'Entrée d’air',
    short: 'Entrée d’air',
    role: 'Canaliser',
    description: 'L’entrée d’air capte l’air extérieur et le dirige vers le compresseur.',
  },
  {
    id: 'soufflante',
    station: 13,
    name: 'Soufflante',
    short: 'Soufflante',
    role: 'Diviser le flux',
    description: 'La soufflante comprime l’air et en dirige une partie autour du cœur du moteur.',
  },
  {
    id: 'compresseur',
    station: 3,
    name: 'Compresseur',
    short: 'Compresseur',
    role: 'Comprimer',
    description: 'Une série d’aubes augmente la pression de l’air avant son entrée dans la chambre de combustion.',
  },
  {
    id: 'combustion',
    station: 4,
    name: 'Chambre de combustion',
    short: 'Combustion',
    role: 'Chauffer',
    description: 'Le carburant est injecté dans l’air comprimé. Sa combustion élève la température des gaz qui se dirigent vers la turbine.',
  },
  {
    id: 'turbine',
    station: 5,
    name: 'Turbine',
    short: 'Turbine',
    role: 'Entraîner',
    description: 'Les gaz chauds cèdent une partie de leur énergie à la turbine. Un arbre transmet sa rotation au compresseur.',
  },
  {
    id: 'postcombustion',
    station: 7,
    name: 'Postcombustion',
    short: 'Postcomb.',
    role: 'Réchauffer',
    description: 'Du carburant brûle en aval de la turbine pour augmenter l’énergie du jet.',
  },
  {
    id: 'tuyere',
    station: 8,
    name: 'Tuyère',
    short: 'Tuyère',
    role: 'Accélérer',
    description: 'La tuyère accélère et dirige les gaz à la sortie du moteur. L’éjection du jet contribue à la poussée.',
  },
] as const

const diagrams: Record<EngineType, { source: string; url: string; filename: string; stages: StageId[]; initialStage: StageId }> = {
  turbojet: { source: turbojetSource, url: turbojetUrl, filename: 'turboreacteur.svg', initialStage: 'compresseur',
    stages: ['admission', 'compresseur', 'combustion', 'turbine', 'tuyere'] },
  afterburner: { source: afterburnerSource, url: afterburnerUrl, filename: 'postcombustion.svg', initialStage: 'postcombustion',
    stages: ['admission', 'compresseur', 'combustion', 'turbine', 'postcombustion', 'tuyere'] },
  turbofan: { source: turbofanSource, url: turbofanUrl, filename: 'turbofan.svg', initialStage: 'soufflante',
    stages: ['admission', 'soufflante', 'compresseur', 'combustion', 'turbine', 'tuyere'] },
  ramjet: { source: ramjetSource, url: ramjetUrl, filename: 'statoreacteur.svg', initialStage: 'admission',
    stages: ['admission', 'combustion', 'tuyere'] },
}

const defaultProfiles = Object.fromEntries(engineTypes.map(type => [type, defaultProfile(type)])) as Record<EngineType, DesignFile>

const portfolioUrl = import.meta.env.DEV ? 'http://127.0.0.1:4174/' : 'https://abouopensource.github.io/'

function App() {
  const [selected, setSelected] = useState<StageId>('compresseur')
  const [showFlow, setShowFlow] = useState(true)
  const [units, setUnits] = useState<Units>('metric')
  const [mode, setMode] = useState<'design' | 'test'>('design')
  const [panel, setPanel] = useState<(typeof panels)[number][0]>('components')
  const componentPicker = useRef<HTMLSelectElement>(null)
  const [engineType, setEngineType] = useState<EngineType>('turbojet')
  const [profiles, setProfiles] = useState(defaultProfiles)
  const [designReferences, setDesignReferences] = useState<Partial<Record<EngineType, Performance>>>({})
  const profile = profiles[engineType]
  const { design, designFlight, testFlight, limits } = profile
  const diagram = diagrams[engineType]
  const stages = diagram.stages.map(id => stageDefinitions.find(stage => stage.id === id)!)
  const selectedIndex = stages.findIndex(stage => stage.id === selected)
  const stage = stages[selectedIndex]
  const testing = mode === 'test'
  const flight = testing ? testFlight ?? designFlight : designFlight
  const { reference, current } = analyzeEngine(design, designFlight, testing ? flight : undefined)

  const comparison = testing ? reference : designReferences[engineType]
  const referenceLabel = testing ? 'Conception' : 'Référence'
  const currentLabel = testing ? 'Essai' : 'Réglage actuel'

  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])

  function startExercise(type: EngineType) {
    selectEngine(type)
    setPanel(type === 'ramjet' || type === 'afterburner' ? 'flight' : 'components')
  }

  function rememberReference() {
    if (!Number.isFinite(current.exitVelocityFps)) return
    setDesignReferences(previous => previous[engineType] ? previous : { ...previous, [engineType]: current })
  }

  function changeDesign(next: EngineDesign) {
    rememberReference()
    updateProfile(previous => ({ ...previous, design: next }))
  }

  function changeFlight(next: FlightConditions) {
    if (!testing) rememberReference()
    updateProfile(previous => testing
      ? { ...previous, testFlight: next }
      : { ...previous, designFlight: next })
  }

  function updateProfile(update: (previous: DesignFile) => DesignFile) {
    setProfiles(previous => ({ ...previous, [engineType]: update(previous[engineType]) }))
  }

  function selectEngine(type: EngineType) {
    setEngineType(type)
    setSelected(diagrams[type].initialStage)
    setMode('design')
  }

  function applyLimits(next: InputLimits) {
    rememberReference()
    updateProfile(previous => ({
      ...previous,
      limits: next,
      design: limitDesign(previous.design, next),
      designFlight: limitFlight(previous.designFlight, next),
      testFlight: previous.testFlight && limitFlight(previous.testFlight, next),
    }))
  }

  function restoreDesign(snapshot: DesignFile) {
    setProfiles(previous => ({ ...previous, [snapshot.design.type]: snapshot }))
    setDesignReferences(previous => ({ ...previous, [snapshot.design.type]: undefined }))
    selectEngine(snapshot.design.type)
  }

  function selectMode(next: 'design' | 'test') {
    setMode(next)
    setPanel(next === 'design' ? 'components' : 'flight')
  }

  function openComponentSettings(part: StageId) {
    setSelected(part)
    setPanel('components')
    window.requestAnimationFrame(() => componentPicker.current?.focus())
  }

  function selectStage(part: StageId) {
    if (testing) setSelected(part)
    else openComponentSettings(part)
  }

  function selectFromDiagram(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element)) return
    const group = event.target.closest('.engine-stage')
    const part = stages.find(({ id }) => id === group?.id)
    if (part) selectStage(part.id)
  }

  return (
    <>
      <header className="app-header">
        <div className="page-width header-content">
          <a className="brand" href={portfolioUrl}>
            <b>AS</b><span>Abou Sanou<br />Courses &amp; Projects</span>
          </a>
          <nav aria-label="Navigation">
            <a href={portfolioUrl + '#courses'}>Cours</a>
            <a href={portfolioUrl + '#projects'}>Projets</a>
            <a href="#simulateur">Simulateur</a>
            <a href="#station-title">Courbes</a>
          </nav>
          <a className="download" href={diagram.url} download={diagram.filename}>
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M10 2.75v9m-3.5-3.5 3.5 3.5 3.5-3.5M3.5 12v4a.5.5 0 0 0 .5.5h12a.5.5 0 0 0 .5-.5v-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Exporter SVG
          </a>
        </div>
      </header>

      <main className="page-width" id="haut">
        <div className="page-heading">
          <div>
            <small>Cours 03 · Propulsion aéronautique</small>
            <h1>Engine<em>Sim</em></h1>
            <p>Comment fonctionnent les moteurs à réaction ? Découvre quatre architectures, puis expérimente avec le <a href="#simulateur">simulateur</a>.</p>
          </div>
          <RotorMosaic words={stages.map(item => item.name).join(' / ')} />
        </div>

        <EngineLesson diagrams={diagrams} onTry={startExercise} />

        <div className="lab-title" id="simulateur">
          <h2>Simulateur · {engineNames[engineType]}</h2>
          <a href={'#' + engineType}>Relire le chapitre ↑</a>
        </div>
        <Exercise type={engineType} />
        <div className="simulation-toolbar">
          <div className="segmented-control" role="group" aria-label="Mode de simulation">
            <button type="button" aria-pressed={!testing} onClick={() => selectMode('design')}>Conception</button>
            <button type="button" aria-pressed={testing} onClick={() => selectMode('test')}>Essai en soufflerie</button>
          </div>
          <div className="simulation-selects">
            <label className="units-setting">
              Moteur
              <select aria-label="Moteur" value={engineType} onChange={event => {
                const type = engineTypes.find(item => item === event.target.value)
                if (type) selectEngine(type)
              }}>
                {engineTypes.map(type => <option key={type} value={type}>{engineNames[type]}</option>)}
              </select>
            </label>
            <label className="units-setting">
              Unités
              <select value={units} onChange={event => setUnits(event.target.value === 'imperial' ? 'imperial' : 'metric')}>
                <option value="metric">Métriques</option>
                <option value="imperial">Impériales</option>
              </select>
            </label>
          </div>
        </div>

        <div className="simulation-layout" data-settings={panel === 'components'}>
          <div className="project-controls">
            <div className="project-menu" role="group" aria-label="Menus du simulateur">
              {panels.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)}>
                  {label}
                </button>
              ))}
            </div>
            {panel === 'flight' && (
              <FlightPanel key={engineType} units={units} flight={flight} engineType={engineType} limits={limits}
                testing={testing} onChange={changeFlight} />
            )}
            {panel === 'size' && (
              <SizePanel key={engineType} design={design} point={current} limits={limits} units={units}
                testing={testing} onChange={changeDesign} />
            )}
            {panel === 'limits' && (
              <LimitsPanel key={engineType} engineType={engineType} limits={limits} units={units} testing={testing} onApply={applyLimits} />
            )}
            {panel === 'files' && (
              <FilesPanel snapshot={profile}
                onLoad={restoreDesign} />
            )}
          </div>

          {panel === 'components' && (
            <section className="project-panel engine-settings-panel" aria-labelledby="engine-settings-title">
              <div className="engine-settings-heading">
                <div className="project-panel-heading">
                  <h2 id="engine-settings-title">Réglages moteur</h2>
                  {testing && <p>Pour modifier ces valeurs, passe en mode Conception.</p>}
                </div>
                <label className="units-setting">
                  Composant
                  <select aria-label="Composant" ref={componentPicker} value={stage.id} onChange={event => {
                    const part = stages.find(item => item.id === event.target.value)
                    if (part) setSelected(part.id)
                  }}>
                    {stages.map((item, index) => (
                      <option key={item.id} value={item.id}>{index + 1}. {item.name}</option>
                    ))}
                  </select>
                </label>
              </div>
                <ComponentSettings
                  key={stage.id}
                  stage={stage.id}
                  design={design}
                  limits={limits}
                  onChange={changeDesign}
                  units={units}
                  testing={testing}
                  inletRecovery={reference.inletRecovery}
                  nozzleAreaRatio={reference.nozzleAreaRatio}
                  throatRatio={reference.geometry.throatRatio}
                  exitRatio={reference.geometry.exitRatio}
                />
            </section>
          )}

          <PerformancePanel point={current} reference={comparison} referenceLabel={referenceLabel.toLowerCase()}
            onReference={testing ? undefined : () => setDesignReferences(previous => ({ ...previous, [engineType]: current }))}
            units={units} />

          <div className="diagram-region">
            <section className="figure-card" aria-label="Schéma interactif du moteur">
              <div className="figure-toolbar">
                <div className="legend" aria-label="Légende">
                  <span><i className="cold" /> Admission</span>
                  <span><i className="hot" /> Gaz chauds</span>
                </div>
                <label className="flow-toggle">
                  <input type="checkbox" checked={showFlow} onChange={event => setShowFlow(event.target.checked)} />
                  <span className="switch-track" aria-hidden="true" />
                  Afficher le flux
                </label>
              </div>
              <div
                className="engine-canvas"
                data-stage={stage.id}
                data-flow={showFlow ? 'visible' : 'hidden'}
                data-reheat={flight.afterburnerEnabled !== false ? 'on' : 'off'}
                onClick={selectFromDiagram}
                dangerouslySetInnerHTML={{ __html: diagram.source }}
              />
              <nav className="stage-nav" data-count={stages.length} aria-label="Composants du moteur">
                {stages.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected === item.id}
                    onClick={() => selectStage(item.id)}
                  >
                    <span className="stage-number" aria-hidden="true">{index + 1}</span>
                    <span>{item.short}</span>
                  </button>
                ))}
              </nav>
            </section>

            <p className="figure-note">Schéma de principe · Vue en coupe longitudinale</p>
          </div>

          <aside className="details" aria-label="Composant sélectionné">
            <div className="details-kicker">
              <span className="stage-number" aria-hidden="true">{selectedIndex + 1}</span>
              <span>{stage.role}</span>
            </div>
            <h2>{stage.name}</h2>
            <p>{stage.description}</p>
            {panel !== 'components' && (
              <button className="project-button details-action" type="button" onClick={() => openComponentSettings(stage.id)}>
                {testing ? 'Voir les réglages' : 'Modifier ce composant'}
              </button>
            )}
          </aside>

          <StationProfile key={engineType} point={current} reference={comparison} units={units}
            currentLabel={currentLabel} referenceLabel={referenceLabel} selectedStation={stage.station}
            onSelectStation={station => {
              const part = stages.find(item => item.station === station)
              if (part) setSelected(part.id)
            }} />
        </div>
      </main>

      <footer className="app-footer">
        <div className="page-width app-footer-content">
          <div>
            <p>Projet web indépendant inspiré de <a href="https://www.grc.nasa.gov/www/k-12/airplane/engsimu.html" target="_blank" rel="noreferrer">EngineSim</a>, le simulateur pédagogique du NASA Glenn Research Center.</p>
            <p>Ce projet n’est ni affilié à la NASA ni approuvé par elle.</p>
          </div>
          <a href="#haut">Haut de page ↑</a>
        </div>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
)
