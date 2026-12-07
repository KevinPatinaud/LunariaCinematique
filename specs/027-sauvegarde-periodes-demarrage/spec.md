# Sauvegarde des périodes de démarrage

**Date** 6 décembre 2026

## Scénario de réception

L’auteur règle une période et enregistre le projet par le bouton ou le raccourci. Il ferme puis relance le Studio et retrouve les dates et l’illustration. Une fermeture directe reconnaît les modifications et propose de les enregistrer. Un brouillon invalide reste disponible pour correction.

## Critères

- **FR-001** Signaler les modifications du calendrier dans l’état global du projet.
- **FR-002** Intégrer le calendrier valide à l’enregistrement, à la copie, à la sauvegarde complète et à la confirmation avant remplacement ou fermeture du projet, même après un changement de section.
- **FR-003** Signaler un calendrier invalide et conserver sa saisie quand l’auteur tente d’enregistrer ou de fermer.
- **SC-001** Vérifier avec Electron un enregistrement sans « Appliquer au projet », une fermeture directe avec enregistrement et le rechargement du même fichier.
- **SC-002** Vérifier la réouverture et l’illustration datée sur un profil et un fichier de test.

## Périmètre

Session de projet et écran de démarrage du Studio. Le format des périodes et la publication utilisent le contrat existant.
