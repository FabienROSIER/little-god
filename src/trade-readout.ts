import { cargo, comptoirStatus, type Land, type Realm } from "./realm.ts";

const availableRoute = (r: Realm, land: Land) =>
  land.known &&
  land.route &&
  (land.owner === 0 || r.pacts.includes(land.owner));

/** Charter channel, not a regular route, including while Auréa has none. */
export function comptoirReadout(r: Realm, islandId?: number) {
  const status = comptoirStatus(r,islandId);
  if (!status) {
    const ended = r.comptoirClosure;
    const host = ended && (!islandId || islandId === ended.land) && r.lands[ended.land];
    if (!host || !host.known || !ended) return;
    const reasons = {
      finished: "Contrat terminé",
      cancelled: "Fermé par ton royaume",
      raid: "Interrompu : Port menacé par un raid",
      hostilities: "Interrompu : Hostilités avec le port",
      trust: "Interrompu : Moins de 60 % d’influence",
      port: "Interrompu : Conditions du port changées",
    };
    return "Comptoir · " + host.name + " · " + reasons[ended.reason] +
      (ended.lostCargo ? " · Cargaison annulée." : ".");
  }
  const title = "Comptoir · " + status.host.name;
  if (status.reason) return title + " · Interrompu : " + status.reason;
  const delay = (target: number) =>
    Math.max(0, Math.ceil((target - r.time)/10)) + " s de jeu";
  if (!status.next) return title + " · Dernière caisse arrivée · Fermeture imminente";
  return title + " · Prochaine caisse : " + cargo[status.host.kind] + " dans " +
    delay(status.next) + " · " + status.left +
    (status.left===1 ? " caisse" : " caisses") + " au plus · Fin dans " + delay(status.last);
}

/** Without an island id, only reports a pending shipment to the capital. */
export function tradeReadout(
  r: Realm,
  islandId?: number,
  villageLevel?: number,
  includeComptoir = true,
): string | undefined {
  const island = islandId === undefined ? undefined : r.lands[islandId];
  if (islandId !== undefined && !island?.known) return;
  const licence = includeComptoir && comptoirReadout(r,islandId);
  if (licence) return licence;

  let next: { port: Land; receivedAt: number } | undefined;
  for (const fleet of r.ships) {
    if (
      fleet.mission !== "trade" ||
      ("welcomeCargo" in fleet && fleet.welcomeCargo === true) ||
      fleet.to !== 0 ||
      fleet.from === 0 ||
      fleet.start > r.time ||
      (island && fleet.from !== island.id)
    )
      continue;
    const port = r.lands[fleet.from];
    // The trade reaches the treasury on the next whole second in advance().
    const receivedAt = Math.ceil(fleet.end / 10) * 10;
    if (!port || !availableRoute(r, port) || receivedAt <= r.time) continue;
    if (!next || receivedAt < next.receivedAt) next = { port, receivedAt };
  }
  if (next) {
    const { port, receivedAt } = next;
    const standardCargo = cargo[port.kind];
    const amount = standardCargo
      ? standardCargo + (port.owner === 0 && port.workshop ? " de base" : "")
      : "";
    return [
      island ? "Prochaine caisse" : port.name,
      amount,
      "dans " + Math.ceil((receivedAt - r.time) / 10) + " s",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (!island) return;
  if (availableRoute(r, island)) return "Route ouverte · En attente de départ";
  if (
    villageLevel !== undefined &&
    villageLevel < 5 &&
    island.owner > 0 &&
    !r.pacts.includes(island.owner)
  )
    return (
      "Route possible après alliance (village 5) : " + cargo[island.kind] +
      ". Si un rival prend le port, ton influence retombe à 15 %."
    );
  return "Sans route · Caisse possible : " + cargo[island.kind];
}
