import {
  faithKnownIslands, hasFirstReconnaissance, isVictoryPath, orders, totals,
  type Land, type Order, type VictoryPath,
} from "./realm.ts";
import { BUILD_MATERIALS, type State } from "./sim.ts";
import { voyageSeconds } from "./voyage-guide.ts";

const villageNames = [
  "Former un hameau",
  "Ouvrir le port",
  "Ouvrir le commerce",
  "Développer le royaume",
  "Développer l’archipel",
] as const;

export function villageGoal(s: State) {
  // A tiered home being improved is already part of the village. Do not
  // count an actual ruin or a house currently damaged by fire as complete.
  const built = s.sites.filter((site) => site.kind === "Maison" && site.built === 1).length;
  const renovations = s.sites.filter((site) =>
    site.kind === "Maison" && site.built >= 0.4 && site.built < 1 &&
    site.tier > 1 && !site.fire && !site.ruinsUntil).length;
  return {
    title: villageNames[s.level - 1] ?? villageNames[0],
    homes: built + renovations,
    needed: Math.min(6, s.level + 2),
    renovations,
  };
}
type Cap = {
  short: string;
  title: string;
  detail: string;
  target?: number;
  cta?: string;
};
const distance = (l: Land) => Math.hypot(l.x, l.z);
const waitForCommerce = "Atteins le niveau 4 pour ouvrir les routes commerciales : cinq maisons au village.";
const amounts = new Intl.ListFormat("fr", { style: "long", type: "conjunction" });
const obstacle = (order: Order) =>
  [order.reason && !order.reason.startsWith("Manque de ") ? order.reason : "",
    order.resourceGap ? "Manque : " + amounts.format(order.resourceGap) : ""]
    .filter(Boolean).join(" · ");
const woodGap = (s: State) => Math.max(0, BUILD_MATERIALS.wood - s.wood);
const stoneGap = (s: State) => Math.max(0, BUILD_MATERIALS.stone - s.stone);
export const nextHouseMaterials = (s: State) =>
  [woodGap(s) ? woodGap(s) + " bois" : "",
    stoneGap(s) ? stoneGap(s) + (stoneGap(s) === 1 ? " pierre" : " pierres") : ""]
    .filter(Boolean).join(" et ");

function trackedGoal(s: State, path: VictoryPath): Cap {
  const r = s.realm!;
  const known = r.lands.filter(l => l.known);
  const ownOrAllied = (l: Land) => l.owner === 0 || r.pacts.includes(l.owner);
  const stats = totals(r);
  const candidate = (lands: Land[], ...ids: string[]) => {
    const choices = lands
      .map(land => ({ land, order: orders(s, land.id).find(o => ids.includes(o.id)) }))
      .filter((entry): entry is { land: Land; order: Order } => !!entry.order);
    return choices.find(entry => !entry.order.reason) ?? choices[0];
  };
  if (r.victories.includes(path))
    return { short: path, title: "Titre obtenu : " + path, detail: "Tu peux suivre librement une autre voie." };
  const make = (detail: string, cta?: string, target?: number): Cap => ({
    short: path,
    title: "Objectif suivi : " + path,
    detail: (r.victories.length ? "Campagne gagnée. Suite facultative. " : "") + detail,
    cta,
    target,
  });
  const pointTo = (progress: string, move: ReturnType<typeof candidate>, cta: string) =>
    move && make(
      progress + " " + move.order.title + " · " +
      move.order.cost + (obstacle(move.order) ? " · " + obstacle(move.order) : "") + ".",
      cta, move.land.id,
    );
  const scout = (progress: string) => {
    const voyage = r.ships.find(f => f.god === 0 && f.mission === "explore");
    if (voyage) return make(
      progress + " Reconnaissance en cours, arrivée dans " +
      voyageSeconds(voyage, r.time) + " s de jeu.",
    );
    const fog = r.lands.filter(l => !l.known).sort((a,b) => distance(a)-distance(b) || a.id-b.id);
    return pointTo(progress, candidate(fog,"explore"), "Repérer une terre voilée");
  };

  switch (path) {
    case "Commerce": {
      const remaining = Math.max(0, 360 - r.earned);
      const progress = stats.routes + " / 5 routes · " + r.earned + " / 360 or livré.";
      if (stats.routes >= 5)
        return make(progress + (remaining
          ? " Il manque " + remaining + " or livré. Les routes livrent seules."
          : " Les deux conditions sont remplies."));
      const ports = known.filter(l => l.id && ownOrAllied(l) && !l.route);
      return pointTo(progress, candidate(ports, "route"), "Voir le port") ??
        make(progress + " Il faut un autre port à toi ou allié.");
    }
    case "Territoire": {
      const progress = stats.colonies + " / " + Math.ceil(r.lands.length * 0.8) +
        " îles du royaume, Auréa comprise.";
      const free = known.filter(l => l.owner === -1);
      return pointTo(progress, candidate(free,"settle"), "Voir la côte reconnue") ??
        scout(progress) ??
        make(progress + " Il ne reste plus de côte libre. Choisis entre un rattachement pacifique et une offensive.");
    }
    case "Foi": {
      const progress = "Influence " + stats.belief + " / 80 % · " + known.length +
        " / " + faithKnownIslands + " îles connues. Les îles peuplées pèsent plus.";
      if (known.length < faithKnownIslands) return scout(progress) ?? make(progress);
      const ports = known.filter(l => l.owner > 0 && l.faith < 100)
        .sort((a,b) => b.pop-a.pop || a.id-b.id);
      return pointTo(progress, candidate(ports,"aid","aid-welcome"), "Voir le port") ??
        make(progress + " Pas de port connu où faire une nouvelle offrande.");
    }
    case "Diplomatie": {
      const progress = "Allie-toi à tous les dieux qui ont encore un port : deux alliés au minimum.";
      const foreign = known.filter(l => l.owner > 0 && !r.pacts.includes(l.owner));
      if (known.length === r.lands.length &&
          new Set(known.filter(l => l.owner > 0).map(l => l.owner)).size < 2)
        return make(progress + " Il reste moins de deux souverains.");
      const ready = foreign.filter(l => l.faith >= 50);
      return pointTo(progress, candidate(ready,"pact"), "Voir le port") ??
        pointTo(progress + " Une alliance demande 50 % d’influence sur le port.",
          candidate(foreign.sort((a,b) => b.faith-a.faith || a.id-b.id),"aid","aid-welcome"), "Voir le port") ??
        scout(progress) ?? make(progress);
    }
    case "Divinité": {
      const progress = "Rang " + r.rank + " / 10 · " + r.rituals + " / 10 miracles de l’archipel.";
      if (r.rank < 10)
        return make(progress + " Atteins six îles contrôlées ou alliées pour parvenir au rang 10.");
      return make(progress + " Les pouvoirs du village et l’Intercession ne comptent pas.", "Voir les miracles d’Auréa", 0);
    }
  }
}

export function chooseTrackedGoal(
  s: State,
  path: VictoryPath,
  persist?: (state: State) => boolean,
): boolean {
  const r = s.realm;
  if (!r || s.level < 5 || !isVictoryPath(path)) return false;
  const previous = r.goalPath;
  if (previous === path) delete r.goalPath;
  else r.goalPath = path;
  if (!persist || persist(s)) return true;
  if (previous) r.goalPath = previous;
  else delete r.goalPath;
  return false;
}

export function seaGoal(s: State): Cap | undefined {
  const r = s.realm;
  if (!r) return;
  if (s.level >= 5 && isVictoryPath(r.goalPath)) return trackedGoal(s, r.goalPath);
  const victory = r.victories[0];
  if (victory)
    return {
      short: "Titre acquis", title: "Titre obtenu : " + victory,
      detail: "Tu peux continuer ton royaume. Un seul titre suffit pour terminer la campagne.",
    };
  if (s.level >= 5)
    return {
      short: "Victoires", title: "Viser un premier titre",
      detail: "Choisis parmi les cinq chemins ci-dessous. Un seul titre suffit ; tu peux changer de voie en cours de partie.",
    };

  const mine = r.lands.filter(l => l.id && l.owner === 0);
  const ownFleet = r.ships.filter(f => f.god === 0);
  const scouting = ownFleet.find(f => f.mission === "explore");
  if (!mine.length && !hasFirstReconnaissance(r)) {
    if (scouting)
      return {
        short: "En mer", title: "Reconnaissance en cours",
        detail: "Arrivée dans " + voyageSeconds(scouting, r.time) +
          " s de jeu. L’île se dévoile à l’arrivée.",
      };
    const shore = r.lands.filter(l => !l.known).sort((a,b) => distance(a)-distance(b) || a.id-b.id)[0];
    const explore = shore && orders(s, shore.id).find(o => o.id === "explore");
    if (shore && explore)
      return {
        short: "Explorer", title: "Reconnaître une île voilée",
        detail: explore.cost + (obstacle(explore) ? " · " + obstacle(explore) : "") + "." +
          " Après une reconnaissance, tu peux fonder dès le niveau 3. " + waitForCommerce,
        target: shore.id, cta: "Repérer une terre voilée",
      };
  }
  if (!mine.length) {
    const landing = ownFleet.find(f => f.mission === "colonize");
    if (landing)
      return {
        short: "En mer", title: "La colonie est en route",
        detail: "Les cinq habitants arriveront dans " + voyageSeconds(landing, r.time) +
          " s de jeu." + (s.level === 3 ? " " + waitForCommerce : ""),
      };
    const shores = r.lands.filter(l => l.id && l.known && l.owner < 0)
      .sort((a,b) => distance(a)-distance(b) || a.id-b.id)
      .map(land => ({land, order:orders(s, land.id).find(o => o.id === "settle")}));
    const first = shores.find(v => v.order && !v.order.reason) ?? shores[0];
    if (first?.order)
      return {
        short: "Fonder", title: "Fonder une colonie ou garder ses habitants",
        detail: first.order.cost + " · 5 habitants partent." +
          (first.order.reason ? " " + obstacle(first.order) + "." : " Le départ est possible.") +
          (s.level === 3 ? " " + waitForCommerce : ""),
        target: first.land.id, cta: "Voir la côte reconnue",
      };
  }
  if (s.level === 3)
    return {short:"Commerce", title:"Préparer le commerce", detail:waitForCommerce};

  if (!r.lands.some(l => l.route && (l.owner === 0 || r.pacts.includes(l.owner)))) {
    const ports = mine.map(land => ({land, order:orders(s, land.id).find(o => o.id === "route")}));
    const port = ports.find(v => v.order && !v.order.reason) ?? ports[0];
    if (port?.order)
      return {
        short:"Commerce", title:"Ouvrir une première route commerciale",
        detail: port.order.cost + (port.order.reason ? " · " + obstacle(port.order) : " · La route livre des ressources au port") + ".",
        target:port.land.id, cta:"Voir le port",
      };
  }
  const settlement = villageGoal(s);
  return {
    short:"Grandir", title:"Développer le royaume",
    detail:settlement.homes + "/" + settlement.needed +
      " maisons à Auréa. Le niveau 5 ouvre les alliances et de nouveaux chemins de victoire.",
  };
}
