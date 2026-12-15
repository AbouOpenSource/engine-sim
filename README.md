# engine-sim

Simulateur pédagogique en React et TypeScript. Le sélecteur **Moteur** propose le turboréacteur simple, le turboréacteur avec postcombustion, le turbofan et le statoréacteur. Chaque type a son schéma et conserve ses réglages pendant la session.

Le mode **Conception** recalcule la géométrie à partir des paramètres du moteur et du point de vol. Le mode **Essai en soufflerie** utilise cette géométrie pour évaluer un autre point de vol. La postcombustion peut être activée ou désactivée en vol. La soufflante, le taux de dilution et les sections de la tuyère du statoréacteur se règlent depuis le schéma.

La carte de résultats compare le réglage actuel à une référence. Le profil interactif montre la pression ou la température à chaque station et superpose la conception en mode Essai.

Le calcul s’exécute dans le navigateur. Les équations viennent d’EngineSimU, écrit par Tom Benson au NASA Glenn Research Center. Pour les conceptions avec postcombustion, le portage répète le calcul de la perte de pression et la mise à jour de la géométrie jusqu’à stabilisation. [Source NASA](https://www.grc.nasa.gov/WWW/K-12/airplane/javplts/engsim18/prog/Turbo.java)

## Lancer le projet

```bash
npm ci
npm run dev
```

Ouvrir l’adresse affichée par Vite. `npm run build` génère le site statique dans `dist`. `npm test` compare les quatre types de moteurs à des résultats de référence calculés avec l’application Java originale.

## Menus du simulateur

- **Réglages moteur** affiche les champs du composant choisi. Un clic sur le schéma ouvre aussi ce panneau en mode Conception.
- **Vol** règle la vitesse, l’altitude et la commande des gaz.
- **Dimensions** règle le diamètre ou la section frontale et affiche le poids estimé. Il est aussi possible de saisir un poids et de consulter le rapport poussée/poids.
- **Limites** fixe les bornes du moteur sélectionné. Les réglages hors plage sont ramenés à la borne autorisée lors de l’application.
- **Fichiers** enregistre une conception, son type et ses conditions de vol au format JSON, recharge les fichiers de la version précédente et ouvre l’impression des résultats.

## Modifier les schémas dans Inkscape

Chaque moteur a un fichier éditable dans [src/assets](src/assets). Ouvrir le [turboréacteur simple](src/assets/turboreacteur.svg), la [version avec postcombustion](src/assets/postcombustion.svg), le [turbofan](src/assets/turbofan.svg) ou le [statoréacteur](src/assets/statoreacteur.svg). Conserver les identifiants des calques des composants et celui du calque `airflow`. Le sélecteur par composant et l’affichage du flux s’appuient sur ces identifiants.

Le bouton **Télécharger le SVG** exporte le fichier du moteur affiché.
