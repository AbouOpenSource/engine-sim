import { engineNames, type EngineType } from './engine'
import './lesson.css'

const chapters = [
  {
    type: 'turbojet',
    title: 'Le turboréacteur simple flux',
    question: 'Pourquoi faut-il une turbine si le but est d’accélérer les gaz ?',
    explanation: [
      'Suis l’air de gauche à droite. Tout le débit traverse le cœur du moteur. Le compresseur reçoit du travail mécanique et augmente la pression et la température de l’air. Dans la chambre de combustion, le carburant brûle dans cet air comprimé. La température monte fortement, tandis que la pression totale diminue légèrement.',
      'La turbine récupère une partie de cette énergie pour faire tourner le compresseur grâce à un arbre commun. Les gaz disposent encore d’assez d’énergie pour accélérer dans la tuyère. C’est ce jet qui produit la poussée.',
    ],
    caption: 'Repère l’arbre au centre. Il relie la turbine, après la combustion, au compresseur situé en amont.',
    task: 'Sélectionne « Pression » dans le profil par station. Compare les stations 2 et 3, puis 4 et 5. Où la pression augmente-t-elle ?',
    answer: 'La pression totale augmente entre 2 et 3 dans le compresseur. Elle diminue entre 4 et 5 parce que les gaz fournissent du travail à la turbine.',
  },
  {
    type: 'turbofan',
    title: 'Le turboréacteur à double flux',
    question: 'Comment l’air qui contourne la combustion peut-il produire de la poussée ?',
    explanation: [
      'À l’entrée, une grande soufflante accélère l’air. Une partie traverse le cœur comme dans un simple flux. Le reste contourne le cœur dans un conduit annulaire. Ce flux secondaire reçoit son énergie de la soufflante, elle-même entraînée par une turbine.',
      'Le taux de dilution compare le débit secondaire au débit du cœur. Avec un taux de 4, quatre kilogrammes contournent le cœur pour chaque kilogramme qui le traverse. Le flux secondaire représente donc quatre cinquièmes du débit total.',
      'À vitesse de vol subsonique, accélérer légèrement beaucoup d’air peut donner la même poussée en laissant moins d’énergie dans le sillage. C’est un avantage du double flux pour les avions de ligne.',
    ],
    caption: 'Suis le trajet bleu extérieur. Il rejoint la sortie sans traverser la chambre de combustion.',
    task: 'Dans « Soufflante », relève le taux de dilution. Passe de 1 à 2. Quelle fraction du débit passe maintenant autour du cœur ?',
    answer: 'Elle passe de 1/2 à 2/3. Pour un taux de dilution d, la part du flux secondaire vaut d / (1 + d). Ce rapport de débits ne donne pas directement la part de poussée.',
  },
  {
    type: 'afterburner',
    title: 'Le turboréacteur avec postcombustion',
    question: 'Pourquoi ajouter du carburant après la turbine ?',
    explanation: [
      'La combustion principale laisse de l’oxygène dans les gaz. On peut donc injecter et brûler du carburant supplémentaire entre la turbine et la tuyère. Cette seconde combustion élève la température des gaz juste avant leur détente.',
      'La tuyère transforme une partie de cette énergie supplémentaire en vitesse. La poussée augmente, mais le débit de carburant augmente lui aussi. Pour juger du coût de ce gain, compare la consommation spécifique, la quantité de carburant consommée par unité de poussée et de temps.',
    ],
    caption: 'La seconde zone de combustion est située en aval de la turbine. Elle ne fournit donc pas directement de travail à son arbre.',
    task: 'Dans « Vol », décoche « Activer la postcombustion ». Prends ce point comme référence, puis réactive la postcombustion sans changer les autres réglages. Compare la poussée et la consommation spécifique.',
    answer: 'La poussée augmente généralement, tout comme la consommation spécifique. Sur la courbe de température, cherche la hausse supplémentaire à la station 7.',
  },
  {
    type: 'ramjet',
    title: 'Le statoréacteur',
    question: 'Que reste-t-il quand on retire le compresseur et la turbine ?',
    explanation: [
      'Le statoréacteur exploite la vitesse de vol. L’entrée d’air ralentit le flux dans un diffuseur, ce qui augmente sa pression statique. La combustion chauffe ensuite le gaz et la tuyère le réaccélère vers la sortie.',
      'Cette compression dépend du mouvement de l’appareil. À l’arrêt, le statoréacteur classique ne peut pas créer seul le débit nécessaire pour démarrer. Il faut d’abord le mettre en vitesse par un autre moyen.',
    ],
    caption: 'Le conduit s’élargit avant la combustion. Plus loin, la section la plus étroite de la tuyère s’appelle le col.',
    task: 'Dans « Vol », note le nombre de Mach initial. Réduis la vitesse jusqu’à Mach 0,2 environ en gardant la même altitude. Observe le message sous les résultats.',
    answer: 'EngineSim impose une poussée nulle sous Mach 0,3 pour ce modèle. Ce seuil numérique est une simplification du simulateur. Il ne définit pas une vitesse de démarrage universelle.',
  },
] as const

export function Exercise({ type }: { type: EngineType }) {
  const chapter = chapters.find(item => item.type === type)!
  return (
    <aside className="exercise" key={type}>
      <strong>À toi de jouer · {engineNames[type]}</strong>
      <p>{chapter.task}</p>
      <details><summary>Voir l’explication</summary><p>{chapter.answer}</p></details>
    </aside>
  )
}

type LessonProps = {
  diagrams: Record<EngineType, { url: string }>
  onTry: (type: EngineType) => void
}

export function EngineLesson({ diagrams, onTry }: LessonProps) {
  return (
    <article className="engine-lesson">
      <nav aria-label="Sommaire du cours">
        {chapters.map(({ type }) => <a key={type} href={'#' + type}>{engineNames[type]}</a>)}
      </nav>
      <h2>D’où vient la poussée ?</h2>
      <p>Un moteur à réaction aspire de l’air et l’éjecte plus vite vers l’arrière. En retour, l’air exerce une force vers l’avant sur le moteur. Cette force, la poussée, se mesure en newtons (N).</p>
      <p>Pour un seul jet, si la pression de sortie est égale à la pression ambiante et si on néglige la masse de carburant ajoutée, on peut écrire :</p>
      <div className="thrust-law">Poussée ≈ débit massique × gain de vitesse</div>
      <p>Un débit de 20 kg/s accéléré de 100 m/s donne environ <strong>2 000 N</strong>. On obtient autant avec 40 kg/s accélérés de 50 m/s. Cette équivalence explique deux stratégies que tu vas retrouver dans les schémas.</p>
      <p>Lis les coupes de gauche à droite. Le bleu indique l’air entrant et l’orange les gaz chauds. Les numéros des pièces suivent l’ordre du dessin. Les stations des courbes désignent les points où le modèle calcule pression et température totales.</p>
      {chapters.map(({ type, title, question, explanation, caption }, index) => (
        <section id={type} key={type}>
          <small>0{index + 1} / 04</small>
          <h2>{title}</h2>
          <p><strong>{question}</strong></p>
          <p>{explanation[0]}</p>
          <figure>
            <img src={diagrams[type].url} alt={'Coupe longitudinale · ' + engineNames[type]} width="920" height="390" />
            <figcaption>{caption}</figcaption>
          </figure>
          {explanation.slice(1).map(text => <p key={text}>{text}</p>)}
          <a href="#simulateur" onClick={() => onTry(type)}>Essayer ce moteur ↓</a>
        </section>
      ))}
      <h2>Comment comparer les moteurs ?</h2>
      <p>Commence par modifier un seul réglage en mode <strong>Conception</strong>. Pour étudier ensuite l’effet de la vitesse ou de l’altitude sur ce même moteur, passe en <strong>Essai en soufflerie</strong>. La géométrie reste alors fixée au point de conception.</p>
      <p>Avant de comparer deux moteurs, vérifie leurs dimensions et leurs conditions de vol. Le statoréacteur démarre ici avec une vitesse et une altitude différentes. Le nombre de Mach est le rapport entre la vitesse de vol et la vitesse locale du son.</p>
      <p className="reading">Pour approfondir · <a href="https://www.grc.nasa.gov/www/K-12/BGP/bgp.html">Guide de la propulsion de la NASA ↗</a></p>
    </article>
  )
}
