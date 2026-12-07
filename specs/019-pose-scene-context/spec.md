# Contexte visuel du plan pour une pose

**Créé le** 4 décembre 2026  
**Périmètre** Lunaria Cinematic Studio, génération de poses dans l’éditeur de cinématiques.

## Scénarios de réception

1. L’auteur ouvre la génération de poses d’un personnage. Il peut créer une pose en décrivant le geste. L’option **Tenir compte du plan actuel** est décochée à l’ouverture.
2. L’auteur coche l’option. Il voit le décor, les personnages et les accessoires du plan dans une miniature. La génération prend cet aperçu comme référence de composition et fournit le personnage isolé sur fond transparent.
3. L’auteur corrige la proposition ou relance une tâche. L’aperçu utilisé reste celui de la demande d’origine, y compris si le plan a été retouché ou le Studio redémarré.
4. Si l’aperçu échoue, l’auteur peut réessayer ou décocher l’option et générer la pose. Une tâche suivante peut utiliser un aperçu actualisé.

## Exigences

- **FR-001** Activer le contexte visuel à la demande, avec aperçu avant génération.
- **FR-002** Représenter les éléments visuels du plan en cours d’édition, avec leur placement, hors bulles et repères d’édition.
- **FR-003** La référence du personnage reste la référence d’identité. Le plan informe l’orientation, le regard, les appuis et les interactions. La demande écrite décrit le geste et l’expression.
- **FR-004** Conserver l’aperçu dans la tâche pour les corrections et les relances, et donner accès à cette référence dans les résultats.
- **FR-005** Fournir une pose individuelle en PNG transparent.

## Critères de réussite

- Une génération avec contexte transmet l’image prévisualisée au fournisseur sélectionné. Une génération avec la case décochée utilise les références habituelles.
- Une correction et une relance retrouvent les mêmes octets d’aperçu, quel que soit le plan sélectionné.
- Le Studio présente une action de récupération si le plan ne peut pas être rendu.

L’aperçu appartient aux ressources de travail du Studio et le PNG est la sortie du parcours existant. Les formats du projet d’auteur, de la publication et de Godot sont hors du périmètre de cette évolution.
