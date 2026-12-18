import { cinderField } from "./settlement";
import { chooseTrackedGoal, seaGoal } from "./campaign-goals";
import { nextAscension, type AscensionMap } from "./ascension";
import {
  activeOffensive,
  playerCrossing,
  publicRealmEntry,
  verdictTick,
  discoveryAnnouncement,
  voyageSeconds,
} from "./voyage-guide";
import { comptoirReadout, tradeReadout } from "./trade-readout";
import { foundingBuilding } from "./settlement";
import "./atlas.css";
import {
  biomes,
  colonyRecoveryStock,
  colonyDefenseAdvice,
  defense,
  faithKnownIslands,
  diplomaticTruceAdvice,
  firstLandingPriorityCountdown,
  firstLandingPriorityText,
  foundingCrews,
  type FoundingCrew,
  risk,
  resistance,
  routeOpeningRisk,
  offensiveOrderWarning,
  might,
  flags,
  gods,
  hostile,
  orders,
  offersWelcomeCargo,
  pactCancelsFleet,
  WELCOME_LOAD_LABEL,
  ranks,
  realm,
  temper,
  totals,
  victoryPaths,
  warning,
  type Order,
  type Realm,
  type TradeReceipt,
  type ExplorationDiscovery,
} from "./realm";
import { chart } from "./seascape";
import type { view } from "./view";
import { create, type State } from "./sim";
import { campaignChangedElsewhere, save } from "./save";
import { replayOpening, replayPoint, takeOrder, type TurningPoint } from "./turning-point";
import { tone } from "./audio";

const $ = (id: string) => document.getElementById(id)!;
const fleetNames = {
  raid: "Invasion",
  explore: "Exploration",
  colonize: "Colonisation",
  trade: "Commerce",
  attack: "Offensive",
  resupply: "Ravitaillement",
  support: "Renfort",
};

function orderButton(a: Order) {
  return (
    '<button data-action="' +
    a.id +
    '" ' +
    (a.reason ? "disabled" : "") +
    ">" +
    a.title +
    "<small>" +
    [a.cost, a.detail, a.reason].filter(Boolean).join(" · ") +
    "</small></button>"
  );
}
const color = (n: number) =>
  "#" + (flags[n] ?? 0xdae7de).toString(16).padStart(6, "0");
const seconds = (n: number) => Math.max(0, Math.ceil(n / 10)) + " s";
export const atlasBalanceLabels = [
  "Habitants",
  "Vivres",
  "Bois",
  "Pierre",
  "Or",
  "Énergie",
  "Ferveur",
] as const;
function atlasBalances(s: State, r: Realm) {
  return [
    s.people.length,
    s.food,
    s.wood,
    s.stone,
    r.gold,
    Math.floor(s.energy),
    Math.floor(s.glory),
  ];
}
export function navigation(
  s: State,
  game: ReturnType<typeof view>,
  controls: {
    replaceWorld: (next: State) => boolean;
    beginPractice: () => boolean;
    leavePractice?: () => void;
    practiceGoal?: string;
    practiceOrigin?: { island: number; tick: number };
    pause: () => boolean;
    speed: () => number;
    toggle: () => void;
    faster: () => void;
    restore: () => void;
    slow: () => void;
    modal: (
      title: string,
      text: string,
      actions?: [string, () => void][],
      opening?: "offensive-confirmation" | "trade-confirmation" | "founding-crew",
    ) => void;
  },
) {
  let map: ReturnType<typeof chart> | undefined,
    selected = 0,
    zoom = false,
    tab = "land",
    last = "",
    lastPanelView = "",
    alertTime = 0,
    shown = -1,
    lastCombatCheck = s.realm?.time ?? -1,
    resumeMap = !!s.realm;
  const atlas = $("atlas"),
    panel = $("info"),
    tags: HTMLButtonElement[] = [];
  const active = () => !atlas.hidden;
  let goalSaveWarning = "";
  $("balance").onclick = () => {
    if (!active() || !s.realm) return;
    const [people, food, wood, stone, gold, energy, fervor] = atlasBalances(
      s,
      s.realm,
    );
    controls.modal(
      "Réserves de l’archipel",
      [
        "Village de départ",
        "Habitants : " + people + " · travail et équipages.",
        "Vivres : " + food + " · repas et expéditions.",
        "Bois : " + wood + " · chantiers et départs.",
        "Pierre : " + stone + " · constructions.",
        "Les réserves locales sont dans la fiche de chaque île connue.",
        "",
        "Royaume",
        "Or : " + gold + " · ordres maritimes.",
        "Énergie : " + energy + " / 100 · lancer un miracle.",
        "Ferveur : " +
          fervor +
          " · débloque des miracles et paie certains actes.",
        "La Foi n’est pas une réserve. Elle mesure l’adhésion des îles.",
      ].join("\n"),
    );
  };
  let recentTrade:
    | { from: number; time: number; atCapital: string; atOrigin: string }
    | undefined;
  function receiveTrade(receipt: TradeReceipt) {
    if (!s.realm?.lands[receipt.from]?.known) return;
    const amounts = [
      receipt.food && `+${receipt.food} vivres`,
      receipt.wood && `+${receipt.wood} bois`,
      receipt.stone && `+${receipt.stone} pierres`,
      receipt.gold && `+${receipt.gold} or`,
      receipt.glory && `+${receipt.glory} ferveur`,
    ].filter(Boolean);
    const safeText = (name: string) =>
      name
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
    const gain = amounts.join(" · ");
    recentTrade = {
      from: receipt.from,
      time: s.realm.time,
      atCapital: "Caisse reçue · " + safeText(receipt.name) + " : " + gain,
      atOrigin:
        "Caisse livrée à " + safeText(s.realm.lands[0].name) + " : " + gain,
    };
  }
  let verdict: { entry: string; until?: number } | undefined;
  let dispatchOrder: { key: string; island: number } | undefined;
  let discovery:
    | { event: ExplorationDiscovery; until: number; announced: boolean }
    | undefined;
  function receiveDiscovery(event: ExplorationDiscovery) {
    discovery = { event, until: performance.now() + 3200, announced: false };
  }
  function receiveBattleOutcome(entry: string) {
    verdict = { entry };
  }
  function select(id: number) {
    alertTime = 0;
    selected = id;
    tab = "land";
    zoom = false;
    last = "";
    panel.scrollTop = 0;
    update();
  }
  function explorationTarget() {
    return s.realm?.lands
      .filter((land) => !land.known)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
      .find(
        (land) =>
          !s.realm!.ships.some(
            (fleet) => fleet.to === land.id && fleet.mission === "explore",
          ),
      );
  }
  function faithExplorationTarget() {
    const r = s.realm;
    if (
      !r ||
      r.lands.filter((l) => l.known).length >= faithKnownIslands ||
      r.ships.some((fleet) => fleet.god === 0 && fleet.mission === "explore")
    )
      return;
    return explorationTarget();
  }
  function open(id: number) {
    if (s.level < 3) {
      controls.modal(
        "L’archipel",
        "La navigation s’ouvre au niveau 3. Laisse les habitants construire quatre maisons pour faire apparaître le port.",
      );
      return;
    }
    const r = realm(s);
    resumeMap = false;
    recentTrade = undefined;
    lastCombatCheck = r.time;
    r.lands[0].pop = s.people.length;
    map ??= chart(game.renderer, s, game.shadows);
    game.fx.resetDeliveries();
    $("main").hidden = true;
    atlas.hidden = false;
    select(id);
    save(s);
    tone(485);
  }
  $("archipel").onclick = () => {
    const r = s.realm;
    const battle =
      r && (warning(r) ?? r.ships.find((f) => activeOffensive(f, r.time)));
    const sailing =
      resumeMap && r
        ? r.ships.filter((fleet) => playerCrossing(fleet, r.time))
        : [];
    // Reorient only on the first opening after reload, without revealing the destination.
    const exploration =
      sailing.length === 1 && sailing[0].mission === "explore"
        ? sailing[0].to
        : undefined;
    open(
      battle?.to ??
        firstLandingPriorityCountdown(s)?.land.id ??
        exploration ??
        0,
    );
  };
  const waters = $("waters");
  let drag = 0,
    downX = 0,
    downY = 0,
    moved = false;
  const describe = (p: State["people"][number]) =>
    p.name +
    " · " +
    p.job +
    "\nFaim " +
    Math.round(p.hunger) +
    " % · Fatigue " +
    Math.round(p.fatigue) +
    " % · Foi " +
    Math.round(p.faith) +
    " %";
  waters.onpointerup = (e) => {
    if (!zoom || moved || !waters.hasPointerCapture(e.pointerId)) return;
    const land = s.realm!.lands[selected];
    const p = map?.pick(land, e.clientX, e.clientY);
    if (p) controls.modal(land.name, describe(p));
  };

  waters.onpointerdown = (e) => {
    if (!zoom || !e.isPrimary) return;
    downX = drag = e.clientX;
    downY = e.clientY;
    moved = false;
    waters.setPointerCapture(e.pointerId);
  };
  waters.onpointermove = (e) => {
    if (!zoom || !waters.hasPointerCapture(e.pointerId)) return;
    moved ||= Math.hypot(e.clientX - downX, e.clientY - downY) > 6;
    map?.rotate((drag - e.clientX) * 0.013);
    drag = e.clientX;
  };
  $("isle").onclick = () => {
    verdict = undefined;
    discovery = undefined;
    $("discovery-status").textContent = "";
    atlas.hidden = true;
    $("main").hidden = false;
    controls.restore();
    save(s);
  };
  $("seaPause").onclick = () => {
    controls.toggle();
    update();
  };
  if (controls.leavePractice) {
    const exit = $("practice-exit");
    exit.hidden = false;
    exit.onclick = controls.leavePractice;
  }
  $("seaSpeed").onclick = () => {
    controls.faster();
    update();
  };
  const report = $("report");
  const toggleReport = () => {
    zoom = false;
    tab = tab === "realm" ? "land" : "realm";
    last = "";
    panel.scrollTop = 0;
    update();
  };
  report.onclick = toggleReport;
  // A tap on this separate toolbar button should work during the panel's
  // inertial scrolling, when Chromium can suppress the synthesized click.
  let reportTouch: Touch | undefined;
  report.addEventListener(
    "touchstart",
    (event) => {
      reportTouch =
        event.touches.length === 1 ? event.changedTouches[0] : undefined;
    },
    { passive: true },
  );
  const movedOffReport = (touch: Touch) =>
    !reportTouch ||
    touch.identifier !== reportTouch.identifier ||
    Math.hypot(
      touch.clientX - reportTouch.clientX,
      touch.clientY - reportTouch.clientY,
    ) > 10;
  report.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length !== 1 || movedOffReport(event.changedTouches[0]))
        reportTouch = undefined;
    },
    { passive: true },
  );
  report.addEventListener(
    "touchcancel",
    () => {
      reportTouch = undefined;
    },
    { passive: true },
  );
  report.addEventListener(
    "touchend",
    (event) => {
      const touch = event.changedTouches[0];
      const valid =
        event.touches.length === 0 &&
        !movedOffReport(touch) &&
        report.contains(
          document.elementFromPoint(touch.clientX, touch.clientY),
        );
      reportTouch = undefined;
      if (!valid || !event.cancelable) return;
      event.preventDefault();
      toggleReport();
    },
    { passive: false },
  );
  $("dispatch").onclick = () => {
    const f = warning(s.realm!);
    if (f) select(f.to);
    else
      controls.modal(
        "Journal de bord",
        s
          .realm!.history.map((entry) => publicRealmEntry(s.realm!, entry))
          .join("\n"),
      );
  };
  function canWaitAtDeparture() {
    const point = controls.practiceOrigin;
    return (
      !!point &&
      point.island === selected &&
      point.tick === s.t &&
      controls.pause() &&
      !s.realm?.ships.some((f) => f.god === 0 && f.mission === "colonize")
    );
  }
  function click(key: string, island = selected) {
    const r = s.realm!;
    const commit = (founders?: FoundingCrew) => {
      const previousFleets = r.ships.length;
      const msg = takeOrder(s, island, key, founders);
      const launched = r.ships.length > previousFleets;
      $("notice").textContent = msg;
      if (
        ["attack", "settle", "defend", "recall", "shield", "route"].includes(
          key,
        )
      )
        panel.scrollTop = 0;
      alertTime = performance.now() + 2400;
      dispatchOrder = { key, island };
      if (key === "attack" && launched) {
        // A far reinforcement can already be too late upon landing at ×4.
        controls.slow();
        zoom = true;
      }
      if (key.startsWith("reinforce-") && launched) {
        zoom = false;
        panel.scrollTop = 0;
      }
      if (key === "grace" || key === "surge") {
        panel.scrollTop = 0;
        zoom = true;
        tone(key === "grace" ? 660 : 220, 0.8);
      } else tone(470);
      save(s);
      update();
    };
    if (key === "comptoir" || key === "ferme-comptoir") {
      const offer = orders(s, island).find((action) => action.id === key);
      if (!offer || offer.reason) return;
      const opening = key === "comptoir";
      let signed = false;
      controls.modal(
        opening ? "Contrat de comptoir" : "Fermer le comptoir",
        opening
          ? r.lands[island].name + " · " + offer.cost + ".\n" + offer.detail
          : "Le contrat s’arrête ici. La cargaison en mer est annulée s’il y en a une. Aucun remboursement, ni nouveau contrat.",
        [[opening ? "Signer le contrat" : "Confirmer la fermeture", () => {
          if (signed) return;
          signed = true;
          ($("close") as HTMLButtonElement).click();
          commit();
        }]],
        "trade-confirmation",
      );
      return;
    }
    const cancelledOffensive =
      key === "pact" &&
      r.ships.find(
        (f) => f.god === 0 && pactCancelsFleet(r, f, r.lands[island].owner),
      );
    const charter =
      key === "sovereignty"
        ? orders(s, island).find((action) => action.id === key)
        : undefined;
    const charterRaid = charter
      ? r.ships.find((f) => f.to === island && f.mission === "raid")
      : undefined;
    if (key === "sovereignty" && !charterRaid) return;
    if (
      cancelledOffensive ||
      ["break", "attack", "settle", "sovereignty"].includes(key)
    ) {
      const support =
        key === "attack"
          ? orders(s, island)
              .find((action) => action.id === key)
              ?.supportPreview?.()
          : undefined;
      const endsSupport =
        key === "break" &&
        r.ships.some(
          (fleet) =>
            fleet.god === 0 &&
            fleet.mission === "attack" &&
            resistance(r.lands[fleet.to], r, fleet).support.some(
              (boat) => boat.god === r.lands[island].owner,
            ),
        );
      const earlyFoundation =
        key === "settle" && s.level === 3
          ? orders(s, island).find((action) => action.id === key)
          : undefined;
      const reservedShore = r.landingPriority?.land;
      const forfeitingPriority =
        key === "settle" &&
        reservedShore !== undefined &&
        reservedShore !== island &&
        firstLandingPriorityText(s, reservedShore)
          ? "\n\nTu renonces à ta priorité sur " + r.lands[reservedShore].name +
            ". Un rival pourra s’y établir."
          : "";
      const crews = key === "settle" ? foundingCrews(s,island) : undefined;
      if (crews) {
        const price = (earlyFoundation ?? orders(s,island).find(a => a.id === key))!.cost;
        const totalBlessed = s.people.filter(p => p.bless > 0).length;
        const aboard = (option: FoundingCrew): [string, () => void] => [
          "Partir · " + option.blessed + (option.blessed > 1 ? " bénis" : " béni") +
            " à bord\n" + option.crew.map(p => p.name).join(", "),
          () => {
            ($("close") as HTMLButtonElement).click();
            alertTime = 0;
            selected = island;
            commit(option);
          },
        ];
        controls.modal(
          r.lands[island].name,
          "Qui embarque ? Cinq habitants partent. Coût : " + price + ".\n" +
            (totalBlessed === 1 ? "Une personne est bénie." : totalBlessed + " personnes sont bénies.") +
            " À bord, les bénis aideront la colonie ; à terre, ils aideront Auréa." +
            (s.level === 3 ? "\nLes routes commerciales s’ouvrent au niveau 4." : "") +
            forfeitingPriority,
          [aboard(crews.send), aboard(crews.keep)],
          "founding-crew",
        );
        return;
      }
      const descriptions: Record<string, string> = {
        pact: cancelledOffensive
          ? "Cette alliance annule ton offensive sur " +
            r.lands[cancelledOffensive.to].name +
            ", sans remboursement des ressources engagées."
          : "",
        settle:
          (s.level === 3
            ? (earlyFoundation ? earlyFoundation.cost + ".\n" : "") +
              "Cinq habitants quittent la capitale. Les routes commerciales s’ouvrent au niveau 4.\n\nGarder les cinq habitants accélère la croissance de la capitale. La colonie aura besoin de vivres."
            : "Cinq habitants quitteront la capitale pour fonder une colonie. Elle consommera des vivres et pourra être attaquée.") +
          forfeitingPriority,
        sovereignty: charter
          ? charter.cost +
            ". Les renforts sont payés maintenant, sans remboursement si le raid est annulé.\n" +
            (charter.detail ?? "")
          : "",
        attack:
          risk(s, r.lands[island], r) +
          " · Force " +
          might(s) +
          " contre " +
          defense(r.lands[island], r) +
          ". À égalité, la défense gagne." +
          (support
            ? "\nAppui après départ : " +
              support.name +
              " · " +
              seconds(support.travel) +
              " · +" +
              support.force +
              " si le renfort arrive. " +
              support.inhabitants +
              " habitants mobilisés, " +
              support.food +
              " vivres locaux."
            : "") +
          "\n" +
          offensiveOrderWarning(r, r.lands[island]),
        break:
          "La rupture annule les routes avec cet allié et efface ton influence chez lui." +
          (endsSupport
            ? " Ses renforts feront demi-tour et leur appui ne comptera plus dans l’offensive."
            : ""),
      };
      controls.modal(
        r.lands[island].name,
        descriptions[key],
        [
          [
            charterRaid ? "Engager les renforts" : "Confirmer",
            () => {
              ($("close") as HTMLButtonElement).click();
              alertTime = 0;
              selected = island;
              if (charterRaid) {
                const current = orders(s, island).find(
                  (action) => action.id === key,
                );
                if (
                  !r.ships.includes(charterRaid) ||
                  !current ||
                  current.reason ||
                  current.detail !== charter?.detail
                ) {
                  $("notice").textContent =
                    "Le raid ou les conditions ont changé. Aucun renfort payé.";
                  alertTime = performance.now() + 2400;
                  update();
                  return;
                }
              }
              commit();
            },
          ],
        ],
        key === "attack" ? "offensive-confirmation" : undefined,
      );
    } else commit();
  }
  panel.onclick = (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (!b || b.disabled) return;
    const k = b.dataset.action!;
    if (k === "diplomatic-truce" && tab === "realm") {
      if (diplomaticTruceAdvice(s)) click("peace", 0);
      return;
    }
    if (tab === "realm" && s.level >= 5 && /^track-[0-4]$/.test(k)) {
      const path = victoryPaths[Number(k.slice(6))];
      const saved = chooseTrackedGoal(s, path, controls.leavePractice
        ? undefined
        : (campaign) => save(campaign, { keepTurningPoint: true }));
      goalSaveWarning = saved
        ? ""
        : campaignChangedElsewhere()
          ? "Objectif inchangé. Recharge pour reprendre la dernière partie enregistrée."
          : "Objectif inchangé. Vérifie le stockage local, puis réessaie.";
      panel.scrollTop = 0;
      update();
      const destination = panel.querySelector<HTMLElement>(goalSaveWarning
        ? "[data-goal-save-warning]"
        : "[data-campaign-goal] h3");
      if (destination) {
        if (e.detail === 0) {
          destination.tabIndex = -1;
          destination.focus({ preventScroll: true });
        }
        destination.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      return;
    }
    if (k === "cap-target" && tab === "realm") {
      const current = seaGoal(s);
      if (current?.target !== undefined) {
        select(current.target);
        if (e.detail === 0) tags[current.target]?.focus({ preventScroll: true });
      }
      return;
    }
    if (k === "suggest-exploration") {
      const fromFaithReport = tab === "realm";
      const fromPortKeyboard = tab === "land" && e.detail === 0;
      const target = fromFaithReport
        ? faithExplorationTarget()
        : explorationTarget();
      if (target) {
        select(target.id);
        if (fromFaithReport) {
          const explore = panel.querySelector<HTMLButtonElement>(
            '[data-action="explore"]',
          );
          (explore && !explore.disabled ? explore : tags[target.id])?.focus({
            preventScroll: true,
          });
        } else if (fromPortKeyboard) {
          const heading = panel.querySelector("h2");
          if (heading) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
          }
        }
      }
      return;
    }
    if (k === "census") {
      const island = s.realm!.lands[selected],
        town = selected ? island.town : s;
      if (town)
        controls.modal(
          island.name + " · " + town.people.length + " habitants",
          town.log.slice(0, 2).join("\n") +
            "\n\n" +
            town.people.map(describe).join("\n\n"),
        );
      return;
    }
    if (k === "zoom") {
      panel.scrollTop = 0;
      zoom = !zoom;
      last = "";
      update();
      if (e.detail === 0) {
        const focus = zoom
          ? panel.querySelector<HTMLButtonElement>('[data-action="zoom"]')
          : tags[selected];
        focus?.focus({ preventScroll: true });
      }
    } else if (k === "wait-at-departure") {
      if (!canWaitAtDeparture()) return;
      controls.toggle();
      if (e.detail === 0) $("seaPause").focus({ preventScroll: true });
    } else if (k === "turning-point") {
      const match = replayPoint(s);
      if (!match || controls.leavePractice) return;
      const opening = replayOpening(s, match);
      controls.modal(
        "Et si… ?",
        opening
          ? "Au lieu de fonder " + match.name + ", garde tes cinq habitants et essaie " +
            (opening.order === "aid-welcome" ? "une offrande de bienvenue à " : "un comptoir à ") +
            opening.name + " (" + opening.cost + "). Ton royaume reste intact."
          : "Reviens au moment où tu as décidé de fonder " + match.name +
            ". Tu peux choisir un autre cap. Ton royaume reste intact : aucun changement de l’essai n’y sera enregistré.",
        [["Essayer cette bifurcation", () => {
          if (!controls.beginPractice())
            document.querySelector("#modal-description")!.textContent = "Impossible d’ouvrir l’essai. Royaume conservé.";
        }]],
      );
    } else if (k === "ascend" && !controls.leavePractice) {
      const confirmMap = (choice: AscensionMap) => {
        const same = choice === "same";
        controls.modal(
          "Ascension",
          (same
            ? "Même carte d’origine, nouveau village."
            : "Nouvel archipel, nouveau village.") +
            "\nConfirmer efface l’unique sauvegarde de campagne." +
            "\n+10 or à l’ouverture du port par ascension. Records, Aubes et réglages conservés.",
          [
            [
              same
                ? "Confirmer la revanche"
                : "Recommencer avec la bénédiction",
              () => {
                const next = nextAscension(
                  s,
                  choice,
                  () => crypto.getRandomValues(new Uint32Array(1))[0],
                );
                if (!controls.replaceWorld(next))
                  document.querySelector("article")!.textContent =
                    "Sauvegarde impossible. Partie conservée.";
              },
            ],
          ],
        );
      };
      controls.modal(
        "Ascension",
        "Continuer garde ton royaume. Repartir remplace l’unique sauvegarde de campagne, après confirmation." +
          "\nAprès une Ascension, révèle toute la carte. Lors de certains raids, tu pourras faire d’un port sauvé un allié indépendant.",
        [
          ["Continuer cette partie", () => $("close").click()],
          ["Rejouer cette carte", () => confirmMap("same")],
          ["Choisir un nouvel archipel", () => confirmMap("new")],
        ],
      );
    } else click(k);
  };
  let renderedPoint: TurningPoint | undefined;
  let canReplay = false;
  function showTurningPoint() {
    if (renderedPoint !== s.turningPoint) {
      renderedPoint = s.turningPoint;
      canReplay = !!replayPoint(s);
    }
    return canReplay;
  }
  let frozenLayout: string | undefined;
  const invalidateMap = () => {
    frozenLayout = undefined;
  };
  document.addEventListener("visibilitychange", invalidateMap);
  window.addEventListener("pageshow", invalidateMap);
  window.addEventListener("resize", invalidateMap);
  game.renderer.domElement.addEventListener(
    "webglcontextrestored",
    invalidateMap,
  );
  function update() {
    invalidateMap();
    const r = s.realm;
    const at = r?.time ?? -1,
      danger = r && warning(r),
      assault = r?.ships.find((f) => activeOffensive(f, at)),
      freshLanding = assault && lastCombatCheck < assault.arrival;
    lastCombatCheck = at;
    const port = $("archipel");
    const combat = assault && !danger;
    const remaining = assault ? seconds(verdictTick(assault) - at) : "";
    const destination = assault ? r!.lands[assault.to].name : "";
    const combatControl = "⚔ " + destination + " · " + remaining;
    const priority = firstLandingPriorityCountdown(s);
    const priorityTime = seconds(priority?.ticks ?? 0);
    port.textContent = danger
      ? "⚠ " + seconds(danger.end - at)
      : combat
        ? combatControl
        : priority
          ? "⚓ Port · " + priorityTime
          : "⚓ Archipel";
    port.dataset.compact = combat
      ? combatControl
      : priority
        ? "⚓" + priorityTime.replace(" ", "")
        : s.level < 3
          ? "⚓ 3"
          : "⚓";
    port.setAttribute(
      "aria-label",
      danger
        ? "Archipel · attaque en cours"
        : combat
          ? "Archipel · Combat à " + destination + " · " + remaining
          : priority
            ? "Archipel · Priorité de fondation à " +
              priority.land.name +
              " · " +
              priorityTime
            : s.level < 3
              ? "Archipel · disponible au niveau 3"
              : "Archipel",
    );
    port.classList.toggle("danger", !!danger);
    port.toggleAttribute(
      "data-foundation-ready",
      !!priority?.payable && !danger && !combat,
    );
    if (combat) {
      port.dataset.combat = remaining;
      port.dataset.combatAt = destination;
    } else {
      delete port.dataset.combat;
      delete port.dataset.combatAt;
    }
    if (danger && shown !== danger.start) {
      shown = danger.start;
      controls.slow();
      tone(117, 1);
    }
    if (!active() || !r) return;
    // Slow and mark only a landing witnessed here, not a loaded/previous combat.
    if (freshLanding && !danger) {
      controls.slow();
      tone(180, 0.4);
    }
    const l = r.lands[selected],
      mine = l.owner === 0,
      pact = r.pacts.includes(l.owner);
    const stats = totals(r);
    const cap = seaGoal(s);
    const rank = (r.rank > 5 ? ranks[r.rank - 6] : "Royaume") + " ✦ " +
      (s.level < 5 ? s.level : r.rank);
    if (report.dataset.rank !== rank || report.dataset.cap !== cap?.short) {
      const title = document.createElement("span");
      title.textContent = rank;
      const goal = document.createElement("small");
      goal.textContent = cap?.short ?? "";
      report.replaceChildren(title, goal);
      report.dataset.rank = rank;
      report.dataset.cap = cap?.short ?? "";
    }
    const reportLabel = rank + (cap
      ? " · " + (cap.title.startsWith("Objectif suivi :") ? cap.title : "Objectif : " + cap.title)
      : "");
    if (report.getAttribute("aria-label") !== reportLabel)
      report.setAttribute("aria-label", reportLabel);
    $("seaSpeed").textContent = "×" + controls.speed();

    const values = atlasBalances(s, r);
    $("balance")
      .querySelectorAll("b")
      .forEach((el, i) => {
        el.textContent = String(values[i]);
      });
    const now = performance.now();
    // Give the outcome reading time only when no live attack needs the banner.
    if (verdict && !danger) {
      verdict.until ??= now + 4000;
      if (now >= verdict.until) verdict = undefined;
    }
    if (discovery && now >= discovery.until) discovery = undefined;
    const discoveryEntry =
      discovery &&
      discoveryAnnouncement(
        discovery.event,
        Boolean(danger || verdict),
        now < alertTime ? dispatchOrder : undefined,
      );
    if (discoveryEntry && discovery && !discovery.announced) {
      $("discovery-status").textContent = discoveryEntry;
      discovery.announced = true;
    }
    $("dispatch").textContent = danger
      ? "⚠ " +
        gods[danger.god] +
        " attaque " +
        r.lands[danger.to].name +
        " · " +
        seconds(danger.end - r.time)
      : (verdict?.entry ??
        discoveryEntry ??
        (now < alertTime
          ? $("notice").textContent
          : publicRealmEntry(r, r.history[0])));
    $("dispatch").classList.toggle("danger", !!danger);
    $("notice").hidden = now > alertTime || !danger;
    waters.classList.toggle("closeup", zoom);

    const welcome = r.ships.find(
      (f) => f.welcomeCargo === true && voyageSeconds(f, r.time) > 0,
    );
    const voyages = r.ships.filter(
      (f) => playerCrossing(f, r.time) || f === welcome,
    );
    for (const a of r.lands) {
      if (!tags[a.id]) {
        const tag = document.createElement("button");
        tag.onclick = () => {
          if (a.id === selected && a.known && tab === "land") {
            zoom = true;
            panel.scrollTop = 0;
            update();
          } else select(a.id);
        };
        tag.className = "islet";
        tag.id = "land-" + a.id;
        $("pins").append(tag);
        tags.push(tag);
      }
      const tag = tags[a.id];
      tag.hidden = zoom;
      tag.style.setProperty("--flag", color(a.known ? a.owner : -1));
      const chosen = a.id === selected && tab === "land";
      tag.classList.toggle("chosen", chosen);
      if (tag.getAttribute("aria-pressed") !== String(chosen))
        tag.setAttribute("aria-pressed", String(chosen));
      const signal = r.ships.some((f) => f.to === a.id && hostile(f))
        ? { icon: "⚔ ", label: "Assaut signalé" }
        : a.crisis
          ? { icon: "⚠ ", label: "Pénurie" }
          : a.route
            ? { icon: "↝ ", label: "Route commerciale" }
            : null;
      const title = (signal?.icon ?? "") + (a.known ? a.name : "?");
      if (tag.textContent !== title) tag.textContent = title;
      const voyage = voyages.find((f) => f.to === a.id);
      const returning =
        voyage?.mission === "support" && voyage.detachment?.returning;
      const landed = assault?.to === a.id;
      const seaTime = voyage ? voyageSeconds(voyage, r.time) + " s" : "";
      const phase = landed
        ? "Combat · " +
          (voyage?.mission === "support" ? "Appui " + seaTime : remaining)
        : seaTime
          ? (returning ? "Retour · " : "En mer · ") + seaTime
          : "";
      tag.toggleAttribute("data-combat", landed);
      if (phase) {
        if (tag.dataset.eta !== phase) tag.dataset.eta = phase;
      } else if (tag.dataset.eta !== undefined) delete tag.dataset.eta;
      const name = voyage
        ? (voyage === welcome
            ? "Caisse de bienvenue"
            : returning
              ? "Retour des renforts"
              : fleetNames[voyage.mission]) +
          (returning ? " vers " : " en mer vers ") +
          (a.known ? a.name : "la brume " + a.id) +
          " · " +
          voyageSeconds(voyage, r.time) +
          " s"
        : a.known
          ? a.name
          : "Explorer la brume " + a.id;
      const accessibleName = landed
        ? name + " · Combat en cours · " + remaining
        : signal
          ? name + " · " + signal.label
          : name;
      if (tag.getAttribute("aria-label") !== accessibleName)
        tag.setAttribute("aria-label", accessibleName);
    }
    let html = "";
    panel.classList.toggle(
      "combat",
      tab === "land" && r.ships.some((f) => f.to === selected && hostile(f)),
    );
    atlas.classList.toggle("realm-report", tab === "realm");
    if (tab === "realm") {
      const greatest = r.victories.length
        ? "Victoire · " + r.victories.join(", ")
        : "Chemins de victoire";
      html = "<h2>" + greatest + "</h2>";
      if (controls.practiceGoal) {
        html +=
          '<p class="practice-banner practice-verdict"><strong>Premiers titres</strong><br>' +
          "Royaume : " + controls.practiceGoal + "<br>" +
          "Cet essai : " + (r.victories[0] ?? "aucun titre") + "</p>";
      }
      const truce = diplomaticTruceAdvice(s);
      if (truce) {
        const god = gods[truce.port.owner];
        html +=
          '<div class="diplomatic-truce"><p class="income">' +
          truce.port.name +
          ", dernier port " +
          (/^[aeiouyàâéèêïôù]/i.test(god) ? "d’" : "de ") +
          god +
          ", risque de tomber. La Trêve arrête ce raid, mais aussi tes offensives.</p>" +
          orderButton({ ...truce.action, id: "diplomatic-truce" }) +
          "</div>";
      }
      if (cap)
        html +=
          '<div class="campaign-goal" data-campaign-goal><h3>' + cap.title + '</h3><p>' + cap.detail + '</p>' +
          (goalSaveWarning ? '<p role="status" data-goal-save-warning>' + goalSaveWarning + '</p>' : '') +
          (cap.cta ? '<button data-action="cap-target">' + cap.cta + '</button>' : '') + '</div>';
      html +=
        "<p>" +
        r.lands
          .filter((land) => land.owner === 0)
          .reduce((sum, land) => sum + land.pop, 0) +
        " habitants dans ton royaume · " +
        stats.colonies +
        (stats.colonies === 1 ? " île contrôlée · " : " îles contrôlées · ") +
        stats.allies +
        (stats.allies === 1 ? " île alliée</p>" : " îles alliées</p>");
      if (s.level >= 5)
        html += "<p>" + (r.rank < 10
          ? "Prochain rang · " + (r.rank - 3) + " îles contrôlées ou alliées."
          : "Panthéon atteint") + "</p>";
      if (r.victories.length && !controls.leavePractice) {
        html += '<button data-action="ascend">Ascension</button>';
        if (showTurningPoint())
          html += '<button data-action="turning-point">Et si… ?</button>';
        else
          html += '<p>Ton premier départ pourra être rejoué dans un prochain royaume.</p>';
      }
      const known = r.lands.filter((land) => land.known).length;
      const allies = new Set(
        r.lands
          .filter((land) => r.pacts.includes(land.owner))
          .map((land) => land.owner),
      ).size;
      const paths = [
        [
          "Territoire",
          stats.colonies +
            " / " +
            Math.ceil(r.lands.length * 0.8) +
            " îles du royaume",
          "Fonde des colonies ou prends des ports rivaux.",
          stats.colonies +
            (stats.colonies === 1 ? " île contrôlée" : " îles contrôlées"),
        ],
        [
          "Foi",
          "Influence " +
            stats.belief +
            " / 80 % · " +
            known +
            " / " +
            faithKnownIslands +
            " îles connues",
          "Les îles peuplées pèsent plus. La ferveur ne compte pas.",
          "Influence " + stats.belief + " % · " + known + " îles connues",
        ],
        [
          "Diplomatie",
          allies + (allies === 1 ? " divinité alliée" : " divinités alliées"),
          "Fais alliance avec tous tes rivaux, au moins deux.",
          allies + (allies === 1 ? " divinité alliée" : " divinités alliées"),
        ],
        [
          "Commerce",
          stats.routes + " / 5 routes · " + r.earned + " / 360 or livré",
          "L’or compte à l’arrivée des caisses.",
          stats.routes +
            (stats.routes === 1 ? " route active" : " routes actives") +
            " · " +
            r.earned +
            " or livré au total",
        ],
        [
          "Divinité",
          "Rang " + r.rank + " / 10 · " + r.rituals + " / 10 miracles",
          "",
          "Rang " + r.rank + " · " + r.rituals + " miracles",
        ],
      ] as const;
      html +=
        '<ul class="victory-paths" aria-label="Progression des victoires">' +
        paths
          .map(([name, count, help, actual], index) => {
            const earned = r.victories.includes(name);
            const tracking = s.level >= 5 && r.goalPath === name;
            return (
              "<li><strong>" +
              name +
              (earned ? " · Titre acquis" : "") +
              "</strong><span>" +
              (earned ? "Aujourd’hui · " + actual : count) +
              "</span>" +
              (!earned && help ? "<small>" + help + "</small>" : "") +
              (!earned && name === "Foi" && faithExplorationTarget()
                ? '<button data-action="suggest-exploration">Repérer une terre inconnue</button>'
                : "") +
              (s.level >= 5 && (!earned || tracking)
                ? '<button data-action="track-' + index + '" aria-pressed="' + tracking + '">' +
                  (tracking ? "Ne plus suivre " : "Suivre ") + name + "</button>"
                : "") +
              "</li>"
            );
          })
          .join("") +
        "</ul>";
      html +=
        "<p>Pression des rivaux · " +
        (r.pressure ?? 0) +
        "/3<br>Une alliance ou deux minutes de jeu réduisent la pression.</p>";
      html +=
        "<h3>Les divinités</h3>" +
        gods
          .slice(1)
          .map(
            (g, i) =>
              '<p style="color:' +
              color(i + 1) +
              '">' +
              g +
              " · " +
              temper[i + 1] +
              " · " +
              r.lands.filter((a) => a.owner === i + 1).length +
              " île(s) " +
              (r.pacts.includes(i + 1) ? " · pacte" : "") +
              "</p>",
          )
          .join("");
    } else {
      const owner = mine
        ? l.id
          ? "Colonie"
          : "Capitale"
        : l.owner < 0
          ? "Inhabitée"
          : gods[l.owner] + (pact ? " · alliée" : " · " + temper[l.owner]);
      const heading = "<h2>" + (l.known ? l.name : "Terre inconnue") + "</h2>";
      html = "";
      const battle = r.ships.find((f) => f.to === selected && hostile(f));
      const outlook = battle && l.known ? resistance(l, r, battle) : undefined;
      const appui = outlook?.support ?? [];
      const actions = orders(s, selected);
      // The first recognized shore is actionable even when its price cannot
      // yet be paid: show the existing order and reason before passive details.
      const firstFounding =
        !battle && !zoom && s.level === 3 && !controls.leavePractice &&
        r.landingPriority?.land === l.id
          ? actions.find((a) => a.id === "settle")
          : undefined;
      const colonyRaid = Boolean(
        l.id &&
        mine &&
        l.known &&
        battle?.mission === "raid" &&
        battle.god !== 0,
      );
      const advice =
        battle && colonyRaid
          ? colonyDefenseAdvice(l, r, battle, actions)
          : undefined;
      const advisedAction =
        advice?.action && actions.find((a) => a.id === advice.action);
      const charterOption = colonyRaid && actions.find((a) => a.id === "sovereignty" && !a.reason);
      const keepOption = charterOption && actions.find((a) => a.id === "defend" && !a.reason);
      let colonyBrief = "";
      let firstShoreIdentity = "";
      let appuiVoyages = "";
      let appuiForecast = "";
      if (
        !l.id &&
        !battle &&
        !zoom &&
        s.level === 3 &&
        explorationTarget() &&
        !r.ships.some((fleet) => fleet.god === 0 && fleet.mission === "explore")
      ) {
        const first = r.lands.filter((land) => land.known).length <= 4;
        html +=
          "<h3>" +
          (first ? "Première expédition" : "Continuer l’exploration") +
          "</h3>" +
          "<p>Révèle une île pour 4 bois et 4 vivres." +
          (first
            ? " Une première reconnaissance permet de fonder dès le niveau 3 avec 12 habitants et les ressources."
            : "") +
          "</p>" +
          '<button data-action="suggest-exploration">Voir une île à explorer</button>';
      }
      if (l.known) {
        if (!battle) {
          const starting =
            l.owner === -1 ? foundingBuilding(l.kind) : undefined;
          const islandIdentity =
            '<p style="color:' +
            color(l.owner) +
            '">' +
            (starting === "Champ"
              ? "Prairie inhabitée · <b>Champ actif à la fondation</b>"
              : starting === "Sanctuaire"
                ? "Inhabitée · <b>Sanctuaire bâti à la fondation</b>"
                : owner + " · " + biomes[l.kind]) +
            "</p>";
          if (firstFounding) firstShoreIdentity = islandIdentity;
          else html += islandIdentity;
        }
        const receipt =
          recentTrade &&
          !battle &&
          (!l.id || l.id === recentTrade.from) &&
          r.time - recentTrade.time <= 160
            ? '<p class="income">' +
              (l.id ? recentTrade.atOrigin : recentTrade.atCapital) +
              "</p>"
            : "";
        if (l.id && !battle) {
          const commerce = tradeReadout(r, l.id, s.level, false);
          if (commerce) html += "<p>" + commerce + "</p>";
          html += receipt;
        }
        if (l.owner >= 0)
          html +=
            "<p>" +
            l.pop +
            " hab. · Défense " +
            defense(l, r) +
            (battle ? " · " : "<br>") +
            (mine ? "Loyauté " + l.loyalty : "Influence " + l.faith) +
            " %" +
            (l.shield > r.time
              ? " · Bouclier " + seconds(l.shield - r.time)
              : "") +
            "</p>";
        if (l.id && mine && l.town && !battle) {
          const local = l.town,
            site = local.sites.find((b) => b.built < 1 && b.stock < 0);
          html +=
            '<p class="stores">Réserves locales · ' +
            local.food +
            " vivres · " +
            local.wood +
            " bois · " +
            local.stone +
            " pierres" +
            (site
              ? "<br>" +
                site.kind +
                " en chantier · " +
                Math.floor(site.built * 100) +
                " %"
              : "") +
            (l.workshop
              ? "<br>Atelier · " +
                (local.wood >= 8 && local.stone >= 4
                  ? "prêt pour la livraison"
                  : "en attente de matériaux")
              : "") +
            "</p>";
        }
        if (l.id && mine && !battle) {
          html +=
            '<p class="income">Entretien · ' +
            (2 + Math.floor(l.pop / 10)) +
            " vivres / 20 s" +
            (l.fort >= 2 && l.route
              ? "<br>Secours auto · +16 vivres pour 12 or si pénurie et loyauté &lt; 75&nbsp;%"
              : "<br>Secours · route et 2 fortifications requises") +
            "</p>";
        }
        if (!mine && l.owner >= 0 && !pact && !battle && s.level >= 5)
          html +=
            '<p class="voyage">' +
            risk(s, l, r) +
            " · Force " +
            might(s) +
            " contre " +
            defense(l, r) +
            "<br>Pression des rivaux · " +
            (r.pressure ?? 0) +
            "/3</p>";
        if (l.crisis)
          html +=
            '<p class="danger">Pénurie · rétablissement à ' +
            colonyRecoveryStock(l.pop) +
            " vivres</p>";
        if (!l.id) {
          const donor = r.lands.find((land) => offersWelcomeCargo(s, r, land));
          html +=
            "<p>" +
            (!stats.routes
              ? r.comptoir
                ? "Le comptoir n’est pas une route permanente."
                : donor
                  ? "Explore les brumes ou fais une offrande à " +
                    gods[donor.owner] +
                    " (" +
                    donor.name +
                    ") pour recevoir une caisse au port."
                  : "Choisis une île sur la carte. Explore les brumes, puis fonde une colonie ou gagne la confiance d’un voisin."
              : (tradeReadout(r, undefined, s.level, false) ?? "Routes commerciales · " + stats.routes)) +
            (r.peace > r.time
              ? "<br>Trêve · " + seconds(r.peace - r.time)
              : "") +
            (r.tide > r.time
              ? "<br>Marées · " + seconds(r.tide - r.time)
              : "") +
            "</p>" +
            receipt;
        }
      } else
        html += voyages.some(
          (fleet) => fleet.mission === "explore" && fleet.to === selected,
        )
          ? "<p>L’île se dévoile à l’arrivée du navire.</p>"
          : "<p>Envoie un navire pour découvrir ses ressources et ses habitants.</p>";
      if (welcome && (selected === 0 || selected === welcome.from))
        html +=
          '<p class="voyage" data-welcome-transit>Caisse de ' +
          r.lands[welcome.from].name +
          " · " +
          WELCOME_LOAD_LABEL +
          " · " +
          voyageSeconds(welcome, r.time) +
          " s avant le port</p>";
      for (const f of r.ships.filter(
        (f) => f.to === selected && f.mission !== "trade",
      )) {
        const activeAppui = appui.includes(f);
        const colonyInvasion = f === battle && colonyRaid;
        const home = f.detachment ? r.lands[f.detachment.home].name : "";
        const voyage =
          '<p class="voyage">' +
          (f.detachment
            ? (f.detachment.returning
                ? "Retour des renforts · "
                : /^[aeiouyàâéèêïôù]/i.test(home)
                  ? "Renfort d’"
                  : "Renfort de ") + home
            : fleetNames[f.mission] + " · " + gods[f.god]) +
          " · " +
          (colonyInvasion
            ? r.time < f.arrival
              ? "Débarquement dans " + seconds(f.arrival - r.time)
              : "Issue dans " + seconds(verdictTick(f) - r.time)
            : f.detachment && !f.detachment.returning && !activeAppui
              ? "Hors combat"
              : playerCrossing(f, r.time)
                ? voyageSeconds(f, r.time) + " s"
                : f.detachment && !f.detachment.returning
                  ? "En place"
                  : seconds(f.end - r.time)) +
          (!colonyInvasion && hostile(f) && l.known
            ? f.arrival <= r.time
              ? " · Combat"
              : " · En mer"
            : "") +
          "</p>";
        if (activeAppui) appuiVoyages += voyage;
        else html += voyage;
        if (colonyInvasion && f.sovereignty !== undefined)
          html += '<p class="voyage">Charte d’indépendance · ' +
            gods[f.sovereignty] + ' · en attente du verdict</p>';
        if (hostile(f) && l.known) {
          const { force, projectedForce, guard, protectedUntilEnd, repelled } =
            (f === battle && outlook) || resistance(l, r, f);
          const favorable = f.god === 0 ? !repelled : repelled;
          const phase =
            r.time < f.arrival
              ? "Traversée"
              : f.end - r.time > 50
                ? "Débarquement"
                : "Dernier élan";
          html +=
            '<div class="phase"><strong>' +
            phase +
            '</strong><progress max="' +
            (f.end - f.start) +
            '" value="' +
            (r.time - f.start) +
            '"></progress></div>';
          if (f.intervention)
            html +=
              '<p class="stores">' +
              (f.intervention === "grace"
                ? "Grâce active · +7"
                : "Élan final · +18") +
              "</p>";
          else if (
            !protectedUntilEnd &&
            !(colonyInvasion && advice) &&
            (mine || f.god === 0)
          )
            html +=
              '<p class="income">Un seul choix · Grâce ou Élan dans les 5 dernières secondes.</p>';

          const pendingAppui = f === battle && projectedForce > force;
          const forceLine =
            '<p class="' +
            (favorable ? "safe" : "danger") +
            '">' +
            (protectedUntilEnd
              ? "Bouclier actif"
              : pendingAppui
                ? "Force actuelle"
                : repelled
                  ? "Défense favorite"
                  : colonyInvasion
                    ? "Raid favori"
                    : "Avantage offensif") +
            " · " +
            force +
            " contre " +
            guard +
            "</p>";
          if (colonyInvasion) {
            colonyBrief = forceLine;
            if (charterOption && keepOption)
              colonyBrief +=
                '<div class="practice-choices" role="group" aria-label="Après les renforts">' +
                orderButton({ ...keepOption, title: "Garder l’île", detail: "" }) +
                orderButton({ ...charterOption, title: "En faire une alliée", detail: "" }) +
                "</div>";
            else if (advice)
              colonyBrief +=
                '<div class="defense-advice"><p class="income">' +
                advice.text +
                "</p>" +
                (advisedAction ? orderButton(advisedAction) : "") +
                "</div>";
          } else if (f === battle && appui.length) {
            appuiForecast = forceLine;
            if (pendingAppui) {
              const oneComing =
                appui.filter((ship) => ship.arrival > r.time).length === 1;
              appuiForecast +=
                '<p class="income support-forecast">' +
                projectedForce +
                (oneComing
                  ? " si le renfort arrive"
                  : " si les renforts arrivent") +
                "</p>";
            }
          } else html += forceLine;
        }
      }
      const priorityNote = !battle && firstLandingPriorityText(s, l.id);
      const priorityBadge = !zoom && priorityNote && priority?.land.id === l.id;
      const landHeading = priorityBadge
        ? '<div class="foundation-heading">' +
          heading +
          '<span title="' +
          priorityNote +
          '">Priorité · ' +
          priorityTime +
          "</span></div>"
        : heading;
      const visit =
        !zoom && !battle && l.known && l.id > 0 && l.owner >= 0 && l.pop > 0;
      const zoomButton = l.known
        ? '<button data-action="zoom">' +
          (battle
            ? zoom
              ? "‹ Carte"
              : "Observer"
            : zoom
              ? "‹ Carte de l’archipel"
              : visit
                ? "Visiter l’île"
                : "Vue rapprochée") +
          "</button>"
        : "";
      const concession = l.known ? comptoirReadout(r, l.id) : undefined;
      const charterEntry = !battle && !zoom && s.level === 4 && !concession
        ? actions.find((a) => a.id === "comptoir" &&
            (!a.reason || a.reason.startsWith("Manque de ")))
        : undefined;
      const charterExit = !battle && !zoom
        ? actions.find((a) => a.id === "ferme-comptoir" && !a.reason)
        : undefined;
      const terrace = !battle && cinderField(l);
      const rain = zoom ? actions.find((a) => a.id === "cinder-rain") : undefined;
      const fieldBrief = terrace && (zoom || terrace.ash)
        ? '<div role="region" aria-labelledby="cinder-field-title" class="cinder-field" data-cindre data-state="' +
          (terrace.ash ? "covered" : terrace.built < 1 ? "building" : "harvest") +
          '"><div class="cinder-field-lead"><div><h3 id="cinder-field-title">' +
          (terrace.ash ? "Champ enfoui" : terrace.built < 1 ? "Champ en chantier" : "Champ actif") +
          '</h3>' + (rain ? '<small class="cinder-field-intent">Récoltes locales</small>' : '') + "</div>" +
          (rain ? orderButton(rain) : "") + "</div><p>" +
          (terrace.ash
            ? zoom
              ? "Une pluie ciblée retire la cendre. Les habitants reconstruiront le champ et reprendront les récoltes."
              : "La cendre recouvre encore la terrasse. Visite l’île pour l’examiner."
            : terrace.built < 1
              ? "Les habitants reconstruisent le champ."
              : "La terrasse produit de nouveau. La récolte reste sur l’île.") +
          "</p></div>"
        : "";
      html =
        (visit
          ? '<div class="visit-heading' + (terrace ? ' cinder-visit-heading' : '') + '">' + heading + zoomButton + "</div>"
          : landHeading) +
        (firstFounding ? firstShoreIdentity + orderButton(firstFounding) + zoomButton : "") +
        (concession ? '<p class="income" data-action="comptoir-status" data-comptoir-status>' + concession + "</p>" : "") +
        (charterEntry ? orderButton({ ...charterEntry, title: "Voir le contrat", detail: undefined }) : "") +
        (charterExit ? orderButton({ ...charterExit, title: "Fermer le comptoir" }) : "") +
        fieldBrief +
        colonyBrief +
        html;
      // Keep the paid founding choice above observation on short touch panels.
      const settle =
        !battle && !zoom && !firstFounding
          ? actions.find((a) => a.id === "settle" && !a.reason)
          : undefined;
      if (settle) {
        html += canWaitAtDeparture()
          ? '<div class="practice-choices">' + orderButton(settle) +
            '<button data-action="wait-at-departure">Garder les colons<small>Reprendre le temps</small></button></div>'
          : orderButton(settle);
      }
      if (priorityNote && !priorityBadge)
        html += '<p class="income">' + priorityNote + "</p>";
      if (
        !battle &&
        !zoom &&
        s.level === 3 &&
        l.id &&
        l.known &&
        l.owner > 0 &&
        r.landingPriority === undefined &&
        r.lands.filter((port) => port.known).length > 4 &&
        !voyages.some((f) => f.mission === "explore") &&
        explorationTarget()
      ) {
        // Invite another chart choice, without exposing its owner or launching it.
        html +=
          '<button data-action="suggest-exploration">Reconnaître une autre terre</button>';
      }
      if (!zoom && !visit && !firstFounding)
        html = battle ? zoomButton + html : html + zoomButton;
      const census =
        !battle && l.known && l.owner >= 0 && zoom
          ? '<button data-action="census">Voir les habitants</button>'
          : "";
      const nearReturn = census && l.id > 0 && l.pop > 0;
      if (!nearReturn) html += census;
      if (battle) {
        const priority = [
          "grace",
          "surge",
          "defend",
          "shield",
          "recall",
          "avatar",
          "twister",
          "build",
        ];
        const score = (id: string) =>
          priority.includes(id) ? priority.indexOf(id) : 10;
        actions.sort((a, b) => score(a.id) - score(b.id));
      }
      const support = actions.filter(
        (a) =>
          a.id.startsWith("reinforce-") &&
          !appui.some((f) => a.id === "reinforce-" + f.detachment?.home),
      );
      const hasSupport = support.length > 0 || appui.length > 0;
      if (hasSupport)
        html =
          '<div class="appui-header' +
          (support.length === 1 ? " appui-only" : "") +
          '"><h3>Appui naval</h3>' +
          (zoom ? zoomButton : "") +
          "</div>" +
          support.map(orderButton).join("") +
          appuiForecast +
          appuiVoyages +
          '<p class="income">Pacte rompu ou port perdu : le renfort se replie.</p>' +
          html;
      for (const a of actions) {
        if (
          a.id.startsWith("reinforce-") ||
          a.id === "comptoir" ||
          a.id === "ferme-comptoir" ||
          a.id === "cinder-rain" ||
          a === advisedAction ||
          a === charterOption ||
          a === keepOption ||
          a === firstFounding ||
          a === settle
        )
          continue;
        if (a.id === "route" && !a.reason) {
          const opening = routeOpeningRisk(r, l, battle);
          if (opening)
            html +=
              '<p class="income" data-route-opening>' +
              "Caisse : " +
              opening.cargo +
              (opening.atRisk ? " · Route exposée au raid." : ".") +
              "</p>";
        }
        html += orderButton(a);
      }
      // The island pins are hidden in close-up; expose the return before details.
      if (zoom && !hasSupport)
        html =
          (nearReturn
            ? '<div class="visit-controls">' + zoomButton + census + "</div>"
            : zoomButton) + html;
    }
    if (controls.leavePractice)
      html = '<div class="practice-banner">Autre histoire · non sauvegardée</div>' + html;
    if (html !== last) {
      const panelView = selected + ":" + tab + ":" + zoom;
      const focused = document.activeElement;
      const action =
        panelView === lastPanelView &&
        focused instanceof HTMLButtonElement &&
        panel.contains(focused)
          ? focused.dataset.action
          : undefined;
      const top =
        panel.querySelector(".safe,.danger") &&
        !html.includes('class="safe"') &&
        !html.includes('class="danger"')
          ? 0
          : panel.scrollTop;
      const fresh = document.createElement("template");
      fresh.innerHTML = html;
      const nodes = Array.from(fresh.content.children);
      nodes.forEach((node, i) => {
        const old = panel.children[i];
        if (!old) panel.append(node);
        else if (
          old.tagName !== node.tagName ||
          old.getAttribute("data-action") !== node.getAttribute("data-action") ||
          ((old.hasAttribute("data-cindre") || node.hasAttribute("data-cindre")) &&
            old.getAttribute("data-state") !== node.getAttribute("data-state"))
        )
          old.replaceWith(node);
        else if (!old.isEqualNode(node)) {
          if (
            old instanceof HTMLButtonElement &&
            node instanceof HTMLButtonElement
          )
            old.disabled = node.disabled;
          old.className = node.className;
          old.setAttribute("style", node.getAttribute("style") ?? "");
          // A layout-only change must not recreate a focused nested control.
          if (old.innerHTML !== node.innerHTML) old.innerHTML = node.innerHTML;
        }
      });
      while (panel.children.length > nodes.length)
        panel.lastElementChild!.remove();
      panel.scrollTop = top;
      // A voyage or shortage can move an unchanged action while time is running.
      // Never pass keyboard focus to a command on a different island or view.
      if (action && document.activeElement === document.body) {
        const same = Array.from(
          panel.querySelectorAll<HTMLButtonElement>(
            "button[data-action]:enabled",
          ),
        ).find((button) => button.dataset.action === action);
        same?.focus({ preventScroll: true });
        if (same?.matches(":focus-visible"))
          same.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      lastPanelView = panelView;
      last = html;
    }
  }
  function render(dt: number, stopped: boolean) {
    const r = s.realm!;
    if (performance.now() > alertTime) $("notice").hidden = true;
    const rect = waters.getBoundingClientRect();
    if (stopped && !zoom) {
      // The sea clock and world are frozen. Keep the HUD's wall-clock
      // notice expiry above, and redraw when its projection can change.
      const layout = [
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        innerWidth,
        innerHeight,
        devicePixelRatio,
        game.renderer.domElement.width,
        game.renderer.domElement.height,
      ].join("/");
      if (frozenLayout === layout) return;
      frozenLayout = layout;
    } else invalidateMap();
    map!.render(r, selected, zoom, rect, dt);
    if (!zoom)
      for (const l of r.lands) {
        const [x, y] = map!.project(l);
        const b = tags[l.id];
        b.style.left = x + "px";
        b.style.top = y + "px";
      }
  }
  return {
    active,
    open,
    render,
    update,
    receiveBattleOutcome,
    receiveTrade,
    receiveDiscovery,
  };
}
