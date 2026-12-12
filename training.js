"use strict";

const Training = (() => {
  const drills = typeof module === "undefined" ? TargetDrills : require("./target-drills.js");
  const x01 = typeof module === "undefined" ? Solo501 : require("./solo501.js");
  const doubles = [20, 16, 12, 10, 8, 4];
  const levels = {
    start: { label: "Start", bingo: [20, 16, 8], rescue: [16, 20, 8], sprint: [32, 40], scoreblokken: [20, 19, 18], scorewissel: [20, 19, 18], scoreladder: [30, 45, 60, 75] },
    groei: { label: "Groei", bingo: [20, 16, 12, 8], rescue: [12, 18, 10], sprint: [24, 36, 40], scoreblokken: [20, 19, 17], scorewissel: [20, 19, 17], scoreladder: [45, 60, 80, 100] },
    uitdaging: { label: "Uitdaging", bingo: doubles, rescue: [25, 35, 15], sprint: [41, 48, 52], scoreblokken: [20, 19, 18], scorewissel: [20, 19, 18], scoreladder: [60, 85, 105, 125] },
  };
  const switchPairs = {
    start: [[20, 16], [16, 8], [8, 20]],
    groei: [[20, 12], [18, 8], [10, 16]],
    uitdaging: [[1, 18], [7, 16], [11, 4], [15, 10], [3, 20]],
  };
  const legTargets = {
    start: [20, 16, 8, 20, 16, 8, 16, 20, 8, 16],
    groei: [20, 12, 16, 18, 8, 10, 12, 18, 16, 20],
    uitdaging: [16, 13, 20, 9, 25, 6, 18, 14, 11, 8],
  };
  const legBudgets = {
    start: [3],
    groei: [3, 2],
    uitdaging: [2, 1],
  };
  const doubleLabel = (target) => target === 25 ? "Bull" : `D${target}`;
  const scenarios = {
    16: [32, 16, "D8"], 20: [40, 20, "D10"], 8: [16, 8, "D4"],
    12: [24, 12, "D6"], 18: [36, 18, "D9"], 10: [20, 10, "D5"],
    25: [32, 7, "S9, D8"], 35: [40, 5, "S3, D16"], 15: [24, 9, "S7, D4"],
  };
  const finishes = {
    32: "D16", 40: "D20", 24: "D12", 36: "D18",
    41: "S9, D16", 48: "S16, D16", 52: "S12, D20",
  };
  const modes = {
    bingo: {
      title: "Dubbelbingo",
      category: "Spel",
      description: "Streep de doubles op je kaart af.",
      goal: "Maak je bingokaart leeg in zes beurten van drie darts. Kies bij een nieuwe beurt of na een rake dart een open double.",
      meta: "Max. 18 darts",
    },
    rescue: {
      title: "Red je finish",
      category: "Training",
      description: "Gooi uit met twee darts na een misser.",
      goal: "Je denkbeeldige eerste dart zit al in een verkeerd vak. Gooi de resterende score uit met maximaal twee echte darts. Elke checkout levert één punt op.",
      meta: "6 situaties",
    },
    revanche: {
      title: "TDF 27 · De revanche", category: "Spel", meta: "63 darts + revanches",
      description: "Van D1 tot de bull met 27 punten. Bewaar je je revanche voor de dure doubles?",
      goal: "Gooi drie darts per dubbel van D1 tot D20 en daarna op de rode bull (50). Start met 27 punten. Elke treffer levert de waarde van de dubbel op. Alles mis? Die waarde gaat er één keer af. Zet een revanche in en gooi drie extra darts. Eén of meer treffers herstellen de aftrek alleen in je TDF-score. Bij nul of lager speel je gewoon door.",
    },
    procheckout: {
      title: "Pro Checkout", category: "Training", meta: "Vrij trainen · timer van 20 min",
      description: "Begin op 40 en laat je volgende checkout afhangen van je vorige poging.",
      goal: "Start op 40 en gooi telkens uit met maximaal drie darts. Bij een geslaagde checkout komt er 5 bij. Bij een gemiste checkout gaat er 1 af. Gebruik eventueel de timer van 20 minuten en kies zelf wanneer je opslaat.",
    },
    sprint: {
      title: "Pro Checkout Sprint",
      category: "Training",
      description: "Haal je doelscore in tien checkouts.",
      goal: "Start op 40 punten en speel tien checkouts met maximaal drie darts per poging. Je krijgt +5 bij een checkout en −1 bij een misser. Je doel is 54 punten.",
      meta: "10 pogingen",
    },
    wissel: {
      title: "Dubbelwissel",
      category: "Training",
      description: "Vergelijk mikken in blokken met wisselen na elke dart.",
      goal: "Gooi 18 darts per onderdeel op twee doubles. In blokken gooi je eerst negen darts op de ene en dan negen op de andere. Bij wisselen verander je van doel na elke dart. Rond beide onderdelen af om je percentages te vergelijken.",
      meta: "36 darts",
    },
    leg: {
      title: "Steel de Leg",
      category: "Spel",
      description: "Win de leg met je laatste kans op de double.",
      goal: "Speel tien legs tegen een gesimuleerde tegenstander. Je krijgt één, twee of drie darts op de getoonde double. Raak je die, dan win je de leg meteen. Zijn je darts op, dan wint je tegenstander.",
      meta: "10 legs",
    },
    groepering: {
      title: "Groepering op 20", category: "Training",
      description: "Leer je eerste rake dart te volgen met de volgende twee.",
      goal: "Gooi tien beurten op dezelfde 20. Mik op het grote singlevak op Start, het singlevak of de triple op Groei, en uitsluitend op T20 op Uitdaging. Een groep telt als alle drie de darts in hetzelfde toegestane segment landen. Kies op Groei vóór elke beurt tussen het grote singlevak en T20. Registreer een kleine S20 als misser voor de groepering via de aparte knop.",
      meta: "10 beurten",
    },
    blokkade: {
      title: "Blokkade", category: "Training",
      description: "Oefen je wissel als de 20 na dart één geblokkeerd is.",
      goal: "Gooi je eerste dart van elke beurt op 20. De app geeft daarna aan of je op 20 blijft of naar 19 of 18 wisselt. Je wisselt ook als je eerste dart mis was. Vergelijk de werkelijke punten van dart twee en drie met en zonder wissel.",
      meta: "12 beurten",
    },
    scorerace: {
      title: "Scorerace", category: "Spel",
      description: "Versla een tegenstander op totaalscore over tien beurten.",
      goal: "Gooi tien beurten van drie darts en voer telkens je beurtscore in. Je tegenstander gooit na jouw beurt. Alle segmenten tellen. De hoogste totaalscore wint. Bij een gelijke score eindigt de race in gelijkspel.",
      meta: "10 beurten",
    },
    burenlek: {
      title: "Burenlek", category: "Training", meta: "36 darts",
      description: "Ontdek naar welk buurvak je vaak afwijkt.",
      goal: "Gooi drie darts per beurt op het getoonde nummer. Noteer alle segmenten. Je eindrapport laat per doel zien hoe vaak je op het doel, in elk direct buurvak of elders landde. Op Uitdaging mik je op de triple.",
    },
    honderd20: {
      title: "100 darts op 20", category: "Training", meta: "100 darts",
      description: "Meet hoe vaak je single, dubbel en triple 20 raakt.",
      goal: "Gooi 100 pijlen op het 20-vak. Registreer elke pijl als S20, D20, T20 of Mis. Beide singlevakken tellen als S20. Het aantal op 20 omvat singles, dubbels en triples. Je niveau heeft ook een minimum voor T20.",
    },
    scoringsvloer: {
      title: "Scoringsvloer", category: "Training", meta: "12 beurten",
      description: "Trek je zwakste beurten omhoog.",
      goal: "Gooi twaalf vrije scoringsbeurten. Kies zelf je doel. Voer na elke beurt je totaalscore in. Je scoringsvloer is het gemiddelde van je vier laagste beurten. Je ziet ook hoe vaak je onder de vloerdoelscore van jouw niveau bleef.",
    },
    scorecontract: {
      title: "Scorecontract", category: "Spel", meta: "10 beurten",
      description: "Kies vóór je gooit hoeveel punten je durft te beloven.",
      goal: "Kies voor elke beurt één van drie contracten. Haal je het gekozen doel in drie darts, dan verdien je 1, 3 of 5 spelpunten. Bij een misser krijg je voor die beurt 0. Na tien beurten telt alleen het totaal aan spelpunten voor je eindstand.",
    },
    koudedoubles: {
      title: "Koude doubles", category: "Training", meta: "18 eerste darts",
      description: "Oefen je eerste dart op een double zonder een vorige pijl als richtpunt.",
      goal: "Gooi één dart per getoonde double. Haal die dart meteen uit het bord, stap weg en neem je wedstrijdroutine opnieuw op voor het volgende doel. Zo meet je achttien afzonderlijke eerste darts.",
    },
    scoreblokken: {
      title: "Scoreblokken", category: "Training",
      description: "Train drie scoringsvakken en ontdek waar je de meeste punten laat liggen.",
      goal: "Gooi per doel vier beurten van drie darts. Op Start telt elk segment van het getoonde nummer als doelraak. Op Groei oefen je twee darts op het grote singlevak en één op de triple. Op Uitdaging mik je elke dart op de triple. Alle darts tellen mee voor je werkelijke score.",
      meta: "12 beurten",
    },
    scorewissel: {
      title: "Scorewissel", category: "Training",
      description: "Schakel na elke beurt naar een ander nummer.",
      goal: "Gooi twaalf beurten van drie darts. De app wisselt tussen drie doelen na elke beurt. Op Start telt elk segment van het nummer, op Groei mik je twee keer op single en dan op triple, op Uitdaging mik je op triple. Alle darts tellen mee voor je score.",
      meta: "12 beurten",
    },
    scoreladder: {
      title: "Scoreladder", category: "Spel",
      description: "Klim in tien beurten naar de hoogste trede.",
      goal: "Haal je de doelscore binnen drie darts, dan ga je een trede hoger. Mis je het doel, dan zak je één trede. Op de hoogste trede kun je opnieuw punten scoren. Elke gehaalde beurt telt als één succes, ook op de hoogste trede.",
      meta: "10 beurten",
    },
    test: {
      title: "Instaptest",
      goal: "Gooi zes darts per double, in twee beurten van drie. Registreer elke dart, ook als je het doel eerder al raakte.",
    },
  };
  Object.assign(modes, drills.definitions, { [x01.mode]:x01.definition });
  const isMode = (mode) => Object.hasOwn(modes, mode);
  const isLevel = (level) => Object.hasOwn(levels, level);
  const recommend = (hits) => hits >= 12 ? "uitdaging" : hits >= 6 ? "groei" : "start";
  const twentyGoals = { start: { hits: 40, triples: 4 }, groei: { hits: 50, triples: 7 }, uitdaging: { hits: 60, triples: 10 } };
  const twentySegments = { S20: "Single 20", D20: "Dubbel 20", T20: "Triple 20", "0": "Mis" };
  const totalFor = (mode) => ({ revanche: 63, test: 36, honderd20: 100, bingo: 18, rescue: 6, sprint: 10, wissel: 36, leg: 10, scoreblokken: 12, scorewissel: 12, scoreladder: 10, groepering: 10, blokkade: 12, scorerace: 10, burenlek: 12, scoringsvloer: 12, scorecontract: 10, koudedoubles: 18 })[mode];
  const isCheckout = (mode) => mode === "rescue" || mode === "sprint" || mode === "procheckout";
  const isScoring = mode => mode === "scoreblokken" || mode === "scorewissel" || mode === "scoreladder" || ["groepering", "blokkade", "scorerace", "burenlek", "scoringsvloer", "scorecontract", "honderd20"].includes(mode);
  const dartLimit = (mode) => mode === "rescue" ? 2 : 3;
  const boardNumbers = Array.from({ length: 20 }, (_, index) => index + 1);
  const dartScores = { "0": 0, "25": 25, Bull: 50 };
  for (const [prefix, multiplier] of [["S", 1], ["D", 2], ["T", 3]]) {
    for (const number of boardNumbers) dartScores[prefix + number] = number * multiplier;
  }

  function start(mode, level, id, completed = 0) {
    const session = { id, mode, level: mode === "test" ? null : level, attempts: [], selection: null };
    if (mode === "wissel") {
      const pairs = switchPairs[level];
      session.pair = pairs[completed % pairs.length];
      session.switchFirst = completed % 2 === 1;
    }
    return session;
  }

  function switchPhase(session, index) {
    return (index < 18) === session.switchFirst ? "wisselen" : "blokken";
  }

  function inspectLeg({ level, attempts }, info) {
    const budgets = legBudgets[level];
    const budgetStats = Object.fromEntries(budgets.map(budget => [budget, { legs: 0, wins: 0, darts: 0 }]));
    let legs = 0;
    let used = 0;
    let lastWinner = null;
    for (const dart of attempts) {
      const budget = budgets[legs % budgets.length];
      const row = budgetStats[budget];
      row.darts++;
      used++;
      if (dart.hit || used === budget) {
        row.legs++;
        row.wins += Number(dart.hit);
        lastWinner = dart.hit ? "Jij" : "Tegenstander";
        legs++;
        used = 0;
      }
    }
    const budget = budgets[legs % budgets.length];
    return { ...info, done: legs >= info.max, legs, budget, left: budget - used,
      target: legTargets[level][legs], budgetStats, lastWinner };
  }

  function tally(attempts) {
    const targets = {};
    let count = 0;
    let hits = 0;
    for (const attempt of attempts) {
      const row = targets[attempt.target] ??= { attempts: 0, hits: 0 };
      const shots = attempt.shots ?? 1;
      const made = attempt.hits ?? Number(attempt.hit);
      row.attempts += shots;
      row.hits += made;
      count += shots;
      hits += made;
    }
    return { count, hits, targets };
  }

  const proDuration = 20 * 60 * 1000;
  function proRemaining(session, now = Date.now()) {
    const { remaining = proDuration, deadline } = session.timer ?? {};
    return Math.max(0, deadline == null ? remaining : deadline - now);
  }

  function changeProTimer(session, action, now = Date.now()) {
    if (session.mode !== "procheckout" || session.finished) return session;
    const remaining = proRemaining(session, now);
    if (action === "reset" && session.timer) return { ...session, timer: null };
    if (action === "pause" && session.timer?.deadline != null) return { ...session, timer: { remaining } };
    if (action === "start" && remaining > 0 && session.timer?.deadline == null) {
      return { ...session, timer: { deadline: now + remaining } };
    }
    return session;
  }

  function finishProCheckout(session) {
    if (session.mode !== "procheckout" || session.finished || !session.attempts.length) return session;
    return { ...session, finished: true, pending: [] };
  }

  const preferredDoubles = [20, 16, 18, 14, 12, 10, 8, 6, 4, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1];
  const checkoutEnds = [...preferredDoubles.map(n => "D" + n), "Bull"];
  const reverseNumbers = [...boardNumbers].reverse();
  const trebleSetups = reverseNumbers.map(n => "T" + n);
  const checkoutSetups = [...trebleSetups, "Bull", "25", ...reverseNumbers.map(n => "S" + n), ...reverseNumbers.map(n => "D" + n)];
  const routeCache = new Map();

  function proRoute(score) {
    if (score < 2 || score > 170) return [];
    if (routeCache.has(score)) return routeCache.get(score);
    let route = [];
    const direct = checkoutEnds.find(finish => dartScores[finish] === score);
    if (direct) route = [direct];
    if (!route.length) {
      for (const finish of checkoutEnds) {
        const setup = checkoutSetups.find(dart => dartScores[dart] === score - dartScores[finish]);
        if (setup) { route = [setup, finish]; break; }
      }
    }
    if (!route.length) {
      for (const setups of [trebleSetups, checkoutSetups]) {
        for (const finish of checkoutEnds) {
          const needed = score - dartScores[finish];
          for (const first of setups) {
            const second = setups.find(dart => dartScores[dart] === needed - dartScores[first]);
            if (second) { route = [first, second, finish]; break; }
          }
          if (route.length) break;
        }
        if (route.length) break;
      }
    }
    routeCache.set(score, route);
    return route;
  }

  const pointsFor = darts => darts.reduce((points, dart) => points + (dart === "Kleine S20" ? 20 : dartScores[dart]), 0);

  const rivalVisits = {
    start: [26, 45, 41, 60, 22, 45, 57, 30, 59, 41],
    groei: [45, 60, 81, 58, 26, 100, 60, 45, 85, 60],
    uitdaging: [60, 100, 83, 140, 45, 95, 100, 60, 121, 100],
  };
  const legalVisitScores = new Set();
  const values = [...new Set(Object.values(dartScores))];
  for (const first of values) for (const second of values) for (const third of values) {
    legalVisitScores.add(first + second + third);
  }

  const scoringLevels = {
    start: { floor: 35, contracts: [30, 50, 70], neighbors: [20, 19], cold: [20, 16, 8] },
    groei: { floor: 55, contracts: [45, 70, 95], neighbors: [20, 19, 18], cold: [20, 8, 18, 16, 10, 12] },
    uitdaging: { floor: 75, contracts: [60, 95, 125], neighbors: [20, 19, 18], cold: [25, 7, 16, 3, 20, 11] },
  };
  const boardOrder = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
  const adjacent = Object.fromEntries(boardOrder.map((number, index) => [
    number, [boardOrder[(index + 19) % 20], boardOrder[(index + 1) % 20]]
  ]));
  const isVisitScore = mode => ["scorerace", "scoringsvloer", "scorecontract"].includes(mode);

  const isLegalVisitScore = score => legalVisitScores.has(score);

  function enterVisitScore(session, score) {
    if (!isVisitScore(session.mode) || !isLegalVisitScore(score)) return session;
    const info = inspectScoring(session);
    if (info.done) return session;
    if (session.mode === "scoringsvloer") return append(session, { target: info.target, points: score, hit: score >= info.target });
    if (session.mode === "scorecontract") {
      const index = info.contracts.indexOf(session.selection);
      if (index < 0) return session;
      const hit = score >= session.selection;
      return append(session, { target: session.selection, points: score, hit, earned: hit ? [1, 3, 5][index] : 0 });
    }
    return append(session, { points: score, rival: rivalVisits[session.level][info.count] });
  }

  function inspectScoring(session) {
    const { mode, level, attempts } = session;
    const max = totalFor(mode);
    if (mode === "honderd20") {
      const segments = { S20: 0, D20: 0, T20: 0, "0": 0 };
      for (const { dart } of attempts) segments[dart]++;
      const hits = attempts.length - segments["0"];
      const goal = twentyGoals[level];
      return { count: attempts.length, max, segments, hits, goal, done: attempts.length >= max,
        goalMet: hits >= goal.hits && segments.T20 >= goal.triples };
    }
    const pending = session.pending ?? [];
    const count = attempts.length;
    const score = attempts.reduce((points, visit) => points + visit.points, 0);
    const visitPoints = pointsFor(pending);
    const info = { count, max, pending, limit: 3, score, visitPoints, done: count >= max };
    if (mode === "burenlek") {
      const targets = scoringLevels[level].neighbors;
      const target = targets[Math.floor(count / (max / targets.length))];
      return { ...info, target, neighbors: adjacent[target] };
    }
    if (mode === "scoringsvloer") return { ...info, target: scoringLevels[level].floor };
    if (mode === "scorecontract") return { ...info, contracts: scoringLevels[level].contracts,
      earned: attempts.reduce((sum, visit) => sum + visit.earned, 0) };
    if (mode === "groepering") return { ...info, target: 20, groups: attempts.filter(visit => visit.grouped).length };
    if (mode === "blokkade") {
      const switchTarget = count % 2 ? (level === "uitdaging" && count % 4 === 3 ? 18 : 19) : 20;
      return { ...info, target: pending.length ? switchTarget : 20, switched: switchTarget !== 20 };
    }
    if (mode === "scorerace") return { ...info, rival: attempts.reduce((sum, visit) => sum + visit.rival, 0) };
    const goals = levels[level][mode];
    let target, step, segment;
    if (mode !== "scoreladder") {
      target = goals[mode === "scorewissel" ? count % goals.length : Math.floor(count / 4)];
      if (level === "uitdaging" || (level === "groei" && pending.length === 2)) segment = "T";
      else if (level === "groei") segment = "S";
    } else {
      step = 0;
      for (const visit of attempts) {
        step = Math.max(0, Math.min(goals.length - 1, step + (visit.hit ? 1 : -1)));
      }
      target = goals[step];
    }
    return { count, max, pending, limit: 3, score, visitPoints, target, step, segment, done: count >= max };
  }

  const tokens = { start: 3, groei: 2, uitdaging: 1 };

  // Replay decisions as well as throws so undo and resume work even on the final bull.
  function inspect27(session) {
    let count = 0, hits = 0, regular = 27, recovered = 0, firstBust = null;
    let left = tokens[session.level], phase = "normal", bonusHits = 0, bonusDarts = 0;
    const targetStats = {};
    for (const a of session.attempts) {
      if (a.action === "retry") {
        left--;
        phase = "bonus";
      } else if (a.action === "skip") {
        phase = "normal";
      } else if (phase === "bonus") {
        bonusDarts += 3;
        bonusHits += a.hits;
        if (a.hits) recovered += a.target * 2;
        phase = "normal";
      } else {
        count += 3;
        hits += a.hits;
        targetStats[a.target] = { hits: a.hits, attempts: 3 };
        regular += (a.hits || -1) * a.target * 2;
        if (regular <= 0) firstBust ??= a.target;
        if (!a.hits && left) phase = "choice";
      }
    }
    const index = count / 3 + (phase === "normal" ? 1 : 0);
    return { count, max: 63, hits, regular, recovered, score: regular + recovered, firstBust,
      left, phase, bonusHits, bonusDarts, targetStats, target: index === 21 ? 25 : index,
      done: count === 63 && phase === "normal" };
  }

  function choose27(session, action) {
    if (session.mode !== "revanche" || !["retry", "skip"].includes(action)) return session;
    const info = inspect27(session);
    return info.phase === "choice" ? append(session, { action, target: info.target }) : session;
  }

  function inspect(session) {
    if (session.mode === "revanche") return inspect27(session);
    if (session.mode === x01.mode) return x01.inspect(session);
    if (drills.category(session.mode)) return drills.inspect(session, dartScores);
    if (isScoring(session.mode)) return inspectScoring(session);
    const { mode, level, attempts } = session;
    const { count, hits, targets: targetStats } = tally(attempts);
    const max = totalFor(mode);
    const info = { count, max, hits, targetStats, done: count >= max };
    if (mode === "wissel") {
      const phase = switchPhase(session, count);
      const index = count % 18;
      const target = session.pair[phase === "wisselen" ? index % 2 : Math.floor(index / 9)];
      return { ...info, phase, target };
    }
    if (mode === "koudedoubles") {
      const targets = scoringLevels[level].cold;
      return { ...info, target: targets[count % targets.length] };
    }
    if (mode === "leg") return inspectLeg(session, info);
    if (mode === "test") {
      const breakdown = Object.fromEntries(doubles.map((double) => [double, targetStats[double]?.hits ?? 0]));
      return { ...info, target: doubles[Math.floor(count / 6)], breakdown, recommendation: recommend(hits) };
    }
    if (mode === "bingo") {
      const targets = levels[level].bingo;
      const remaining = targets.filter((target) => !targetStats[target]?.hits);
      const canChoose = count % 3 === 0 || attempts.at(-1)?.hit === true;
      const target = remaining.includes(session.selection) ? session.selection : remaining[0];
      return { ...info, targets, remaining, canChoose, target, done: info.done || remaining.length === 0 };
    }
    if (mode === "procheckout") {
      const score = 40 + hits * 5 - (count - hits);
      const pending = session.pending ?? [];
      const visit = evaluateVisit(score, pending, 3);
      const route = proRoute(visit.remaining);
      return { ...info, target: score, score, pending, limit: 3, visit, route, finish: route.join(" → "),
        highest: attempts.reduce((best, attempt) => attempt.hit ? Math.max(best, attempt.target) : best, 0),
        done: Boolean(session.finished) };
    }
    const scores = levels[level][mode];
    const target = scores[count % scores.length];
    const limit = dartLimit(mode);
    const pending = session.pending ?? [];
    return { ...info, target, limit, pending, visit: evaluateVisit(target, pending, limit),
      scenario: scenarios[target], finish: finishes[target], score: 40 + hits * 5 - (count - hits) };
  }

  function append(session, attempt, selection = null) {
    return { ...session, attempts: [...session.attempts, attempt], selection, pending: [] };
  }

  function mark(session, hit, dartsUsed) {
    if (isScoring(session.mode)) return session;
    const info = inspect(session);
    if (info.done || info.pending?.length) return session;
    if (session.mode === "procheckout" && (!proRemaining(session) ||
      (hit && (!info.route.length || (dartsUsed !== undefined && dartsUsed < info.route.length))))) return session;
    const attempt = { hit, target: info.target };
    if (dartsUsed !== undefined) {
      if (!isCheckout(session.mode) || !hit || !Number.isInteger(dartsUsed) ||
          dartsUsed < 1 || dartsUsed > info.limit || (dartsUsed === 1 && !oneDartFinish(info.target))) return session;
      attempt.dartsUsed = dartsUsed;
    }
    return append(session, attempt, session.mode === "bingo" && !hit ? info.target : null);
  }

  function markVisit(session, hits) {
    const { count, done, target } = inspect(session);
    if (done || !Number.isInteger(hits)) return session;
    if (session.mode === "revanche") {
      const { phase } = inspect27(session);
      return phase === "choice" || hits < 0 || hits > 3 ? session : append(session, { target, hits, phase });
    }
    if (session.mode === "test" && count % 3 === 0 && hits >= 0 && hits <= 3) {
      return append(session, { target, shots: 3, hits });
    }
    if (session.mode === "bingo" && hits === 0) {
      return append(session, { target, shots: 3 - count % 3, hits: 0 }, target);
    }
    return session;
  }

  function oneDartFinish(score) {
    return score === 50 || (score >= 2 && score <= 40 && score % 2 === 0);
  }

  function evaluateVisit(target, darts, limit) {
    let remaining = target;
    for (const dart of darts) {
      remaining -= dartScores[dart];
      if (remaining === 0 && (dart.startsWith("D") || dart === "Bull")) return { remaining, outcome: "finish" };
      if (remaining <= 1) return { remaining: target, outcome: "bust" };
    }
    return { remaining, outcome: darts.length === limit ? "miss" : null };
  }

  function scoreDart(session, dart) {
    if (drills.category(session.mode)) return drills.score(session, dart, dartScores);
    if (session.mode === "honderd20") {
      if (!Object.hasOwn(twentySegments, dart) || session.attempts.length >= totalFor(session.mode)) return session;
      return append(session, { dart });
    }
    if (isVisitScore(session.mode)) return session;
    if ((!isCheckout(session.mode) && !isScoring(session.mode)) || !(Object.hasOwn(dartScores, dart) || (session.mode === "groepering" && dart === "Kleine S20"))) return session;
    const info = inspect(session);
    if (info.done || (session.mode === "procheckout" &&
      (!proRemaining(session) || info.target < 2 || info.target > 170))) return session;
    const darts = [...info.pending, dart];
    if (isScoring(session.mode)) {
      if (darts.length < info.limit) return { ...session, pending: darts };
      const points = pointsFor(darts);
      if (session.mode === "burenlek") {
        const drift = darts.map(value => {
          const number = /^[SDT]/.test(value) ? Number(value.slice(1)) : 0;
          if (number === info.target) return session.level !== "uitdaging" || value.startsWith("T") ? "raak" : "zelfde";
          return info.neighbors.includes(number) ? String(number) : "elders";
        });
        return append(session, { target: info.target, points, darts, shots: 3, hits: drift.filter(value => value === "raak").length, drift });
      }
      if (session.mode === "groepering") {
        const allowed = { start: ["S20"], groei: ["S20", "T20"], uitdaging: ["T20"] }[session.level];
        const hits = darts.filter(value => allowed.includes(value)).length;
        const grouped = hits === 3 && darts.every(value => value === darts[0]);
        return append(session, { target: 20, points, darts, shots: 3, hits, grouped });
      }
      if (session.mode === "blokkade") {
        const segments = session.level === "start" ? ["S", "D", "T"] : ["T"];
        const hits = darts.slice(1).filter(dart => segments.some(prefix => dart === prefix + info.target)).length;
        return append(session, { target: info.target, points, darts, shots: 2, hits, switched: info.switched, lastTwo: pointsFor(darts.slice(1)) });
      }
      if (session.mode === "scoreladder") return append(session, { target: info.target, hit: points >= info.target, points, darts });
      const number = info.target;
      const hits = darts.filter((dart, index) => {
        if (session.level === "start") return ["S", "D", "T"].some(prefix => dart === prefix + number);
        const prefix = session.level === "groei" && index < 2 ? "S" : "T";
        return dart === prefix + number;
      }).length;
      return append(session, { target: number, shots: 3, hits, points, darts });
    }
    const { outcome } = evaluateVisit(info.target, darts, info.limit);
    if (!outcome) return { ...session, pending: darts };
    return append(session, { target: info.target, hit: outcome === "finish", outcome, darts, dartsUsed: darts.length });
  }

  function toggleEntry(session) {
    if (!isCheckout(session.mode) || session.pending?.length || inspect(session).done) return session;
    return { ...session, detailed: !session.detailed };
  }

  function select(session, target) {
    const info = inspect(session);
    if (session.mode === "scorecontract") {
      return info.done || !info.contracts.includes(target) ? session : { ...session, selection: target };
    }
    if (session.mode !== "bingo" || info.done || !info.canChoose || !info.remaining.includes(target)) return session;
    return { ...session, selection: target };
  }

  function undo(session) {
    if (session.mode === x01.mode) return { ...session, attempts:session.attempts.slice(0,-1) };
    if (session.mode === "procheckout" && session.finished) return session;
    if (session.pending?.length) return { ...session, pending: session.pending.slice(0, -1) };
    const last = session.attempts.at(-1);
    if (!last) return session;
    return { ...session, attempts: session.attempts.slice(0, -1), selection: last.target,
      pending: last.darts?.slice(0, -1) ?? [], detailed: last.darts ? true : session.detailed };
  }

  function result(session, date) {
    if (session.mode === x01.mode) return x01.result(session, date);
    const info = inspect(session);
    if (!info.done) return null;
    if (session.mode === "revanche") {
      const { hits, regular, score, firstBust, recovered, bonusHits, bonusDarts, targetStats } = info;
      return { id: session.id, mode: session.mode, level: session.level, date, darts: info.count,
        hits, regular, score, firstBust, recovered, bonusHits, bonusDarts, targetStats };
    }
    if (drills.category(session.mode)) return drills.result(session, info, date);
    if (session.mode === "honderd20") {
      return { id: session.id, mode: session.mode, level: session.level, date, darts: info.count,
        segments: info.segments, hits: info.hits, goalMet: info.goalMet };
    }
    if (isScoring(session.mode)) {
      const { hits, targets } = session.mode === "scorerace" ? { hits: 0, targets: {} } : tally(session.attempts);
      const visits = session.attempts.length;
      const bestVisit = Math.max(...session.attempts.map(visit => visit.points));
      const highestGoal = session.mode === "scoreladder"
        ? Math.max(0, ...session.attempts.filter(visit => visit.hit).map(visit => visit.target)) : undefined;
      const extra = {};
      if (session.mode === "scorecontract") extra.earned = info.earned;
      if (session.mode === "scoringsvloer") {
        const weakest = session.attempts.map(visit => visit.points).sort((a, b) => a - b).slice(0, 4);
        extra.floor = weakest.reduce((sum, score) => sum + score, 0) / weakest.length;
        extra.goal = info.target;
      }
      if (session.mode === "burenlek") {
        extra.drift = {};
        for (const visit of session.attempts) {
          const row = extra.drift[visit.target] ??= {};
          for (const direction of visit.drift) row[direction] = (row[direction] ?? 0) + 1;
        }
      }
      if (session.mode === "groepering") extra.groups = info.groups;
      if (session.mode === "scorerace") extra.rival = info.rival;
      if (session.mode === "blokkade") {
        extra.switchPoints = session.attempts.filter(visit => visit.switched).reduce((sum, visit) => sum + visit.lastTwo, 0);
        extra.stayPoints = session.attempts.filter(visit => !visit.switched).reduce((sum, visit) => sum + visit.lastTwo, 0);
      }
      return { id: session.id, mode: session.mode, level: session.level, date, ...extra,
        score: info.score, visits, bestVisit, hits, targetStats: targets,
        ...(highestGoal === undefined ? {} : { highestGoal }) };
    }
    const record = { id: session.id, mode: session.mode, level: session.level, date, hits: info.hits, targetStats: info.targetStats };
    if (session.mode === "test") return { ...record, breakdown: info.breakdown, recommendation: info.recommendation };
    if (session.mode === "bingo") return { ...record, remaining: info.remaining, darts: info.count, targetCount: info.targets.length };
    if (session.mode === "wissel") {
      const phaseStats = Object.fromEntries(["blokken", "wisselen"].map(phase =>
        [phase, tally(session.attempts.filter((_, index) => switchPhase(session, index) === phase)).targets]));
      return { ...record, phaseStats };
    }
    if (session.mode === "leg") return { ...record, darts: info.count, budgetStats: info.budgetStats };
    const attempts = session.attempts.filter((attempt) => attempt.hit && Number.isInteger(attempt.dartsUsed));
    const checkoutDarts = attempts.reduce((sum, attempt) => sum + attempt.dartsUsed, 0);
    const finishing = { ...record, checkoutDarts, measuredCheckouts: attempts.length };
    if (session.mode === "procheckout") return { ...finishing, score: info.score, visits: info.count, highest: info.highest };
    return session.mode === "sprint" ? { ...finishing, score: info.score } : finishing;
  }

  function readProgress(raw) {
    if (raw === null) return { version: 2, records: [], sessions: {} };
    const stored = JSON.parse(raw);
    if (!Array.isArray(stored?.records)) throw new Error("Ongeldige trainingsopslag");
    if (stored.version === 2 && stored.sessions && typeof stored.sessions === "object" && !Array.isArray(stored.sessions)) return stored;
    if (stored.version !== undefined) throw new Error("Onbekende trainingsopslag");
    const sessions = stored.session && isMode(stored.session.mode) ? { [stored.session.mode]: stored.session } : {};
    return { version: 2, records: stored.records, sessions };
  }

  function saveSession(progress, session, date) {
    const records = progress.records.filter((record) => record.id !== session.id);
    const finished = result(session, date);
    if (finished) records.unshift(session.scheduleLink ? { ...finished, scheduleLink: session.scheduleLink } : finished);
    return { ...progress, sessions: { ...progress.sessions, [session.mode]: session }, records };
  }

  function summarize(records) {
    const targets = {};
    let attempts = 0;
    let hits = 0;
    let measuredCheckouts = 0;
    let checkoutDarts = 0;
    for (const record of records) {
      attempts += record.mode === "procheckout" ? record.visits : (record.darts ?? totalFor(record.mode));
      hits += record.hits;
      measuredCheckouts += record.measuredCheckouts ?? 0;
      checkoutDarts += record.checkoutDarts ?? 0;
      const legacyTest = record.mode === "test" && record.breakdown
        ? Object.fromEntries(doubles.map((target) => [target, { attempts: 6, hits: record.breakdown[target] }])) : {};
      for (const [target, values] of Object.entries(record.targetStats ?? legacyTest)) {
        const total = targets[target] ??= { attempts: 0, hits: 0 };
        total.attempts += values.attempts;
        total.hits += values.hits;
      }
    }
    return { attempts, hits, targets, measuredCheckouts, checkoutDarts };
  }

  return { tokens, choose27, doubles, levels, modes, twentyGoals, twentySegments, boardNumbers, doubleLabel, legBudgets, isMode, isLevel, isCheckout, isScoring, oneDartFinish, enterVisitScore, isVisitScore, isLegalVisitScore, scoringLevels, adjacent,
    proRemaining, changeProTimer, finishProCheckout, recommend, start, inspect, mark, markVisit, scoreDart, toggleEntry, select, undo, result, readProgress, saveSession, summarize };
})();

if (typeof module !== "undefined") module.exports = Training;
