# Little God : audit de jouabilité

## Développer, tester, déboguer, améliorer

Trois parcours joués en Chromium cloud avec une sauvegarde isolée : découverte en 844 × 390, navigation au port en 844 × 390, et gestes tactiles en 360 × 800 et 844 × 390. Le parcours du port a été joué après avance de simulation sur la graine 42. Ce ne sont ni des tests sur téléphone physique ni des mesures de fluidité.

| Priorité | Avant | Correction |
| --- | --- | --- |
| Bloquante | Sans WebGL 2, « Nouvelle partie » ne répondait pas. | Explication et bouton Réessayer, sans écriture de sauvegarde. |
| Haute | À 35 secondes, l’aide disparaissait même sans action. Le prochain palier était caché. | Nombre de maisons visible ; l’aide avance sur les gestes et peut être fermée. Le village explique ce qui se construit et les ressources manquantes. |
| Haute | Sur petit écran, la demande était tronquée et le dernier événement ressemblait à une alerte en cours. | Prière sur plusieurs lignes avec pouvoir conseillé ; événements dans les Chroniques ; pause, vitesse et réglages ont une cible de 44 pixels au minimum en portrait. |
| Haute | Au premier port, les ordres mis en avant étaient souvent encore verrouillés. | Montrer une destination d’exploration ; le joueur doit toujours confirmer le départ et son coût. Le Royaume distingue son peuple des autres îles et montre le prochain déblocage. |
| Haute | Les défis étaient faciles à prendre pour un mode à part. | Le Grand Hiver offre un secours facultatif lors d’une crise réelle. Le jeu explique que les deux défis peuvent donner une Aube, utilisable au village. |

À conserver : les habitants construisent seuls ; une prière réellement exaucée donne un retour immédiat ; pincer la carte avec un sort armé n’utilise pas d’énergie. Le joueur garde le choix de partir en expédition et de jouer aux défis. Les sauvegardes restent sur le même domaine et gardent le même format.

## Suite, dans cet ordre

1. **Rendre l’entre-deux du port intéressant.** Sur huit graines sans intervention, le port ouvrait après 72 à 122 s simulées ; la première colonisation arrivait 8 min 36 à 10 min 53 plus tard. Tester d’abord si les joueurs trouvent et utilisent la première expédition, puis prototyper une décision utile qui relie l’île révélée à la capitale avant la colonisation, par exemple choisir une ressource à rapporter. Comparer plusieurs graines et deux styles de jeu (aidé et passif) sans accélérer artificiellement tous les chantiers. Critère : au moins un choix facultatif aux conséquences visibles entre le port et la colonie, sans appauvrir la voie passive.
2. **Vérifier sur téléphone réel avant de retoucher les contrôles.** En portrait puis paysage, sélectionner un pouvoir, pincer, lancer un sort, puis naviguer du village à l’archipel. Mesurer les appuis ratés et la lisibilité ; ne pas assimiler les résultats Chromium émulé à une mesure de fluidité mobile.
3. **Jugement sur les défis plutôt que multiplication.** Pendant une crise, vérifier que les joueurs comprennent pourquoi une épreuve est proposée, peuvent la refuser, et savent où utiliser leur Aube après une victoire. N’ajouter un nouveau défi que s’il répond à un besoin du village que les deux épreuves actuelles ne couvrent pas.
