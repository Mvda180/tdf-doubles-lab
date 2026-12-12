"use strict";

const { doubles, levels, modes, doubleLabel, legBudgets, isMode, isLevel, isCheckout, isScoring } = Training;
const home = document.querySelector("#home");
const appMenu = document.querySelector("#app-menu");
const menuToggle = document.querySelector("#app-menu-toggle");

document.addEventListener("click", (event) => {
  if (!appMenu.open) return;
  if (!appMenu.contains(event.target)) {
    if (appMenu.contains(document.activeElement)) menuToggle.focus();
    appMenu.open = false;
    return;
  }
  const link = event.target.closest(".app-menu-links a");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  appMenu.open = false;
  menuToggle.focus();
  if (link.hash === location.hash) {
    event.preventDefault();
    route();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !appMenu.open) return;
  event.preventDefault();
  appMenu.open = false;
  menuToggle.focus();
});
const play = document.querySelector("#play");
const historyPage = document.querySelector("#history");
const trainingsPage = document.querySelector("#trainings-page");
const doublesPage = document.querySelector("#doubles-page");
const scoringPage = document.querySelector("#scoring-page");
const singlesPage = document.querySelector("#singles-page");
const bullPage = document.querySelector("#bull-page");
const personalPage = document.querySelector("#personal-page");
const warmupPage = document.querySelector("#warmup-page");
const warmupView = Warmup.mount(warmupPage);
const pages = new Map([
  ["start", home],
  ["trainingen", trainingsPage],
  ["trainingen/doubles", doublesPage],
  ["trainingen/scorend-vermogen", scoringPage],
  ["trainingen/singles", singlesPage],
  ["trainingen/bull", bullPage],
  [PersonalTraining.path.slice(1), personalPage],
  [Warmup.path.slice(1), warmupPage],
  ["voortgang", historyPage],
]);
const announcements = document.querySelector("#announcements");
const dataNotice = document.querySelector("#data-notice");
const dateFormat = new Intl.DateTimeFormat("nl-BE", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const doublesModes = ["revanche", "procheckout", "bingo", "rescue", "sprint", "wissel", "leg", "koudedoubles"];
const scoringModes = ["honderd20", "groepering", "blokkade", "scorerace", "burenlek", "scoringsvloer", "scorecontract"];
const previousScoringModes = ["scoreblokken", "scorewissel", "scoreladder"];
const percentFormat = new Intl.NumberFormat("nl-BE", { style: "percent", maximumFractionDigits: 1 });
const decimalFormat = new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 });
let data = { ...Training.readProgress(null), personal: PersonalTraining.empty() };
let historyFilter = "all";
let levelFilter = "all";
let multiplier = "S";

let accountStore = null;
let saving = false;
let turn501 = null;
const personalView = PersonalTraining.mount(personalPage, () => data, savePersonal, message => {
  announcements.textContent = message;
}, confirmDiscard);
async function savePersonal(kind, entry, previous, { remove = false } = {}) {
  const store = accountStore;
  if (!store) return false;
  try {
    await store.savePersonal(kind, entry, previous, { remove });
  } catch (error) {
    if (error.message === "conflict") throw error;
    throw Error(remove ? "Verwijderen is mislukt. Controleer je verbinding en probeer opnieuw." :
      "Gegevens konden niet worden bewaard. Controleer je verbinding en probeer opnieuw.");
  }
  if (accountStore !== store) return false;
  const items = data.personal[kind].filter(item => item.id !== entry.id);
  data.personal[kind] = remove ? items : [...items, entry];
  return true;
}
function setAccount(store, progress) {
  if (accountStore !== store) {
    personalView.clear();
    warmupView.clear();
  }
  accountStore = store;
  turn501 = null;
  data = progress ?? { ...Training.readProgress(null), personal: PersonalTraining.empty() };
  historyFilter = levelFilter = "all";
  notice("");
  route({ focus: false });
}
window.doublesLab = { setAccount };
function notice(message) {
  dataNotice.hidden = !message;
  dataNotice.textContent = message;
}

async function save(session, { discard = false } = {}) {
  const store = accountStore;
  if (!store || saving) return false;
  saving = true;
  play.inert = true;
  try {
    const previous = data.sessions[session.mode];
    if (discard) {
      await store.discard(session);
      if (accountStore !== store) return false;
      const sessions = { ...data.sessions };
      delete sessions[session.mode];
      data = { ...data, sessions };
    } else {
      const next = Training.saveSession(data, session, new Date().toISOString());
      await store.save(session, previous, next.records.find(r => r.id === session.id));
      if (accountStore !== store) return false;
      data = next;
    }
    notice("");
    return true;
  } catch (error) {
    if (accountStore === store) {
      notice(discard ? "Afbreken is mislukt. Controleer je verbinding en probeer opnieuw." : "Opslaan is mislukt. Controleer je verbinding en probeer opnieuw.");
      if (error.message === "conflict") {
        try {
          const latest = await store.load();
          if (accountStore === store) {
            data = latest;
            route({focus:false});
            notice("Deze training is op een ander toestel gewijzigd. De nieuwste stand is geladen.");
          }
        } catch { notice("De nieuwste stand laden is mislukt. Vernieuw de pagina."); }
      }
    }
    return false;
  } finally {
    saving = false;
    play.inert = false;
  }
}

function lastTest() {
  return data.records.find((record) => record.mode === "test");
}

function sessionInProgress(mode) {
  const session = data.sessions[mode];
  return session && !Training.inspect(session).done;
}

function routeMode() {
  const hash = location.hash.slice(1);
  return hash.startsWith("speel/") ? hash.slice(6).split("?")[0] : "";
}

function trainingLink(mode, scheduleLink) {
  return "#speel/" + mode + (scheduleLink ? TrainingSchedule.query(scheduleLink.planId, scheduleLink.key) : "");
}

function plannedExercise(mode) {
  const slot = TrainingSchedule.resolve(data, location.hash);
  return slot?.block.choice === "tdf:" + mode ? slot : null;
}

function sameSlot(session, slot) {
  return session?.scheduleLink?.planId === slot.link.planId && session.scheduleLink.key === slot.link.key;
}

function scoreText(record) {
  if (record.mode === Solo501.mode) return `${record.legs.length} legs · ${average501(record)} gemiddeld`;
  if (TargetDrills.finishes.has(record.mode)) return `${record.points}/${record.rounds * 2} spelpunten`;
  if (TargetDrills.category(record.mode)) return `${record.hits}/${record.rounds} raak · ${rate(record.hits, record.rounds)}`;
  switch (record.mode) {
    case "wissel": return `${record.hits}/36 doubles`;
    case "leg": return `${record.hits}/10 legs gewonnen`;
    case "test": return `${record.hits}/36 geraakt`;
    case "bingo": return `${record.hits}/${record.targetCount} doubles`;
    case "rescue": return `${record.hits}/6 finishes`;
    case "burenlek": return `${record.hits}/36 op doel`;
    case "honderd20": return `${record.hits}/${record.darts} op 20 · ${record.segments.T20} triples`;
    case "scoringsvloer": return `Vloer ${decimalFormat.format(record.floor)} punten`;
    case "scorecontract": return `${record.earned}/50 spelpunten`;
    case "koudedoubles": return `${record.hits}/18 eerste darts raak`;
    case "groepering": return `${record.groups}/${record.visits} groepen`;
    case "blokkade": return `${decimalFormat.format(record.switchPoints / 6)} gem. met wissel`;
    case "scorerace": return `${record.score}–${record.rival} · ${record.score === record.rival ? "Gelijkspel" : record.score > record.rival ? "Gewonnen" : "Verloren"}`;
    case "scorewissel":
    case "scoreblokken": return `${decimalFormat.format(record.score / record.visits)} gem. per beurt`;
    case "scoreladder": return `${record.hits}/${record.visits} doelen · ${record.highestGoal ? `trede ${record.highestGoal}` : "geen trede gehaald"}`;
    case "revanche": return `${record.score} TDF-punten · ${record.regular} zonder revanche`;
    case "procheckout": return `${record.score} punten · ${record.hits}/${record.visits} checkouts`;
    case "sprint": return `${record.score} punten · ${record.hits}/10 checkouts`;
  }
}

function stat(label, value) {
  return `<div class="stat"><small>${label}</small><strong>${value}</strong></div>`;
}

function activityCards(keys) {
  return keys.map((mode) => {
    const game = modes[mode];
    return `<article class="training-card">
      <span class="card-icon ${mode}" aria-hidden="true"><i></i></span>
      <h3>${game.title}</h3><p>${game.description}</p><p class="meta">${game.category} · ${game.meta}</p>
      <a class="button" href="${trainingLink(mode)}">${sessionInProgress(mode) ? "Speel verder" : mode === "procheckout" ? "Open training" : "Kies niveau"}<span class="visually-hidden"> voor ${game.title}</span></a>
    </article>`;
  }).join("");
}

function renderHome() {
  const test = lastTest();
  const trainings = data.records.filter((record) => record.mode !== "test");
  const testButton = document.querySelector(".hero [data-start]");
  testButton.innerHTML = `${sessionInProgress("test") ? "Ga verder met je test" : "Doe de instaptest"} <span>36 darts</span>`;
  document.querySelector("#overview").innerHTML =
    stat("Voorgesteld doublesniveau", test ? levels[test.recommendation].label : "Nog geen test") +
    stat("Laatste instaptest", test ? `${test.hits} / 36 geraakt` : "—") +
    stat("Afgeronde trainingen", trainings.length);
  document.querySelector("#home-schedule").innerHTML = PersonalTraining.homeSchedule(data);
}

function breakdown(record) {
  return `<ul class="result-breakdown" aria-label="Resultaat per double">${doubles.map((target) =>
    `<li><strong>D${target}</strong><span>${record.breakdown[target]}/6</span></li>`
  ).join("")}</ul>`;
}

function signed(number) {
  return number > 0 ? `+${number}` : String(number).replace("-", "−");
}

function rate(hits, count) {
  return count ? percentFormat.format(hits / count) : "—";
}

function targetDrillDetails(records, mode, label) {
  const rows = {};
  for (const record of records) for (const [key, source] of Object.entries(record.drillRows)) {
    const row = rows[key] ??= { attempts: 0, hits: 0, actual: {} };
    row.attempts += source.attempts;
    row.hits += source.hits;
    for (const [dart, count] of Object.entries(source.actual)) row.actual[dart] = (row.actual[dart] ?? 0) + count;
  }
  const bull = TargetDrills.bullPicker.has(mode);
  const actual = bull || mode === "singleroute";
  const game = TargetDrills.finishes.has(mode);
  const full = records.reduce((total, record) => total + record.full, 0);
  const rounds = records.reduce((total, record) => total + record.rounds, 0);
  const wins = records.reduce((total, record) => total + record.hits, 0);
  let summary = "";
  if (game) summary = `<p>Uitgegooid: ${wins}/${rounds} · ${rate(wins, rounds)}</p>`;
  if (mode === "singleswitch" || mode === "bullwissel") summary = `<p>Volledige reeksen: ${full}/${rounds / 3}</p>`;
  const actualText = (key, counts) => {
    if (bull) return ["25", "Bull", "0"].map(dart => `${TargetDrills.display(dart)}: ${counts[dart] ?? 0}`).join(" · ");
    const neighbors = Training.adjacent[Number(key.slice(1))];
    return Object.entries(counts).filter(([dart]) => dart !== key)
      .sort((left, right) => right[1] - left[1])
      .map(([dart, count]) => `${TargetDrills.display(dart)}: ${count}${/^[SDT]/.test(dart) && neighbors.includes(Number(dart.slice(1))) ? " (buurvak)" : ""}`)
      .join(" · ") || "—";
  };
  return summary + `<div class="stats-table drill-stats"><table aria-label="${label}"><thead><tr>
    <th scope="col">${mode === "singleswitch" ? "Doel of wissel" : game ? "Einddoel" : "Doel"}</th><th scope="col">${game ? "Finishes" : "Raak"}</th>
    ${actual ? '<th scope="col">' + (bull ? "Waar geland" : "Missers") + '</th>' : ""}</tr></thead><tbody>
    ${Object.entries(rows).map(([key, row]) => `<tr><th scope="row">${TargetDrills.display(key)}</th>
      <td>${row.hits}/${row.attempts} · ${rate(row.hits, row.attempts)}</td>
      ${actual ? `<td>${actualText(key, row.actual)}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
}

function twentyBreakdown(segments) {
  return `<ul class="result-breakdown" aria-label="Pijlen per vak">${["S20", "D20", "T20", "0"].map(dart =>
    `<li><strong>${dart === "0" ? "Mis" : dart}</strong><span>${segments[dart]}</span></li>`).join("")}</ul>`;
}

function scoreDetails(records, mode, label) {
  if (!records.length) return "";
  if (mode === Solo501.mode) return stats501(records);
  if (mode === "honderd20") {
    const totals = { S20: 0, D20: 0, T20: 0, "0": 0 };
    let darts = 0;
    let hits = 0;
    let achieved = 0;
    for (const record of records) {
      darts += record.darts;
      hits += record.hits;
      achieved += Number(record.goalMet);
      for (const dart of Object.keys(totals)) totals[dart] += record.segments[dart];
    }
    return `<p>${hits}/${darts} op 20 · ${rate(hits, darts)} · ${achieved}/${records.length} sessies met niveau gehaald</p>`
      + twentyBreakdown(totals);
  }
  if (TargetDrills.category(mode)) return targetDrillDetails(records, mode, label);
  if (isScoring(mode)) {
    const visits = records.reduce((total, record) => total + record.visits, 0);
    const points = records.reduce((total, record) => total + record.score, 0);
    const best = records.reduce((top, record) => Math.max(top, record.bestVisit), 0);
    const hits = records.reduce((total, record) => total + record.hits, 0);
    let specialty;
    if (mode === "burenlek") {
      const totals = {};
      for (const record of records) for (const [target, counts] of Object.entries(record.drift)) {
        const row = totals[target] ??= {};
        for (const [segment, count] of Object.entries(counts)) row[segment] = (row[segment] ?? 0) + count;
      }
      return `<div class="stats-table"><table aria-label="${label}"><thead><tr><th scope="col">Doel</th>
        <th scope="col">Raak</th><th scope="col">Buurvakken</th><th scope="col">Zelfde nummer, buiten triple</th><th scope="col">Elders</th></tr></thead>
        <tbody>${Object.entries(totals).map(([target, row]) => `<tr><th scope="row">${target}</th><td>${row.raak ?? 0}</td>
          <td>${Training.adjacent[target].map(number => `${number}: ${row[number] ?? 0}`).join(" · ")}</td>
          <td>${row.zelfde ?? 0}</td><td>${row.elders ?? 0}</td></tr>`).join("")}</tbody></table></div>`;
    }
    if (mode === "scoringsvloer") {
      const floor = records.reduce((total, record) => total + record.floor, 0) / records.length;
      specialty = `Scoringsvloer: ${decimalFormat.format(floor)} punten · ${visits - hits}/${visits} beurten onder de doelscore van het gekozen niveau`;
    } else if (mode === "scorecontract") {
      const earned = records.reduce((total, record) => total + record.earned, 0);
      specialty = `${earned} spelpunten · ${hits}/${visits} contracten gehaald`;
    } else if (mode === "groepering") {
      const groups = records.reduce((total, record) => total + record.groups, 0);
      specialty = `Volledige groepen: ${groups}/${visits} · ${rate(groups, visits)}`;
    } else if (mode === "blokkade") {
      const switchPoints = records.reduce((total, record) => total + record.switchPoints, 0);
      const stayPoints = records.reduce((total, record) => total + record.stayPoints, 0);
      specialty = `Gemiddelde op dart 2 en 3: ${decimalFormat.format(stayPoints / (visits / 2))} zonder wissel · ${decimalFormat.format(switchPoints / (visits / 2))} met wissel`;
    } else if (mode === "scorerace") {
      const wins = records.filter(record => record.score > record.rival).length;
      const draws = records.filter(record => record.score === record.rival).length;
      specialty = `${wins} gewonnen · ${draws} gelijk · ${records.length - wins - draws} verloren`;
    }
    const metric = specialty ?? (mode !== "scoreladder"
      ? `Doel geraakt met ${hits}/${visits * 3} darts · ${rate(hits, visits * 3)}`
      : `Doelscore gehaald in ${hits}/${visits} beurten · ${rate(hits, visits)}`);
    return `<div class="score-details"><p><strong>${decimalFormat.format(points / visits)}</strong> punten per beurt · Beste beurt <strong>${best}</strong></p><p>${metric}</p></div>`;
  }
  const { hits, attempts, targets, measuredCheckouts, checkoutDarts } = Training.summarize(records);
  if (mode === "wissel") {
    return `<div class="stats-table"><table aria-label="${label}">
      <thead><tr><th scope="col">Double</th><th scope="col">In blokken</th><th scope="col">Na elke dart wisselen</th></tr></thead>
      <tbody>${Object.keys(targets).map(target => {
        const phases = ["blokken", "wisselen"].map(phase => {
          let hits = 0;
          let attempts = 0;
          for (const record of records) {
            const row = record.phaseStats[phase][target];
            hits += row?.hits ?? 0;
            attempts += row?.attempts ?? 0;
          }
          return attempts ? `${hits}/${attempts} · ${rate(hits, attempts)}` : "—";
        });
        return `<tr><th scope="row">${doubleLabel(Number(target))}</th><td>${phases[0]}</td><td>${phases[1]}</td></tr>`;
      }).join("")}</tbody>
    </table></div>`;
  }
  if (mode === "leg") {
    const budgets = {};
    for (const record of records) {
      for (const [budget, stats] of Object.entries(record.budgetStats)) {
        const row = budgets[budget] ??= { wins: 0, legs: 0, darts: 0 };
        row.wins += stats.wins;
        row.legs += stats.legs;
        row.darts += stats.darts;
      }
    }
    return `<div class="stats-table"><table aria-label="${label}">
      <thead><tr><th scope="col">Darts beschikbaar bij de start</th><th scope="col">Legs gewonnen</th><th scope="col">Doubles geraakt</th></tr></thead>
      <tbody>${Object.entries(budgets).map(([budget, row]) => `<tr><th scope="row">${budget}</th>
        <td>${row.wins}/${row.legs} · ${rate(row.wins, row.legs)}</td>
        <td>${row.wins}/${row.darts} · ${rate(row.wins, row.darts)}</td></tr>`).join("")}</tbody>
    </table></div>`;
  }
  const checkout = isCheckout(mode);
  const hasTargets = Object.keys(targets).length > 0;
  return `<div class="score-details">
    <p><strong>${hits}/${attempts} · ${rate(hits, attempts)}</strong> ${checkout ? "checkouts gelukt" : "darts raak"}</p>
    ${mode === "procheckout" ? `<p>Hoogste checkout <strong>${Math.max(...records.map(record => record.highest)) || "—"}</strong></p>` : ""}
    ${measuredCheckouts ? `<p>Gemiddeld <strong>${decimalFormat.format(checkoutDarts / measuredCheckouts)} darts</strong> per geslaagde checkout (${measuredCheckouts} van ${hits} met gekend aantal).</p>` : ""}
    ${hasTargets ? `<div class="stats-table"><table aria-label="${label}"><thead><tr><th scope="col">${checkout ? "Startscore" : "Double"}</th><th scope="col">Raak / pogingen</th><th scope="col">Percentage</th></tr></thead>
      <tbody>${Object.entries(targets).map(([target, count]) => `<tr><th scope="row">${checkout ? target : doubleLabel(Number(target))}</th><td>${count.hits}/${count.attempts}</td><td>${rate(count.hits, count.attempts)}</td></tr>`).join("")}</tbody>
    </table></div>` : ""}
    ${!hasTargets || Object.values(targets).reduce((sum, row) => sum + row.attempts, 0) < attempts
      ? '<p class="hint">Oudere sessies zonder details tellen mee in het totaal.</p>' : ""}
  </div>`;
}

function renderHistory() {
  document.querySelector("#personal-history").innerHTML = PersonalTraining.progressMarkup(data.personal);
  const test = lastTest();
  const previous = data.records.filter((record) => record.mode === "test")[1];
  const records = data.records.filter((record) =>
    (historyFilter === "all" || record.mode === historyFilter) &&
    (levelFilter === "all" || record.level === levelFilter)
  );
  const filteredModes = Object.keys(modes).filter((mode) => records.some((record) => record.mode === mode));
  historyPage.querySelector("#history-content").innerHTML = `
    ${test ? `<section class="panel"><h2>Laatste instaptest</h2>
      <p><strong>${test.hits}/36 geraakt</strong> · Voorgesteld niveau ${levels[test.recommendation].label}</p>
      ${breakdown(test)}
      ${previous ? `<p>Verschil met je vorige test <strong>${signed(test.hits - previous.hits)}</strong> op 36 darts.</p>
        <p class="hint">Per double: ${doubles.map((target) => `D${target} ${signed(test.breakdown[target] - previous.breakdown[target])}`).join(" · ")}</p>` : ""}
      <button class="button" data-start="test">Doe de instaptest opnieuw</button>
    </section>` : ""}
    <section class="panel"><h2>Sessiegeschiedenis</h2>
      ${data.records.length ? `<div class="history-filters">
        <label>Training <select id="history-filter">
          <option value="all">Alle trainingen</option>
          ${Object.entries(modes).map(([mode, game]) => `<option value="${mode}" ${mode === historyFilter ? "selected" : ""}>${game.title}</option>`).join("")}
        </select></label>
        <label>Niveau <select id="level-filter" ${historyFilter === "test" ? "disabled" : ""}>
          <option value="all">Alle niveaus</option>
          ${Object.entries(levels).map(([key, level]) => `<option value="${key}" ${key === levelFilter ? "selected" : ""}>${level.label}</option>`).join("")}
        </select></label>
      </div>
      ${filteredModes.length ? `<div class="history-statistics">${filteredModes.map((mode) => `<details ${historyFilter === mode ? "open" : ""}><summary>Statistieken · ${modes[mode].title}</summary>${scoreDetails(records.filter((record) => record.mode === mode), mode, modes[mode].title)}</details>`).join("")}</div>` : ""}
      ${records.length ? `<ul class="history-list">${records.map((record) => `<li>
        <div><strong>${modes[record.mode].title}</strong>
        <span>${record.level ? `${levels[record.level].label} · ` : ""}${dateFormat.format(new Date(record.date))}</span></div>
        <span class="item-score">${scoreText(record)}</span>
      </li>`).join("")}</ul>` : "<p>Geen sessies met deze filters.</p>"}` : `<p>Na een afgeronde sessie verschijnt je resultaat hier.</p><a class="button" href="#trainingen">Kies je eerste training</a>`}
    </section>`;
}

function trainingReturnLink(mode) {
  if (mode === Solo501.mode) return "#trainingen";
  if (mode === "test") return "#start";
  const category = TargetDrills.category(mode);
  if (category) return "#trainingen/" + category;
  return isScoring(mode) ? "#trainingen/scorend-vermogen" : "#trainingen/doubles";
}

function linkedPlan(scheduleLink) {
  return scheduleLink && data.personal.plan.find(plan => plan.id === scheduleLink.planId);
}

function backFromExercise(mode, scheduleLink) {
  const plan = linkedPlan(scheduleLink);
  return plan ? TrainingSchedule.planHash(plan.id) : trainingReturnLink(mode);
}

function exerciseBackLabel(mode, scheduleLink) {
  return linkedPlan(scheduleLink) ? "Naar mijn trainingsschema" : mode === "test" ? "Naar het hoofdscherm" : "Naar oefeningen";
}

function intro(mode, subtitle, scheduleLink) {
  return `<a class="back-link" href="${backFromExercise(mode, scheduleLink)}">${exerciseBackLabel(mode, scheduleLink)}</a>
    <h1 id="play-title" tabindex="-1">${modes[mode].title}</h1>${subtitle ? `<p class="hint">${subtitle}</p>` : ""}`;
}

function levelSummary(mode, id, level) {
  if (mode === "revanche") return Training.tokens[id] + (Training.tokens[id] === 1 ? " revanche" : " revanches");
  if (TargetDrills.category(mode)) return TargetDrills.levelText(mode, id);
  if (mode === "honderd20") {
    const { hits, triples } = Training.twentyGoals[id];
    return `Minstens ${hits} op 20, waarvan ${triples} in T20`;
  }
  const scoring = Training.scoringLevels[id];
  if (mode === "burenlek") return `${id === "uitdaging" ? "Triples " : "Nummers "}${scoring.neighbors.join(" · ")}`;
  if (mode === "scoringsvloer") return `Vloerdoel ${scoring.floor} punten`;
  if (mode === "scorecontract") return `Doelen ${scoring.contracts.join(" · ")}`;
  if (mode === "koudedoubles") return scoring.cold.map(doubleLabel).join(" · ");
  if (mode === "groepering") return { start: "Grote single 20", groei: "Grote single 20 of T20", uitdaging: "T20" }[id];
  if (mode === "blokkade") return { start: "Wissel tussen 20 en 19", groei: "Wissel tussen T20 en T19", uitdaging: "Wissel tussen T20, T19 en T18" }[id];
  if (mode === "scorerace") return { start: "Tegenstander met rustig tempo", groei: "Tegenstander met gemiddeld tempo", uitdaging: "Tegenstander met hoog tempo" }[id];
  if (mode === "scoreblokken" || mode === "scorewissel") return { start: "Elk segment van het doel", groei: "Twee singles, daarna triple", uitdaging: "Drie darts op de triple" }[id];
  if (mode === "scoreladder") return `Treden ${level.scoreladder.join(" · ")}`;
  if (mode === "bingo") return `${level.bingo.length} doubles`;
  if (mode === "wissel") return { start: "D20, D16 en D8", groei: "Meer doelen rond het bord", uitdaging: "Minder vertrouwde doubles" }[id];
  if (mode === "leg") return `${[...legBudgets[id]].reverse().join(" of ")} darts per leg`;
  return level[mode].join(", ");
}

function average501({points,darts}) {
  return darts ? decimalFormat.format(3*points/darts) : "—";
}
function legsTable501(legs) {
  if(!legs.length)return "";
  return `<div class="stats-table"><table aria-label="Statistieken per leg"><thead><tr><th scope="col">Leg</th>
    <th scope="col">Pijlen</th><th scope="col">3-dartgem.</th><th scope="col">Checkout</th>
    <th scope="col">Laatste beurt</th></tr></thead><tbody>${legs.map((leg,i)=>`<tr><th scope="row">${i+1}</th>
    <td>${leg.darts}</td><td>${average501(leg)}</td><td>${rate(1,leg.atDouble)} · 1/${leg.atDouble}</td>
    <td>${leg.checkout} in ${leg.used} ${leg.used===1?"pijl":"pijlen"}</td></tr>`).join("")}</tbody></table></div>`;
}
function highlights501(total) {
  return `<div class="x01-stats">${stat("3-dartgemiddelde",average501(total))}
    ${stat("Pijlen",total.darts)}${stat("Checkoutpercentage",rate(total.finishes,total.atDouble))}
    ${stat("Finishes / pijlen op dubbel",total.finishes+" / "+total.atDouble)}</div>`;
}
function stats501(records) {
  const legs=records.flatMap(record=>record.legs);
  return highlights501(Solo501.aggregate(legs)) + (records.length===1 ? legsTable501(legs) :
    records.map(record=>`<details class="schedule-week"><summary>${dateFormat.format(new Date(record.date))} · ${scoreText(record)}</summary>
      ${legsTable501(record.legs)}</details>`).join(""));
}
const hasMeasurementRoute = () => new URLSearchParams(location.hash.split("?")[1]??"").has("meting");
const currentMeasurement = () => TrainingSchedule.measurementContext(data,location.hash);
const sameMeasurement = (a,b) => !!a && !!b && a.planId===b.planId && a.week===b.week && a.start===b.start;
function render501Setup() {
  const measurement=currentMeasurement();
  const title=intro(Solo501.mode,measurement?"501-meting · week "+measurement.week:"",measurement);
  if(hasMeasurementRoute() && !measurement){
    play.innerHTML=title+'<section class="panel"><p>Deze meting is nog niet gestart of hoort bij een eerder schema.</p></section>';
    return;
  }
  play.innerHTML=title+`<section class="panel"><p>${Solo501.definition.goal}</p>
    <p class="hint">Bij een mogelijke finish vraagt de app hoeveel pijlen je echt naar de winnende dubbel of bull gooide. Bij uitgooien kies je ook hoeveel pijlen je die beurt gebruikte. Het checkoutpercentage is je aantal finishes gedeeld door je pijlen op dubbel. Een bust telt als drie pijlen.</p>
    <form id="start-501" class="x01-form">${measurement ? '<p>Voor de vaste meting speel je drie legs.</p>' :
      '<label>Aantal legs <input name="legs" type="number" min="1" max="'+Solo501.maxLegs+'" value="3" step="1" inputmode="numeric" required></label>'}
      <button class="button primary" type="submit">Start 501</button></form>
    <a class="back-link warmup-501-link" href="${Warmup.wedstrijdLink(location.hash)}">Eerst opwarmen · Wedstrijdklaar (15 min)</a></section>`;
}
function scorePad501(remaining) {
  const quick = (scores, side) => `<div class="x01-quick x01-quick-${side}" role="group" aria-label="Snelscores ${side}">${scores.map(score =>
    `<button type="button" class="button" data-x01-score="${score}" aria-label="${score} direct invoeren">${score}</button>`).join("")}</div>`;
  return `<form id="turn-501" class="score-entry">
    ${ScoreKeypad.field("x01-visit-score", "score", "Beurtscore", "Beurtscore bevestigen")}
    <div class="x01-entry-grid">
      ${quick([26,41,45,60],"links")}
      ${ScoreKeypad.keys()}
      ${quick([81,100,140,180],"rechts")}
    </div>
    ${remaining<=181 ? '<div class="x01-entry-actions"><button class="button" type="submit" data-x01-bust formnovalidate>Bust</button></div>' : ""}
    <p id="error-501" role="alert" class="hint" data-score-error></p>
  </form>`;
}

function render501Session(session) {
  const info=Solo501.inspect(session);
  const draft=turn501;
  const progress=`<div class="x01-score"><p>Leg ${info.legs.length+1} van ${session.legCount}</p><p class="target">${info.remaining}</p></div>`;
  play.innerHTML=intro(Solo501.mode,session.measurement?"501-meting · week "+session.measurement.week:"Solo · double-out",session.measurement)+
    `<section class="panel">${progress}${scorePad501(info.remaining)}
    <div class="session-tools"><button class="quiet" type="button" data-x01-undo ${!session.attempts.length?"disabled":""}>Laatste beurt herstellen</button>
      <a class="quiet" href="${backFromExercise(Solo501.mode,session.measurement)}">Pauzeer</a>
      <button class="quiet" type="button" data-discard>Sessie afbreken</button></div>
    ${info.last ? '<p class="hint">Laatste beurt · '+(info.last.bust?"Bust":info.last.points+" punten")+'</p>' : ""}
    </section><section class="panel"><h2>Sessie tot nu</h2>${highlights501(info.total)}${legsTable501(info.legs)}</section>` +
    (draft ? prompt501(draft) : "");
  if (draft) {
    restoreScore501(draft.score);
    const dialog = play.querySelector("#prompt-501");
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      if (!saving) revise501(session);
    });
    dialog.showModal();
  }
}

function prompt501({choice, used}) {
  const finish = choice.finishDarts.length > 0;
  const pickUsed = finish && used === null;
  const min = finish ? 1 : 0;
  const max = finish ? used - choice.finishDarts[0] + 1 : choice.maxDouble;
  const title = pickUsed ? "Hoeveel pijlen had je nodig om uit te gooien?" : "Hoeveel pijlen gooide je op dubbel?";
  const hint = pickUsed ? "Tel alle pijlen die je in deze beurt gooide." : finish
    ? "Tel ook de pijl waarmee je uitgooide." : "Kies 0 als je deze beurt geen pijl op dubbel gooide.";
  const context = choice.bust ? "Bust · je restscore blijft gelijk" : finish ? "Checkout · " + choice.points : choice.points + " gescoord";
  return `<dialog id="prompt-501" class="x01-dialog" aria-labelledby="prompt-501-title" aria-describedby="prompt-501-hint">
    <p class="x01-dialog-score">${context}</p><h2 id="prompt-501-title">${title}</h2>
    <p id="prompt-501-hint" class="hint">${hint}</p>
    <div class="x01-dialog-choices" role="group" aria-label="Aantal pijlen">
      ${[0,1,2,3].map(n => {
        const enabled = pickUsed ? choice.finishDarts.includes(n) : n >= min && n <= max;
        const action = pickUsed ? "data-x01-used" : "data-x01-doubles";
        return `<button type="button" class="button" ${action}="${n}" aria-label="${n} ${n === 1 ? "pijl" : "pijlen"}" ${enabled ? "" : "disabled"}>${n}</button>`;
      }).join("")}
    </div>
    <p id="prompt-501-status" role="status" class="hint"></p>
    <div class="button-row">
      ${finish && !pickUsed ? '<button type="button" class="quiet" data-x01-back>Vorige vraag</button>' : ""}
      <button type="button" class="quiet" data-x01-revise>Invoer wijzigen</button>
    </div>
  </dialog>`;
}

function restoreScore501(score) {
  const input = play.querySelector('[name="score"]');
  if (input && Number.isInteger(score)) input.value = String(score);
}

function revise501(session) {
  const score = turn501?.score;
  turn501 = null;
  play.querySelector("#prompt-501")?.close();
  render501Session(session);
  restoreScore501(score);
  play.querySelector('[name="score"]')?.focus({preventScroll:true});
}

async function save501Prompt(session, atDouble) {
  if (!turn501 || saving) return;
  const draft = turn501;
  if (draft.choice.finishDarts.length && draft.used === null) return;
  const next = Solo501.commit(session, draft.choice, draft.used ?? 3, atDouble);
  if (next === session) return;
  const dialog = play.querySelector("#prompt-501");
  const promptStatus = dialog.querySelector("#prompt-501-status");
  promptStatus.textContent = "Beurt bewaren…";
  turn501 = null;
  const saved = await updateSession(next, '[name="score"]', "Beurt ingevoerd.");
  if (!saved && routeMode() === Solo501.mode && data.sessions[Solo501.mode] === session && dialog.open && !turn501) {
    turn501 = draft;
    promptStatus.textContent = "Bewaren is mislukt. Tik opnieuw op het aantal pijlen.";
  }
}

function enter501Score(session,score,bust) {
  if(!session || saving)return;
  const choice=Solo501.prepare(Solo501.inspect(session).remaining,score,bust);
  if(!choice){
    play.querySelector("#error-501").textContent="Voer een mogelijke score met maximaal drie pijlen in.";
    return;
  }
  if(choice.maxDouble===0){
    return updateSession(Solo501.commit(session,choice,3,0),'[name="score"]',choice.bust?"Bust.":"Beurt ingevoerd.");
  }
  turn501 = {choice, used:null, score};
  render501Session(session);
}
async function start501(count,measurement) {
  if(saving||!Number.isInteger(count)||count<1||count>Solo501.maxLegs)return;
  if(sessionInProgress(Solo501.mode)&&!window.confirm("Wil je je lopende 501-sessie vervangen?"))return;
  const session=Solo501.start(globalThis.crypto?.randomUUID?.() ?? String(Date.now()),count);
  if(measurement)session.measurement=measurement;
  turn501=null;
  if(!await save(session))return;
  render501Session(session);
  play.querySelector('[name="score"]')?.focus({preventScroll:true});
}

function renderSetup(mode) {
  if (mode === Solo501.mode) { render501Setup(); return; }
  if (mode === "procheckout") {
    play.innerHTML = intro(mode) + `<section class="panel"><p>${modes[mode].goal}</p>
      <button class="button primary" type="button" data-begin="procheckout">Start training</button></section>`;
    return;
  }
  const suggested = isScoring(mode) || TargetDrills.category(mode) ? "start" : (lastTest()?.recommendation ?? "start");
  const resume = sessionInProgress(mode);
  const slot = plannedExercise(mode);
  if (slot) {
    const level = slot.block.level;
    play.innerHTML = intro(mode, "Geplande oefening", slot.link) + `<section class="panel">
      <p>${modes[mode].goal}</p>
      <p>Niveau <strong>${levels[level].label}</strong> · ${Number(slot.block.duration)} min geschat</p>
      ${slot.done ? '<p>Deze geplande oefening is al afgerond.</p>' :
        '<button type="button" class="button primary" data-start-planned>Start geplande oefening</button>'}
    </section>`;
    return;
  }
  if (mode === "test") {
    play.innerHTML = intro(mode) + `<section class="panel"><h2>36 darts op zes doubles</h2>
      <p>${modes.test.goal}</p><p>${doubles.map((target) => `D${target}`).join(" · ")}</p>
      <button class="button primary" data-begin="test">${resume ? "Ga verder" : "Start test"}</button>
      ${resume ? `<button class="quiet" data-restart="test">Herbegin test</button>` : ""}
    </section>`;
    return;
  }
  play.innerHTML = intro(mode) + `<section class="panel"><p>${modes[mode].goal}</p>
    ${resume ? `<p><button class="button dark" data-resume="true">Speel je sessie verder</button></p>` : ""}
    <form id="setup-form" data-mode="${mode}">
      <h2 id="level-title">Kies je niveau</h2>
      <div class="level-picker" role="radiogroup" aria-labelledby="level-title">
        ${Object.entries(levels).map(([id, level]) => `<label>
          <input type="radio" name="level" value="${id}" ${id === suggested ? "checked" : ""}>
          <span><strong>${level.label}</strong><small>${levelSummary(mode, id, level)}</small></span>
        </label>`).join("")}
      </div>
      <button class="button primary" type="submit">${resume ? "Start nieuwe training" : "Start training"}</button>
    </form>
  </section>`;
}

function meter(left, right, value, max) {
  return `<div class="play-meter"><span>${left}</span><span>${right}</span></div>
    <progress value="${value}" max="${max}" aria-label="Voortgang van deze sessie"></progress>`;
}

function markButtons(hit, miss) {
  return `<div class="score-buttons">
    <button class="button primary" data-mark="hit" aria-keyshortcuts="R">${hit}</button>
    <button class="button" data-mark="miss" aria-keyshortcuts="M">${miss}</button>
  </div>`;
}

function currentDarts(darts, limit) {
  return `<ol class="dart-slots" aria-label="Darts van deze beurt">${Array.from({ length: limit }, (_, index) =>
    `<li><small>Dart ${index + 1}</small><strong>${darts[index] ?? "—"}</strong></li>`
  ).join("")}</ol>`;
}

function lastEntry(session) {
  const last = session.attempts.at(-1);
  if (!last) return "";
  if (session.mode === "revanche") {
    const label = doubleLabel(last.target);
    if (last.action) return label + (last.action === "retry" ? " · Revanche ingezet" : " · Revanche bewaard");
    const delta = last.phase === "bonus" ? Number(last.hits > 0) : last.hits || -1;
    return `${last.phase === "bonus" ? "Revanche " : ""}${label} · ${last.hits}/3 raak · ${delta > 0 ? "+" : ""}${delta * 2 * last.target} punten`;
  }
  if (session.mode === "honderd20") return `Laatste pijl: ${Training.twentySegments[last.dart]}`;
  if (TargetDrills.finishes.has(session.mode)) {
    const outcome = { finish: last.points + " spelpunten", bust: "ongeldige checkout", "wrong-route": "verplichte finish niet meer mogelijk", miss: "niet uitgegooid" };
    return `Laatste poging ${last.target} · ${outcome[last.outcome]} · ${last.darts.join(" · ")}`;
  }
  if (TargetDrills.category(session.mode)) {
    return `Laatste pijl: ${TargetDrills.display(last.darts[0])} · ${last.hit ? "raak" : "mis"} · doel ${TargetDrills.display(last.target)}`;
  }
  if (isScoring(session.mode)) {
    if (session.mode === "scorecontract") return `Laatste beurt ${last.points} punten · ${last.earned} spelpunten`;
    const outcome = session.mode === "scoreladder" ? (last.hit ? " · doel gehaald" : " · doel gemist") : "";
    return `Laatste beurt ${last.points} punten${outcome}`;
  }
  if (isCheckout(session.mode)) {
    const outcome = last.hit ? `uitgegooid${last.dartsUsed ? ` in ${last.dartsUsed} dart${last.dartsUsed === 1 ? "" : "s"}` : ""}`
      : last.outcome === "bust" ? "bust" : "niet uitgegooid";
    return `Laatste poging ${last.target} · ${outcome}${last.darts ? ` · ${last.darts.join(" · ")}` : ""}`;
  }
  if (last.shots) return `Laatste invoer D${last.target} · ${last.hits}/${last.shots} raak`;
  return `Laatste dart ${doubleLabel(last.target)} · ${last.hit ? "raak" : "mis"}`;
}

function checkoutButtons(session, info) {
  const detailed = session.detailed;
  const routeHint = session.mode === "rescue" ? info.scenario[2] : info.finish;
  const pro = session.mode === "procheckout";
  const displayedRoute = routeHint || "Geen checkout mogelijk in maximaal drie darts.";
  const routeHelp = (info.pending.length || (pro && (info.target < 2 || info.target > 170))) ? "" :
    `<details class="route-hint"><summary>Toon een route</summary><p>${displayedRoute}</p></details>`;
  const toggle = `<button class="quiet" data-entry-toggle ${info.pending.length ? "disabled" : ""}>${detailed ? "Snelle invoer" : "Per dart invoeren"}</button>`;
  if (!detailed) {
    return routeHelp + `<div class="score-buttons checkout-buttons" aria-label="Aantal darts voor de checkout">
      ${Array.from({ length: info.limit }, (_, index) => {
        const number = index + 1;
        const disabled = pro ? !info.route.length || number < info.route.length : number === 1 && !Training.oneDartFinish(info.target);
        return `<button class="button primary" data-checkout="${number}" aria-keyshortcuts="${number}" ${disabled ? "disabled" : ""}>In ${number} dart${number === 1 ? "" : "s"}</button>`;
      }).join("")}
      <button class="button" data-mark="miss" aria-keyshortcuts="M">Niet uit</button>
    </div><div class="entry-toggle">${toggle}</div>`;
  }
  return currentDarts(info.pending, info.limit) + routeHelp +
    dartPicker() + `<div class="entry-toggle">${toggle}${info.pending.length ? '<span class="hint">Rond je poging af om te wisselen.</span>' : ""}</div>`;
}

function dartPicker() {
  return     `<div class="score-picker" aria-label="Raak segment">
      <div class="multiplier-row" role="group" aria-label="Vermenigvuldiger">
        ${[["S", "Single"], ["D", "Double"], ["T", "Triple"]].map(([prefix, label]) =>
          `<button class="button" data-multiplier="${prefix}" aria-pressed="${multiplier === prefix}">${label}</button>`).join("")}
      </div>
      <div class="number-grid">
        ${Training.boardNumbers.map((number) => `<button class="button" data-dart="${multiplier}${number}" aria-label="${multiplier}${number}">${number}</button>`).join("")}
      </div>
      <div class="multiplier-row">
        <button class="button" data-dart="0">Mis · 0</button><button class="button" data-dart="25">25</button><button class="button" data-dart="Bull">Bull · 50</button>
      </div>
    </div>`;
}

function visitScoreForm(selected = true) {
  return `<form id="race-form" class="score-entry">
    ${ScoreKeypad.field("race-score", "score", "Je score met drie darts", "Beurt invoeren", selected)}
    ${ScoreKeypad.keys(selected)}
    <p class="hint" id="race-error" role="status" data-score-error></p>
  </form>`;
}

function targetDrillControls(mode, info) {
  const game = TargetDrills.finishes.has(mode);
  const bull = TargetDrills.bullPicker.has(mode);
  const picker = bull ? `<div class="button-row" role="group" aria-label="Geraakte zone">${["25", "Bull", "0"].map(dart =>
    `<button class="button" type="button" data-dart="${dart}">${TargetDrills.display(dart)}</button>`).join("")}</div>` : dartPicker();
  const progress = meter(`${game ? "Poging" : "Pijl"} ${info.count + 1} van ${info.max}`,
    game ? `${info.points} spelpunten` : `${info.hits} raak`, info.count, info.max);
  const hint = info.routeHint ? `<p class="hint">Routehint: ${info.routeHint}</p>` : "";
  if (game) return progress + `<p class="target">${info.remaining} over</p>
    <p>Verplichte eindpijl: <strong>${TargetDrills.display(info.finish)}</strong></p>` + hint +
    currentDarts(info.pending, 3) + picker;
  if (mode === "singleroute") return progress + `<p class="target">${info.start} → ${info.finish}</p>
    <p>Welke single laat deze dubbel over? Registreer het geraakte vak.</p>` + hint + picker;
  const pattern = info.pattern ? `<p>Beurt ${Math.floor(info.count / 3) + 1} · ${info.pattern.map(dart =>
    dart === "Bull" ? "50" : dart).join(" → ")}</p>` : "";
  return progress + pattern + `<p class="target">${TargetDrills.display(info.target)}</p>` + picker;
}

let proTimerInterval;

function updateProTimer(session) {
  const box = play.querySelector("#pro-timer");
  if (!box) return;
  const seconds = Math.ceil(Training.proRemaining(session) / 1000);
  const expired = seconds === 0;
  box.querySelector("[data-pro-clock]").textContent =
    String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  if (expired) {
    clearInterval(proTimerInterval);
    box.querySelector("[data-pro-time-status]").textContent = "De 20 minuten zijn voorbij.";
    box.querySelector('button[data-pro-timer]:not([data-pro-timer="reset"])')?.remove();
    play.querySelector("#pro-entry").disabled = true;
  }
}

function proCheckoutControls(session, info) {
  const controls = info.target >= 2 && info.target <= 170 ? checkoutButtons(session, info) :
    `<p>${info.target > 170 ? "Boven 170 is er geen checkout in drie darts. Registreer een gemiste poging om de score te verlagen." :
      "Deze score is niet uit te gooien. Rond af of begin opnieuw bij 40."}</p>` +
    (info.target > 170 ? '<button class="button" type="button" data-mark="miss">Niet uit</button>' : '');
  const running = session.timer?.deadline != null;
  return `<p class="hint">Checkoutscore ${info.score} · ${info.count} pogingen</p><p class="target">${info.visit.remaining}</p>
    <p>Gooi uit met maximaal drie darts. Gelukt: +5. Gemist: −1.</p>
    <div id="pro-timer" class="button-row">
      <strong role="timer" aria-label="Resterende trainingstijd" data-pro-clock></strong>
      <span role="status" data-pro-time-status></span>
      <button class="button" type="button" data-pro-timer="${running ? "pause" : "start"}">${running ? "Pauzeer timer" : session.timer ? "Hervat timer" : "Start timer"}</button>
      ${session.timer ? '<button class="quiet" type="button" data-pro-timer="reset">Reset timer</button>' : ""}
    </div>
    <fieldset id="pro-entry" class="personal-options" aria-label="Checkout registreren">${controls}</fieldset>
    <div class="x01-stats">
      ${stat("Geslaagd", info.hits)}${stat("Gemist", info.count - info.hits)}
      ${stat("Checkoutpercentage", rate(info.hits, info.count))}${stat("Hoogste checkout", info.highest || "—")}
    </div>
    <button class="button primary" type="button" data-pro-finish ${info.count ? "" : "disabled"}>Training afronden en opslaan</button>
    ${info.count || info.pending.length ? '<button class="quiet" type="button" data-restart="procheckout">Opnieuw bij 40</button>' : ""}`;
}

function controls27(info) {
  const value = info.target * 2;
  const bonus = info.phase === "bonus";
  const label = doubleLabel(info.target);
  return meter(`${info.count}/63 darts · ${info.hits} raak`, `Revanches over · ${info.left}`, info.count, 63) +
    `<p class="target">${label}</p>
    <p><strong>${info.score} TDF-punten</strong> · ${info.regular} zonder revanche</p>` +
    (info.phase === "choice" ? `<p>Alles mis. Je verliest ${value} punten. Met één treffer in drie extra darts win je die terug.</p>
      <div class="button-row"><button class="button primary" data-choice27="retry">Speel revanche</button>
      <button class="button" data-choice27="skip">${info.count === 63 ? "Spel afronden" : "Verder naar " + doubleLabel(info.target === 20 ? 25 : info.target + 1)}</button></div>` :
    `<p class="hint">${bonus ? "Revanche · Eén of meer raak levert " + value + " punten terug op." : "+" + value + " per treffer · −" + value + " bij alles mis"}</p>
      <p>Hoeveel van je drie darts raakten ${label}?</p>
      <div class="score-buttons checkout-buttons" role="group" aria-label="Treffers op ${label}">${[0,1,2,3].map(n =>
        `<button class="button" data-visit="${n}" aria-keyshortcuts="${n}">${n} raak</button>`).join("")}</div>`);
}

function summary27(record) {
  return `<p>Regulier <strong>${record.hits}/63 raak</strong> · ${rate(record.hits, 63)}</p>
    <p>${record.firstBust ? "Voor het eerst onder nul zonder revanche bij " + doubleLabel(record.firstBust) : "De hele ronde boven nul gebleven!"}</p>
    <p>Revanches · ${record.bonusDarts / 3} ingezet · ${record.recovered} punten terug${record.bonusDarts ? " · " + record.bonusHits + "/" + record.bonusDarts + " extra darts raak" : ""}</p>`;
}

function renderSession(session) {
  clearInterval(proTimerInterval);
  if (session.mode === Solo501.mode && !Solo501.inspect(session).done) { render501Session(session); return; }
  const info = Training.inspect(session);
  const { mode, level } = session;
  const subtitle = mode === "procheckout" ? "Adaptieve checkouttraining" : level ? `Niveau ${levels[level].label}` : "36 darts op zes doubles";
  if (info.done) {
    renderResult(data.records.find((record) => record.id === session.id));
    return;
  }
  let controls;
  if (TargetDrills.category(mode)) controls = targetDrillControls(mode, info);
  else switch (mode) {
    case "revanche": controls = controls27(info); break;
    case "honderd20":
      controls = meter(`Pijl ${info.count + 1} van ${info.max}`, `${info.hits} op 20 · ${info.segments.T20} triples`, info.count, info.max) +
        `<p>${levelSummary(mode, level, levels[level])}.</p>` + twentyBreakdown(info.segments) +
        `<div class="score-buttons" role="group" aria-label="Geraakt vak">${["S20", "D20", "T20", "0"].map(dart =>
          `<button class="button ${dart === "0" ? "" : "primary"}" type="button" data-dart="${dart}">${Training.twentySegments[dart]}</button>`
        ).join("")}</div>`;
      break;
    case "burenlek":
      controls = meter(`Beurt ${info.count + 1} van ${info.max}`, `Dart ${info.pending.length + 1} van 3`, info.count, info.max) +
        `<p class="target">${level === "uitdaging" ? "T" : ""}${info.target}</p><p>Directe buurvakken: ${info.neighbors.join(" en ")}.</p>` +
        currentDarts(info.pending, 3) + dartPicker();
      break;
    case "scoringsvloer":
      controls = meter(`Beurt ${info.count + 1} van ${info.max}`, `Vloerdoel ${info.target}`, info.count, info.max) +
        '<p>Kies zelf je doel. Voer na drie darts je beurtscore in.</p>' + visitScoreForm();
      break;
    case "scorecontract":
      controls = meter(`Beurt ${info.count + 1} van ${info.max}`, `${info.earned} spelpunten`, info.count, info.max) +
        `<p>Kies je contract vóór je gooit.</p><div class="target-grid" aria-label="Contracten">${info.contracts.map((target, index) =>
          `<button type="button" class="target-chip" data-target="${target}" aria-pressed="${target === session.selection}">${target}+ · ${[1, 3, 5][index]} spelpunten</button>`).join("")}</div>` +
        visitScoreForm(info.contracts.includes(session.selection));
      break;
    case "koudedoubles":
      controls = meter(`Dart ${info.count + 1} van ${info.max}`, `${info.hits} raak`, info.count, info.max) +
        `<p class="target">${doubleLabel(info.target)}</p><p>Gooi één dart. Haal ze uit het bord en stap terug voor je volgende poging.</p>` +
        markButtons("Raak", "Gemist");
      break;
    case "groepering": {
      const target = levelSummary(mode, level, levels[level]);
      controls = meter(`Beurt ${info.count + 1} van ${info.max}`, `${info.groups} groepen`, info.count, info.max) +
        `<p class="target">${level === "uitdaging" ? "T20" : "20"}</p><p>Mik op ${target.toLowerCase()}. Vul na een kleine single 20 de aparte knop in.</p>` +
        currentDarts(info.pending, info.limit) + dartPicker() +
        '<button class="button" data-dart="Kleine S20">Kleine S20</button>';
      break;
    }
    case "blokkade":
      controls = meter(`Beurt ${info.count + 1} van ${info.max}`, `Dart ${info.pending.length + 1} van 3`, info.count, info.max) +
        `<p class="target">${level === "start" ? "" : "T"}${info.target}</p><p>${!info.pending.length ? "Start op 20."
          : info.switched ? `20 is geblokkeerd. Mik op ${info.target}.` : "De 20 blijft vrij. Blijf op 20."}</p>` +
        currentDarts(info.pending, info.limit) + dartPicker();
      break;
    case "scorerace": {
      const last = session.attempts.at(-1);
      controls = meter(`Beurt ${info.count + 1} van ${info.max}`, "Hoogste totaal wint", info.count, info.max) +
        `<ul class="result-breakdown race-score" aria-label="Stand"><li><strong>Jij</strong><span>${info.score}</span></li>
          <li><strong>Tegenstander</strong><span>${info.rival}</span></li></ul>
        ${last ? `<p>Vorige beurt tegenstander: ${last.rival} punten.</p>` : ""}
        ` + visitScoreForm();
      break;
    }
    case "scorewissel":
    case "scoreblokken":
    case "scoreladder": {
      const ladder = mode === "scoreladder";
      const goal = ladder ? info.target : `${info.segment ?? ""}${info.target}`;
      const instruction = ladder ? `Trede ${info.step + 1} van ${levels[level].scoreladder.length} · Doel voor deze beurt`
        : mode === "scorewissel" ? `Nummer ${info.target} · Wissel na deze beurt`
        : `Beurt ${info.count % 4 + 1} van 4 op nummer ${info.target}`;
      controls = meter(`Beurt ${info.count + 1} van ${info.max}`, `${info.score} punten totaal`, info.count, info.max) +
        `<p class="target">${goal}</p><p>${instruction}</p><p class="hint">Huidige beurt · ${info.visitPoints} punten</p>` +
        currentDarts(info.pending, info.limit) + dartPicker();
      break;
    }
    case "wissel":
      controls = meter(`Dart ${info.count + 1} van 36`, `${info.hits} geraakt`, info.count, info.max) +
        `<p class="target">${doubleLabel(info.target)}</p>
        <p class="hint">Onderdeel ${Math.floor(info.count / 18) + 1} van 2 · ${info.phase === "blokken" ? "In blokken" : "Wissel na elke dart"} · Dart ${info.count % 18 + 1} van 18</p>` +
        markButtons("Raak", "Gemist");
      break;
    case "leg":
      controls = meter(`Leg ${info.legs + 1} van 10`, `Jij ${info.hits} – ${info.legs - info.hits} Tegenstander`, info.legs, info.max) +
        `<p class="target">${doubleLabel(info.target)}</p>
        <p>${info.left} ${info.left === 1 ? "dart" : "darts"} over om deze leg te winnen.</p>
        ${info.lastWinner ? `<p class="hint">Vorige leg · ${info.lastWinner === "Jij" ? "Jij won" : "Tegenstander won"}</p>` : ""}` +
        markButtons("Raak", "Gemist");
      break;
    case "test":
      controls = meter(`Dart ${info.count + 1} van 36`, `${info.hits} geraakt`, info.count, 36) +
        `<p class="target">D${info.target}</p>
        <p class="hint">Dart ${info.count % 3 + 1} van deze beurt · Beurt ${Math.floor((info.count % 6) / 3) + 1} van 2 op dit doel</p>` +
        markButtons("Raak · 1 dart", "Mis · 1 dart") +
        (info.count % 3 === 0 ? `<div class="visit-controls"><p>Hoeveel van je drie darts raakten D${info.target}?</p>
          <div class="score-buttons checkout-buttons" aria-label="Raak in drie darts">${[0, 1, 2, 3].map((hits) =>
          `<button class="button" data-visit="${hits}" aria-keyshortcuts="${hits}">${hits} raak</button>`).join("")}</div>
        </div>` : "");
      break;
    case "bingo":
      controls = meter(`Beurt ${Math.floor(info.count / 3) + 1} van 6`, `${info.hits}/${info.targets.length} geraakt`, info.count, 18) +
        `<p class="target">D${info.target}</p><p class="hint">Dart ${info.count % 3 + 1} van deze beurt · ${info.canChoose ? "Kies een open double." : "Blijf mikken op dit doel."}</p>
        <div class="target-grid" aria-label="Bingokaart">${info.targets.map((target) => info.remaining.includes(target)
          ? `<button class="target-chip" data-target="${target}" aria-pressed="${target === info.target}" ${info.canChoose ? "" : "disabled"}>D${target}</button>`
          : `<span class="target-chip done" aria-label="D${target} geraakt">D${target} ✓</span>`).join("")}</div>` +
        markButtons("Raak", "Mis") +
        (info.count % 3 < 2 ? `<div class="entry-toggle"><button class="quiet" data-visit="0">${info.count % 3 === 0 ? "3 darts gemist" : "Laatste 2 darts gemist"}</button></div>` : "");
      break;
    case "rescue":
      controls = meter(`Situatie ${info.count + 1} van 6`, `${info.hits} gered`, info.count, 6) +
        `<p class="target">${info.visit.remaining}</p>
        <p>Je stond op ${info.scenario[0]} en raakte S${info.scenario[1]}. Werk de rest af met twee darts.</p>` +
        checkoutButtons(session, info);
      break;
    case "procheckout":
      controls = proCheckoutControls(session, info);
      break;
    case "sprint": {
      const needed = Math.max(0, 4 - info.hits);
      const remaining = info.max - info.count;
      const goal = needed === 0 ? "Je bent op koers voor 54 punten." : needed > remaining
        ? "Gooi de resterende checkouts uit voor je beste eindscore."
        : `Nog ${needed} ${needed === 1 ? "checkout" : "checkouts"} nodig voor 54 punten.`;
      controls = meter(`Poging ${info.count + 1} van 10`, `${info.score} punten`, info.count, 10) +
        `<p class="target">${info.visit.remaining}</p><p>Gooi uit met maximaal drie darts. ${goal}</p>` +
        checkoutButtons(session, info);
      break;
    }
  }
  play.innerHTML = intro(mode, subtitle, session.scheduleLink) + `<section class="panel">${controls}
    <p class="last-entry">${lastEntry(session)}</p>
    <div class="session-tools"><button class="quiet" data-undo aria-keyshortcuts="U" ${!info.count && !info.pending?.length ? "disabled" : ""}>Laatste invoer herstellen</button>
    <a class="quiet" href="${backFromExercise(mode, session.scheduleLink)}">Pauzeer</a>
    <button class="quiet" type="button" data-discard>Sessie afbreken</button></div></section>`;
  if (mode === "procheckout") {
    updateProTimer(session);
    if (session.timer?.deadline && Training.proRemaining(session)) {
      proTimerInterval = setInterval(() => updateProTimer(session), 250);
    }
  }
}

function twentyGoalResult(record) {
  return `<p><strong>${record.goalMet ? "Niveau gehaald" : "Niveau nog niet gehaald"}</strong> · ${levelSummary(record.mode, record.level, levels[record.level])}.</p>`;
}

function showTwentyResult(record) {
  play.insertAdjacentHTML("beforeend", `<dialog class="x01-dialog" aria-labelledby="twenty-result-title"
    aria-describedby="twenty-result-total" id="twenty-result-dialog">
    <h2 id="twenty-result-title">100 darts voltooid</h2>
    <p id="twenty-result-total" class="x01-dialog-score">${record.hits}/${record.darts} op 20 · ${rate(record.hits, record.darts)} raak</p>
    ${twentyBreakdown(record.segments)}
    ${twentyGoalResult(record)}
    <form method="dialog" class="button-row">
      <button class="button primary" type="submit" autofocus>Sluiten</button>
    </form>
  </dialog>`);
  const dialog = play.querySelector("#twenty-result-dialog");
  dialog.addEventListener("close", () => {
    dialog.remove();
    play.querySelector("#play-title")?.focus({ preventScroll: true });
  }, { once: true });
  dialog.showModal();
}

function renderResult(record) {
  let detail;
  switch (record.mode) {
    case "honderd20":
      detail = twentyGoalResult(record);
      break;
    case "burenlek":
    case "scoringsvloer":
    case "scorecontract":
    case "koudedoubles":
    case "groepering":
    case "blokkade":
    case "scorerace":
      detail = "";
      break;
    case "scorewissel":
    case "scoreblokken":
      detail = `<ul class="result-breakdown" aria-label="Doel geraakt per nummer">${Object.entries(record.targetStats).map(([target, row]) =>
        `<li><strong>${target}</strong><span>${row.hits}/${row.attempts} raak</span></li>`).join("")}</ul>`;
      break;
    case "scoreladder":
      detail = `<p>${record.score} punten in ${record.visits} beurten.</p>`;
      break;
    case "wissel":
      detail = "<p>Vergelijk je raakpercentage op dezelfde doubles in beide onderdelen.</p>";
      break;
    case "leg":
      detail = `<p>Jij <strong>${record.hits}</strong> – <strong>${10 - record.hits}</strong> tegenstander · ${record.darts} darts gegooid.</p>`;
      break;
    case "test": {
      const earlier = data.records.find((item) => item.mode === "test" && item.id !== record.id);
      detail = `<p>Voorgesteld niveau <strong>${levels[record.recommendation].label}</strong>. Je kunt per training zelf kiezen.</p>
        ${breakdown(record)}${earlier ? `<p>Verschil met je vorige test <strong>${signed(record.hits - earlier.hits)}</strong> op 36 darts.</p>` : ""}`;
      break;
    }
    case "bingo":
      detail = `<p>${record.remaining.length
        ? `Nog open: ${record.remaining.map((target) => `D${target}`).join(", ")}. Neem deze doubles mee in je volgende ronde.`
        : `Bingo! Je kaart is leeg na ${record.darts} darts.`}</p>`;
      break;
    case "rescue":
      detail = `<p>${record.hits} van de 6 finishes gered binnen twee darts.</p>`;
      break;
    case "revanche": detail = summary27(record); break;
    case "procheckout":
      detail = `<p>${record.hits} geslaagd · ${record.visits - record.hits} gemist · hoogste checkout <strong>${record.highest || "—"}</strong>.</p>`;
      break;
    case "sprint": {
      const times = data.records.filter((item) => item.mode === "sprint" && item.level === record.level && item.score >= 54).length;
      const levelUp = record.score >= 54 && times >= 2 && record.level !== "uitdaging";
      detail = `<p>${record.score >= 54 ? "Doel van 54 punten gehaald." : "Je doel was 54 punten."}
        ${levelUp ? "Je haalde het doel in minstens twee sessies op dit niveau. Probeer het volgende niveau." : ""}</p>`;
      break;
    }
  }
  detail ??= "";
  const related = record.scheduleLink ?? record.measurement;
  play.innerHTML = intro(record.mode, "Sessie afgerond", related) + `<section class="panel">
    <h2>Je resultaat</h2><p class="result-number">${scoreText(record)}</p>${detail}
    ${record.mode !== "test" ? scoreDetails([record], record.mode, "Resultaat van deze sessie") : ""}
    <div class="button-row">
      <a class="button primary" href="${backFromExercise(record.mode, related)}">${exerciseBackLabel(record.mode, related)}</a>
      <a class="button" href="#voortgang">Bekijk mijn voortgang</a>
    </div>
    <div class="session-tools"><button class="quiet" data-replay="${record.mode}">Speel opnieuw</button>
    ${record.mode === "procheckout" ? "" : '<button class="quiet" data-undo aria-keyshortcuts="U">Laatste invoer herstellen</button>'}</div>
  </section>`;
}

function route({ setup = false, focus = true } = {}) {
  clearInterval(proTimerInterval);
  appMenu.open = false;
  turn501 = null;
  const hash = location.hash.slice(1);
  const mode = routeMode();
  const personalRoute = location.hash.startsWith(PersonalTraining.path + "/");
  const warmupRoute = location.hash.startsWith(Warmup.path + "/");
  const trainingPage = personalRoute ? personalPage : warmupRoute ? warmupPage : pages.get(hash) ?? home;
  const requestedPage = isMode(mode) ? play : trainingPage;
  const view = accountStore ? requestedPage : null;
  for (const page of pages.values()) page.hidden = page !== view;
  play.hidden = play !== view;
  if (view !== warmupPage) warmupView.leave();
  if (!view) return;

  const currentPage = view === personalPage ? PersonalTraining.path.slice(1) :
    view === warmupPage ? Warmup.path.slice(1) : hash;
  const activeNav = view === play ? (mode === Solo501.mode ? "speel/solo501" : trainingReturnLink(mode).slice(1)) : currentPage;
  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (link.dataset.nav === activeNav) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (view === home) renderHome();
  if (view === historyPage) renderHistory();
  if (view === personalPage) personalView.render(location.hash);
  if (view === warmupPage) warmupView.render(location.hash);
  if (view === doublesPage) {
    document.querySelector("#training-cards").innerHTML = activityCards(doublesModes);
  }
  if (view === scoringPage) {
    document.querySelector("#scoring-cards").innerHTML = activityCards([...scoringModes, ...previousScoringModes.filter(sessionInProgress)]);
  }
  if (view === singlesPage || view === bullPage) {
    const group = view === singlesPage ? "singles" : "bull";
    view.querySelector(".training-cards").innerHTML = activityCards(TargetDrills.keys(group));
  }
  if (view === play) {
    const slot = plannedExercise(mode);
    const measured = mode === Solo501.mode && hasMeasurementRoute();
    const canResume = measured ? sameMeasurement(data.sessions[mode]?.measurement, currentMeasurement()) :
      !slot || sameSlot(data.sessions[mode], slot);
    if (!setup && !slot?.done && sessionInProgress(mode) && canResume) renderSession(data.sessions[mode]);
    else renderSetup(mode);
  }
  if (focus) {
    window.scrollTo(0, 0);
    const heading = view.querySelector("h1");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  }
}

function openMode(mode, setup = false) {
  const hash = trainingLink(mode);
  if (location.hash !== hash && !setup) {
    location.hash = hash;
    return;
  }
  if (location.hash !== hash) history.pushState(null, "", hash);
  route({ setup });
}

async function begin(mode, level, restart = false, slot = null) {
  if (saving || slot?.done) return;
  const ongoing = sessionInProgress(mode);
  if (ongoing && !restart) {
    renderSession(data.sessions[mode]);
    document.querySelector("#play-title").focus({ preventScroll: true });
    return;
  }
  if (ongoing && !window.confirm("Je hebt nog een onvoltooide sessie voor deze training. Deze vervangen?")) return;
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  const completed = mode === "wissel" ? data.records.filter(record => record.mode === mode && record.level === level).length : 0;
  const session = Training.start(mode, level, id, completed);
  if (slot) session.scheduleLink = slot.link;
  if (!await save(session)) return;
  multiplier = "S";
  const destination = trainingLink(mode, session.scheduleLink);
  if (location.hash !== destination) history.pushState(null, "", destination);
  renderSession(session);
  document.querySelector("#play-title").focus({ preventScroll: true });
}

function confirmDiscard(message, actionLabel = "Sessie afbreken") {
  const dialog = document.querySelector("#discard-dialog");
  if (dialog.open) return Promise.resolve(false);
  dialog.querySelector("#discard-message").textContent = message;
  dialog.querySelector('button[value="discard"]').textContent = actionLabel;
  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "discard"), { once: true });
  });
}

async function discardSession(session) {
  if (saving || Training.inspect(session).done) return;
  const store = accountStore;
  const label = session.mode === "test" ? "de instaptest" : "deze sessie";
  if (!await confirmDiscard(`Wil je ${label} afbreken? Je resultaat wordt niet bewaard.`)) return;
  if (accountStore !== store || routeMode() !== session.mode || data.sessions[session.mode] !== session) return;
  if (!await save(session, { discard: true })) return;
  if (routeMode() === session.mode) {
    history.replaceState(null, "", backFromExercise(session.mode, session.scheduleLink ?? session.measurement));
    route();
  }
  notice("Sessie afgebroken.");
}

async function updateSession(next, control, message) {
  if (next === data.sessions[next.mode] || !await save(next)) return false;
  if (routeMode() !== next.mode) return true;
  if (!next.pending?.length && control.startsWith("[data-dart")) multiplier = "S";
  renderSession(next);
  const info = Training.inspect(next);
  const record = info.done ? data.records.find(record => record.id === next.id) : null;
  if (record?.mode === "revanche") {
    play.insertAdjacentHTML("beforeend", `<dialog class="x01-dialog" aria-labelledby="result27">
      <h2 id="result27">TDF 27 voltooid</h2><p class="x01-dialog-score">${scoreText(record)}</p>
      ${summary27(record)}<form method="dialog"><button class="button primary" autofocus>Bekijk de doubles</button></form></dialog>`);
    const dialog = play.querySelector("#result27").parentElement;
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.showModal();
    return true;
  }
  if (record?.mode === "honderd20") {
    showTwentyResult(record);
    return true;
  }
  announcements.textContent = info.done
    ? `Sessie afgerond. ${scoreText(record)}.`
    : next.mode === "revanche" && info.phase === "choice" ? "Alles mis. Wil je revanche?"
    : next.mode === "scorerace" ? `${message} Stand ${info.score} tegen ${info.rival}.`
      : next.mode === Solo501.mode ? `${message} ${info.remaining} over.`
      : next.mode === "honderd20" || Training.isVisitScore(next.mode) ? message
      : isScoring(next.mode) ? `${message} ${info.visitPoints} punten in de huidige beurt.`
      : TargetDrills.finishes.has(next.mode) ? `${message} ${info.remaining} over.`
      : TargetDrills.category(next.mode) ? message
      : isCheckout(next.mode) ? `${message} ${info.visit.remaining} over.`
      : `${message} Volgend doel ${doubleLabel(info.target)}.`;
  const nextControl = play.querySelector(control);
  (nextControl?.disabled ? null : nextControl)?.focus({ preventScroll: true });
  if (!nextControl || nextControl.disabled) play.querySelector(info.done ? "#play-title" : "[data-mark], [data-multiplier], [data-dart]")?.focus({ preventScroll: true });
  return true;
}

document.addEventListener("submit", (event) => {
  if (event.target.id === "start-501" || event.target.id === "turn-501") {
    event.preventDefault();
    if (saving) return;
    const form = event.target;
    if (form.id === "start-501") {
      const measurement = currentMeasurement();
      return start501(measurement ? 3 : form.elements.legs.valueAsNumber, measurement);
    }
    const score = form.elements.score.value;
    return enter501Score(data.sessions[Solo501.mode], score === "" ? NaN : Number(score),
      event.submitter?.hasAttribute("data-x01-bust"));
  }
  if (event.target.id === "race-form") {
    event.preventDefault();
    const session = data.sessions[routeMode()];
    if (!session || !Training.isVisitScore(session.mode)) return;
    const { value } = event.target.elements.score;
    if (!/^[0-9]{1,3}$/.test(value)) return;
    const next = Training.enterVisitScore(session, Number(value));
    if (next === session) {
      document.querySelector("#race-error").textContent = "Die score is met drie darts niet mogelijk.";
      return;
    }
    updateSession(next, "#race-score", "Beurt ingevoerd.");
    return;
  }
  if (event.target.id !== "setup-form") return;
  event.preventDefault();
  const mode = event.target.dataset.mode;
  const level = new FormData(event.target).get("level");
  if (isMode(mode) && mode !== "test" && isLevel(level)) begin(mode, level, true);
});

document.addEventListener("change", (event) => {
  const { id, value } = event.target;
  if (id === "history-filter") {
    historyFilter = value;
    if (value === "test") levelFilter = "all";
  } else if (id === "level-filter") {
    levelFilter = value;
  } else {
    return;
  }
  renderHistory();
  document.getElementById(id).focus({ preventScroll: true });
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { start, begin: selectedMode, restart, resume, replay, mark, target, checkout, visit, dart } = button.dataset;
  if (start) {
    const repeatTest = button.closest("#history") !== null;
    openMode(start, repeatTest);
    return;
  }
  if (selectedMode) return begin(selectedMode, null);
  if (restart) return begin(restart, null, true);
  const session = data.sessions[routeMode()];
  if (button.hasAttribute("data-start-planned")) {
    const mode = routeMode();
    const slot = plannedExercise(mode);
    if (slot && !slot.done) return begin(mode, slot.block.level, true, slot);
    return;
  }
  if (session?.mode===Solo501.mode && !saving) {
    if (button.hasAttribute("data-x01-score")) return enter501Score(session,Number(button.dataset.x01Score),false);
    if (turn501 && button.hasAttribute("data-x01-used")) {
      const used = Number(button.dataset.x01Used);
      if (!turn501.choice.finishDarts.includes(used)) return;
      turn501.used = used;
      render501Session(session);
      return;
    }
    if (turn501 && button.hasAttribute("data-x01-doubles")) return save501Prompt(session, Number(button.dataset.x01Doubles));
    if (turn501 && button.hasAttribute("data-x01-back")) {
      turn501.used = null;
      render501Session(session);
      return;
    }
    if (button.hasAttribute("data-x01-revise")) return revise501(session);
    if (button.hasAttribute("data-x01-undo") || button.hasAttribute("data-undo")) {
      turn501=null;
      return updateSession(Training.undo(session),'[name="score"]',"Laatste beurt hersteld.");
    }
  }
  if (resume && session) return begin(session.mode, session.level);
  if (replay) return openMode(replay, true);
  if (!session) return;
  if (button.hasAttribute("data-discard")) return discardSession(session);
  if (session.mode === "procheckout") {
    if (button.hasAttribute("data-pro-finish")) {
      return updateSession(Training.finishProCheckout(session), "#play-title", "Training opgeslagen.");
    }
    if (button.dataset.proTimer) {
      return updateSession(Training.changeProTimer(session, button.dataset.proTimer), "#pro-timer button", "Timer aangepast.");
    }
  }
  if (mark) return updateSession(Training.mark(session, mark === "hit"), `[data-mark="${mark}"]`, mark === "hit" ? "Gelukt." : "Gemist.");
  if (checkout) return updateSession(Training.mark(session, true, Number(checkout)), `[data-checkout="${checkout}"]`, "Uitgegooid.");
  if (button.dataset.choice27) return updateSession(Training.choose27(session, button.dataset.choice27), "[data-visit]", "Keuze bewaard.");
  if (visit !== undefined) return updateSession(Training.markVisit(session, Number(visit)), `[data-visit="${visit}"]`, "Beurt geregistreerd.");
  if (dart !== undefined) {
    const next = Training.scoreDart(session, dart);
    const message = next.attempts.length > session.attempts.length ? lastEntry(next) + "." : `${dart} geregistreerd.`;
    return updateSession(next, `[data-dart="${dart}"]`, message);
  }
  if (button.dataset.multiplier) {
    multiplier = button.dataset.multiplier;
    renderSession(session);
    play.querySelector(`[data-multiplier="${multiplier}"]`).focus({ preventScroll: true });
    return;
  }
  if (button.hasAttribute("data-entry-toggle")) return updateSession(Training.toggleEntry(session), "[data-entry-toggle]", "Invoermethode gewijzigd.");
  if (target) return updateSession(Training.select(session, Number(target)), `[data-target="${target}"]`, "Doel gekozen.");
  if (button.hasAttribute("data-undo")) return updateSession(Training.undo(session), "[data-undo]", "Laatste invoer hersteld.");
});

document.addEventListener("keydown", (event) => {
  if (play.querySelector("#result27") || play.hidden || appMenu.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.target.closest("input, select, textarea, [contenteditable]")) return;
  const key = event.key.toLowerCase();
  const shortcuts = { r: '[data-mark="hit"]', m: '[data-mark="miss"]', u: "[data-undo]" };
  const selector = /^[0-3]$/.test(key) ? `[data-checkout="${key}"], [data-visit="${key}"][aria-keyshortcuts]` : shortcuts[key];
  const control = selector && play.querySelector(selector);
  if (!control || control.disabled) return;
  event.preventDefault();
  control.click();
});

window.addEventListener("hashchange", () => {
  if (location.hash !== "#main") route();
});
function drawBoard() {
  const canvas = document.querySelector("#board");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const order = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const active = [20, 16, 8, 12, 10, 4];
  const step = Math.PI / 10;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  function circle(radius, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }
  function arcBand(inner, outer, angle, fill) {
    ctx.beginPath();
    ctx.arc(0, 0, outer, angle - step / 2, angle + step / 2);
    ctx.arc(0, 0, inner, angle + step / 2, angle - step / 2, true);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = "#27261b";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  circle(394, "#0e100c", "#534631", 3);
  circle(382, "#191a14", "#3b3628", 2);
  circle(363, null, "#4a4030");
  order.forEach((number, index) => {
    const angle = -Math.PI / 2 + index * step;
    const inner = index % 2 ? "#a38e66" : "#313228";
    const multiplier = index % 2 ? "#3d5745" : "#704138";
    arcBand(0, 194, angle, inner);
    arcBand(194, 210, angle, multiplier);
    arcBand(210, 306, angle, inner);
    arcBand(306, 327, angle, active.includes(number) ? "#d1a459" : multiplier);
    ctx.fillStyle = active.includes(number) ? "#ebc778" : "#b2a385";
    ctx.font = `${active.includes(number) ? "700" : "500"} 30px system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(number, Math.cos(angle) * 349, Math.sin(angle) * 349);
  });
  circle(327, null, "#776549", 2);
  circle(306, null, "#8b7451", 1.3);
  circle(32, "#435645", "#8f7850", 1.5);
  circle(13, "#854838", "#b8935a", 1.5);
}
drawBoard();
route({ focus: false });
