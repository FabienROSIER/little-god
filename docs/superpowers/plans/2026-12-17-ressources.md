# Ressources Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans.

**Goal:** Donner des noms et des implications utiles aux cinq indicateurs, et faire choisir un chantier par ses besoins de récolte.
**Architecture:** simulation dans sim.ts, détails responsive et actions dans main.ts/style.css.
**Tech stack:** TypeScript, Playwright, Node.
**Spec:** docs/superpowers/specs/2026-12-17-ressources-design.md

- [x] Simulation rouge puis verte : priorité pierre/bois pour une nouvelle affectation, pas de changement de transport ni du seuil de vivres, fin au coût de chantier ou au bout de 450 ticks.
- [x] UI rouge puis verte : libellés visibles en portrait et paysage ; détail Ferveur avec seuil suivant et coût en énergie séparé ; test décision Bois/Pierre ; pas de fausse pénurie pendant un chantier.
- [x] Vent : prévision pure commune à l’application, confirmation tactile à deux actions, alternative Pluie, focus initial sur Retour et description accessible.
- [x] Rejeu : avertissement de vivres et d’énergie, livraison prioritaire signalée même si elle est dépensée le même tick.
- [ ] TypeScript, tests unitaires, build et tests en navigateur. Partager branche et version de vérification, sans fusionner ce deuxième lot sans validation.
