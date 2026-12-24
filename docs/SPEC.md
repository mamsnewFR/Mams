# Mes habitudes : spécification

Version 2.0, 24 décembre 2026. Statut : **version autonome construite et testée, mise en ligne en cours**.

Ce fichier est la source de vérité. Tout changement de comportement est écrit ici en même temps que dans le code. Les points marqués **(à confirmer)** sont des hypothèses, pas des décisions.

## 1. Le concept

Une app sur téléphone, pour un seul utilisateur. Je m'engage sur des habitudes. Chaque engagement raté ajoute un montant à un compteur.

Décisions :
- **Autonome.** L'app s'installe sur l'écran d'accueil et marche sans compte, sans serveur et sans connexion.
- **Pas de gardien.** Personne ne reçoit de mail ni d'argent.
- **Téléphone seulement.**
- **L'argent ne va nulle part.** L'app compte ce que je perds, je ne paie rien : ni écran de paiement, ni échéance, ni pénalité de retard.
- **Un maximum de perte par mois.**

## 2. Les engagements de départ

Ils sont personnels, donc absents de ce dépôt. Ils entrent dans l'app par un **code de départ** : `HAB1-` suivi d'une liste courte encodée. Le code contient la date de début, le maximum par mois et les engagements.

## 3. Les types d'engagement

- **Habitude** : une réponse par jour, « fait » ou « pas fait », avec une durée indicative.
- **Compteur** : un nombre de fois par jour (1 à 20), objectif dépassable. Le montant est compté une fois par jour si l'objectif n'est pas atteint. Ne bloque jamais la validation.
- **Objectif hebdomadaire** : un nombre de fois par semaine (1 à 7), jours libres, une fois par jour au maximum.
- Un montant de 0 € fait de n'importe quel engagement un simple suivi.

## 4. Les règles

1. **Journée.** De 5 h à 4 h 59 le lendemain, à l'heure du téléphone.
2. **Semaine.** Du lundi 5 h au lundi suivant 4 h 59.
3. **Début.** Rien ne compte avant la date de début du code de départ. Les jours d'avant servent d'essai. Si l'app est installée après cette date, le compte commence le jour de l'installation.
4. **Réponse.** Glisser à droite ou ✓ = fait, glisser à gauche ou × = pas fait. Un second appui efface la réponse. « Annuler » reste affiché 5 secondes.
5. **Validation.** « Valider ma journée » s'active quand toutes les habitudes payantes ont une réponse. Un raté n'est compté qu'une fois la journée validée. La journée validée garde une copie de sa liste.
6. **Journée oubliée (à confirmer).** Elle se valide seule 48 h après sa fin, et les cases vides comptent comme ratées. D'ici là, un bandeau la signale.
7. **Sport.** Chaque séance manquante est comptée le lundi à 5 h, à la date du dimanche. Un objectif créé en cours de semaine compte à partir du lundi suivant.
8. **Plafond.** Par mois civil. Les ratés sont comptés dans l'ordre des dates ; au-delà du plafond ils restent visibles mais valent 0 €. Changer le plafond vaut à partir du mois en cours.
9. **Jour off.** Motif obligatoire : Malade, Voyage, ou Autre avec un texte. Rien ne compte ce jour-là. Après 20 h, et pour un jour passé, seul « Malade » reste possible **(à confirmer)**. À partir de 4 jours off dans la semaine, l'objectif de sport est annulé **(à confirmer)**.
10. **Correction.** Une journée validée se corrige à tout moment ; le compte est recalculé aussitôt.
11. **Modification d'un engagement.** Elle vaut à partir d'aujourd'hui. Chaque engagement garde toutes ses versions, donc les jours passés ne bougent pas. Une suppression est une date, jamais un effacement.

## 5. Les données

Gardées sur le téléphone, dans un seul enregistrement du navigateur (`mes-habitudes`). Rien n'est envoyé sur Internet.
- `config` : date de début, plafonds par mois, date de la dernière sauvegarde.
- `e-<nom>` : un engagement (type, ordre, versions datées).
- `j-<date>` : une journée (réponses, comptes, jour off, validée le, liste).
- `s-<lundi>` : les séances d'une semaine.

Le compte n'est jamais stocké : il est recalculé à partir des réponses.

**Sauvegarde.** Supprimer l'app efface les données. « Faire une sauvegarde » crée un fichier à garder ailleurs ; « Restaurer une sauvegarde » remplace les données actuelles, après contrôle du fichier.

## 6. Les écrans

1. **Installer** : sur téléphone, si l'app est ouverte dans le navigateur, elle montre d'abord comment l'ajouter à l'écran d'accueil. L'app installée ne voit pas ce qui a été saisi dans le navigateur.
2. **Bienvenue** : coller un code de départ, choisir un fichier de sauvegarde, ou commencer sans code.
3. **Aujourd'hui** : liste du jour, objectifs de la semaine, validation. Sert aussi à voir et corriger un jour passé.
4. **Semaine** : une ligne par engagement, une case par jour, total de la semaine et du mois.
5. **Réglages** : engagements, maximum par mois, sauvegarde et restauration.

Couleurs : fond #F4F4F1, encre #111111, bleu #2340E6 (fait), rouge #D92D20 sur #FEE4E2 (raté). Titres en Space Grotesk, texte en Inter, polices embarquées. Pas de mode sombre, pas de série mise en avant.

## 7. Le rappel

L'app ne peut pas envoyer de notification sans serveur. Le rappel du soir vient de l'extérieur, à 21 h 30.

## 8. La technique

- Page web installable (PWA) : HTML et JavaScript simples, sans étape de construction.
- `regles.js` contient toutes les règles de calcul, `index.html` les écrans, `sw.js` le fonctionnement hors ligne.
- Hébergement gratuit par GitHub Pages, depuis la branche `habitudes` d'un dépôt existant. Cette branche est indépendante du reste du dépôt et lance les tests à chaque envoi.
- Mise à jour : changer `VERSION` dans `sw.js`, puis mettre à jour la branche `habitudes`. Le téléphone prend la nouvelle version au lancement suivant ; les données ne bougent pas.

## 9. Les étapes

| Étape | Contenu | Statut |
|---|---|---|
| 1 | Liste du jour, objectifs hebdomadaires, validation, compte, plafond, jours off, corrections, réglages | Construit et testé |
| 2 | Version autonome : installation, hors ligne, code de départ, sauvegarde | Construit et testé |
| 3 | Mise en ligne | Accord donné, code envoyé, hébergement à activer |
| 4 | Stats au mois et à l'année | Proposé |
| 5 | Coucher | Proposé, à garder ou à retirer |

## 10. Les tests

- `node --test tests/regles.test.js` : 25 tests sur les règles de calcul.
- `python3 tests/fumee.py` : ouvre chaque écran en trois tailles, joue les parcours principaux, l'installation, la sauvegarde et le mode hors ligne, et échoue à la moindre erreur dans la console.
