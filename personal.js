const PersonalTraining = (() => {
  "use strict";
  const path = "#trainingen/mijn-trajecten";
  const kinds = ["exercise", "plan", "result", "measure"];
  const ownKey = /^\w[\w-]{0,79}$/;
  const dayLength = 86_400_000;
  const empty = () => ({ exercise: [], plan: [], result: [], measure: [] });
  const html = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
  const number = new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 });
  const integer = (value, min, max) => Number.isInteger(Number(value)) && String(value).trim() !== "" &&
    Number(value) >= min && Number(value) <= max;
  const available = ["bingo","rescue","sprint","wissel","leg","koudedoubles",
    "groepering","blokkade","scorerace","burenlek","scoringsvloer","scorecontract", ...TargetDrills.keys("singles"), ...TargetDrills.keys("bull")];
  const segment = /^(?:[SDT](?:[1-9]|1\d|20)|25|BULL)$/;
  const label = value => value === "BULL" ? "Bull (50)" : value === "25" ? "Buitenbull (25)" : value;
  const localDay = (date = new Date()) => {
    const d = new Date(date);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  };
  const dayIndex = value => Date.parse(value + "T00:00:00Z") / dayLength;
  function weekOf(plan, date) {
    return Math.floor((dayIndex(localDay(date)) - dayIndex(plan.start)) / 7) + 1;
  }
  function parseExercise(form) {
    const title = form.get("title").trim();
    const goal = form.get("goal").trim();
    const metric = form.get("metric");
    const count = Number(form.get("count"));
    const targets = form.get("targets").toUpperCase().split(/[\s,;]+/).filter(Boolean);
    if (!title || !goal || title.length > 70 || goal.length > 160) throw Error("Geef je training een naam en een doel.");
    const accuracy = metric === "accuracy";
    if (!accuracy && metric !== "points") throw Error("Kies wat je wilt meten.");
    if (!integer(count, 1, accuracy ? 120 : 60)) throw Error(accuracy ? "Kies 1 tot 120 pijlen." : "Kies 1 tot 60 beurten.");
    if ((accuracy && !targets.length) || targets.length > 12 || targets.some(target => !segment.test(target))) {
      throw Error("Gebruik maximaal 12 geldige bordvakken, zoals D16, T20, S19, 25 of BULL. Trefpercentage vraagt minstens één bordvak.");
    }
    return { title, goal, metric, count, targets };
  }
  function parsePlan(form, ownExercises) {
    const title = form.get("title").trim();
    const goal = form.get("goal").trim();
    const start = form.get("start");
    const weeks = Number(form.get("weeks"));
    const frequency = Number(form.get("frequency"));
    const baseline = form.get("baseline");
    const target = form.get("target");
    const choices = form.getAll("choice");
    const valid = new Set([...available.map(id => "tdf:" + id), ...ownExercises.map(item => "own:" + item.id)]);
    if (!title || !goal || title.length > 70 || goal.length > 160) throw Error("Geef je traject een naam en een doel.");
    if (!/^\d{4}-\d\d-\d\d$/.test(start) || !Number.isFinite(dayIndex(start))) throw Error("Kies een geldige startdatum.");
    if (!integer(weeks, 1, 26) || !integer(frequency, 1, 7)) throw Error("Kies 1 tot 26 weken en 1 tot 7 trainingsdagen per week.");
    if (!choices.length || choices.some(choice => !valid.has(choice))) throw Error("Kies minstens één oefening uit de lijst.");
    if ([baseline, target].some(value => value !== "" && (!Number.isFinite(Number(value)) || value <= 0 || value > 167))) {
      throw Error("Vul een 501-gemiddelde tussen 0 en 167 in.");
    }
    return { title, goal, start, weeks, frequency, choices, baseline: baseline === "" ? null : Number(baseline),
      target: target === "" ? null : Number(target) };
  }
  const average501 = counts => (501 * 3 * counts.length) / counts.reduce((sum, count) => sum + count, 0);
  function summarizeExercise(exercise, entries) {
    if (exercise.metric === "points") {
      return { score: entries.reduce((sum, points) => sum + points, 0) / entries.length };
    }
    const targets = {};
    entries.forEach((hit, index) => {
      const target = exercise.targets[index % exercise.targets.length];
      const stats = targets[target] ??= { hits: 0, count: 0 };
      stats.count++;
      stats.hits += Number(hit);
    });
    const hits = entries.filter(Boolean).length;
    return { hits, score: 100 * hits / entries.length, targets };
  }
  function planDays(plan, progress) {
    const dates = new Set();
    for (const record of progress.records) {
      if (plan.choices.includes("tdf:" + record.mode)) dates.add(localDay(record.date));
    }
    for (const record of progress.personal.result) {
      if (plan.choices.includes("own:" + record.exercise)) dates.add(localDay(record.date));
    }
    if (plan.advice?.measureInSession) {
      for (const measure of progress.personal.measure) {
        if (measure.plan === plan.id && measure.start === plan.start && measure.week === weekOf(plan, measure.date) &&
            (plan.frequency > 1 || measure.week % 2 === 1)) dates.add(localDay(measure.date));
      }
    }
    const days = Array(plan.weeks).fill(0);
    for (const date of dates) {
      const week = Math.floor((dayIndex(date) - dayIndex(plan.start)) / 7);
      if (week >= 0 && week < days.length) days[week]++;
    }
    return days;
  }
  const resultValue = result => number.format(result.score) + (result.metric === "accuracy" ? "%" : " per beurt");
  const dateLabel = date => new Date(date).toLocaleDateString("nl-BE");
  const newest = entries => [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const href = (section, id) => path + "/" + section + (id ? "/" + encodeURIComponent(id) : "");
  const link = (url, text, cls = "button") => '<a class="' + cls + '" href="' + url + '">' + html(text) + '</a>';
  const field = (name, title, type, value, options = "") =>
    '<label>' + title + '<input name="' + name + '" type="' + type + '" value="' + html(value) + '" ' + options + '></label>';
  const inputText = (name, title, value, max) => field(name, title, "text", value, "maxlength=" + max + " required");
  const inputInt = (name, title, value, min, max) => field(name, title, "number", value, "min=" + min + " max=" + max + " required");
  const itemsByTitle = items => [...items].sort((a, b) => a.title.localeCompare(b.title, "nl-BE"));
  const match = (items, id) => items.find(item => item.id === id);
  function progressMarkup(personal) {
    const results = newest(personal.result);
    const measures = newest(personal.measure);
    if (!results.length && !measures.length) return "";
    const row = (title, value, date) => '<li><div><strong>' + html(title) + '</strong><span>' + dateLabel(date) +
      '</span></div><span class="item-score">' + html(value) + '</span></li>';
    return '<section class="panel"><h2>Eigen trainingen en 501-metingen</h2><ul class="history-list">' +
      [...results.map(result => ({ ...result, value: resultValue(result) })), ...measures.map(measure => ({
        ...measure, title: (match(personal.plan, measure.plan)?.title ?? "Traject") + " · 501 · week " + measure.week,
        value: number.format(average501(measure.counts))
      }))].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).map(item => row(item.title, item.value, item.date)).join("") +
      '</ul>' + link(path, "Naar mijn trajecten", "text-link") + '</section>';
  }

  function exerciseForm(exercise) {
    return '<form class="panel personal-form" data-form="exercise" data-id="' + html(exercise?.id) + '">' +
      inputText("title", "Naam", exercise?.title, 70) + inputText("goal", "Wat wil je verbeteren?", exercise?.goal, 160) +
      '<label>Meting<select name="metric"><option value="accuracy">Trefpercentage per bordvak</option><option value="points"' +
      (exercise?.metric === "points" ? ' selected' : '') + '>Gemiddelde per beurt</option></select></label>' +
      inputInt("count", "Aantal pijlen of beurten", exercise?.count ?? 30, 1, 120) +
      field("targets", "Bordvakken (bv. D16, D8 of T20)", "text", exercise?.targets.join(", "), "maxlength=90") +
      '<p class="hint">De app wisselt de gekozen bordvakken in de ingevoerde volgorde af. Voor vrij scoren mag je dit veld leeg laten.</p>' +
      '<button class="button primary" type="submit">Training bewaren</button></form>';
  }

  const advisorLevels = { start: "Start", groei: "Groei", uitdaging: "Uitdaging" };
  const advisorGoals = {
    singles: {
      label: "Gerichter singles raken",
      plans: {
        start: ["singleroute", "singleswitch", "routekraker", "burenlek"],
        groei: ["singleswitch", "singleroute", "routekraker", "burenlek"],
        uitdaging: ["routekraker", "singleswitch", "singleroute", "burenlek"]
      },
      reason: "Je traint welke single je dubbel klaarzet, het wisselen van vak en het herstellen van een afwijkende route."
    },
    bull: {
      label: "Gerichter trainen op bull en buitenbull",
      plans: {
        start: ["bullcontrole", "bullwissel", "bullkans", "singleroute"],
        groei: ["bullwissel", "bullcontrole", "bullkans", "singleroute"],
        uitdaging: ["bullkans", "bullwissel", "bullcontrole", "routekraker"]
      },
      reason: "Je meet 25 en 50 apart, oefent de wissel tussen de zones en gebruikt de bull als eindpijl."
    },
    doubles: {
      label: "Meer dubbels raken",
      plans: {
        start: ["koudedoubles", "bingo", "rescue", "wissel"],
        groei: ["koudedoubles", "wissel", "sprint", "leg"],
        uitdaging: ["leg", "sprint", "wissel", "koudedoubles"]
      },
      reason: "Je oefent op trefzekerheid op dubbels en leert die onder wisselende druk te raken."
    },
    scoring: {
      label: "Hoger en constanter scoren",
      plans: {
        start: ["groepering", "scoringsvloer", "burenlek", "scorecontract"],
        groei: ["scoringsvloer", "burenlek", "scorecontract", "blokkade"],
        uitdaging: ["blokkade", "scoringsvloer", "scorerace", "scorecontract"]
      },
      reason: "Je werkt aan je precisie op hoge nummers en het optrekken van je zwakste beurten."
    },
    average: {
      label: "Mijn 501-gemiddelde verhogen",
      plans: {
        start: ["groepering", "koudedoubles", "scoringsvloer", "rescue"],
        groei: ["scoringsvloer", "koudedoubles", "burenlek", "sprint"],
        uitdaging: ["blokkade", "leg", "scoringsvloer", "sprint"]
      },
      reason: "Je combineert scoren en uitgooien. Vergelijk metingen van drie uitgespeelde 501-legs om je gemiddelde op te volgen."
    }
  };
  const sessionBudgets = {
    15: { warmup: 2, finish: 1, maxBlocks: 1 },
    30: { warmup: 4, finish: 2, maxBlocks: 2 },
    60: { warmup: 6, finish: 4, maxBlocks: 4 }
  };
  const trainingMinutes = { bingo: 6, rescue: 6, singleroute: 6, wissel: 12, blokkade: 12 };
  const defaultAdvisor = { goal: "average", level: "groei", frequency: 3, weeks: 6, minutes: 30, baseline: "", target: "", measureInSession: false };

  function advise(settings) {
    const goal = Object.hasOwn(advisorGoals, settings.goal) ? advisorGoals[settings.goal] : null;
    if (!goal || !Object.hasOwn(advisorLevels, settings.level)) throw Error("Kies een doel en een niveau.");
    if (!integer(settings.frequency, 1, 7) || !integer(settings.weeks, 1, 26) || !Object.hasOwn(sessionBudgets, settings.minutes)) {
      throw Error("Kies een geldige looptijd, trainingsfrequentie en beschikbare tijd.");
    }
    const { frequency, weeks, minutes, level } = settings;
    let baseline = null;
    let target = null;
    if (settings.goal === "average") {
      for (const value of [settings.baseline, settings.target]) {
        if (value !== "" && (!Number.isFinite(Number(value)) || value <= 0 || value > 167)) {
          throw Error("Vul een 501-gemiddelde in van meer dan 0 tot 167.");
        }
      }
      baseline = settings.baseline === "" ? null : Number(settings.baseline);
      target = settings.target === "" ? null : Number(settings.target);
      if (baseline !== null && target !== null && target <= baseline) {
        throw Error("Kies een doelgemiddelde boven je huidige gemiddelde.");
      }
    }
    const title = baseline !== null && target !== null
      ? "Van " + number.format(baseline) + " naar " + number.format(target) + " gemiddeld" : goal.label;
    return { title, goal: goal.label, start: localDay(), weeks, frequency, baseline, target,
      choices: goal.plans[level].map(id => "tdf:" + id),
      advice: { level, minutes, reason: goal.reason, goal: settings.goal,
        measureInSession: settings.goal === "average" && minutes === 60 && settings.measureInSession } };
  }

  function sessionSchedule(plan, week) {
    const { minutes, measureInSession } = plan.advice;
    const budget = sessionBudgets[minutes];
    const availableMinutes = minutes - budget.warmup - budget.finish;
    const modes = plan.choices.filter(choice => choice.startsWith("tdf:")).map(choice => choice.slice(4));
    return Array.from({ length: plan.frequency }, (_, day) => {
      if (measureInSession && minutes === 60 && day === plan.frequency - 1 && (plan.frequency > 1 || week % 2 === 1)) {
        return { measure: true, blocks: [], spare: 0 };
      }
      const offset = ((week - 1) * plan.frequency + day) % modes.length;
      const ordered = [...modes.slice(offset), ...modes.slice(0, offset)];
      const blocks = [];
      let spare = availableMinutes;
      for (const mode of ordered) {
        if (blocks.length === budget.maxBlocks) break;
        const duration = trainingMinutes[mode] ?? 10;
        if (duration > spare) continue;
        blocks.push({ mode, duration });
        spare -= duration;
      }
      return { measure: false, blocks, spare };
    });
  }

  function scheduleMarkup(plan, week, preview = false) {
    const { advice } = plan;
    if (!advice?.goal || !Object.hasOwn(sessionBudgets, advice.minutes)) return "";
    const budget = sessionBudgets[advice.minutes];
    const availableMinutes = advice.minutes - budget.warmup - budget.finish;
    if (!plan.choices.some(choice => choice.startsWith("tdf:"))) return "";
    const sessions = sessionSchedule(plan, week).map(({ measure, blocks, spare }, index) => {
      const content = measure
        ? '<li>Max. ' + availableMinutes + ' min · drie volledige 501-legs met double-out. Vul het aantal pijlen in bij 501-meting zodra de drie legs af zijn.</li>'
        : blocks.map(({ mode, duration }) => '<li>' + duration + ' min · ' + (preview
          ? html(Training.modes[mode].title)
          : link('#speel/' + mode, Training.modes[mode].title, 'text-link')) + '</li>').join('') +
          (spare ? '<li>' + spare + ' min speling</li>' : '');
      return '<li><strong>Sessie ' + (index + 1) + '</strong><ul><li>' + budget.warmup + ' min inspelen</li>' +
        content + '<li>' + budget.finish + ' min afronden</li></ul></li>';
    });
    return '<section class="panel"><h2>Planning voor week ' + week + '</h2><p class="hint">Speel de oefeningen op niveau ' +
      html(advisorLevels[advice.level]) + '. Pas de volgorde aan als dat beter uitkomt. De tijden zijn schattingen.</p><ol>' +
      sessions.join('') + '</ol></section>';
  }

  function advisorForm(values) {
    const select = (name, title, options, value) => '<label>' + title + '<select name="' + name + '">' +
      Object.entries(options).map(([key, text]) => '<option value="' + key + '"' +
        (String(value) === key ? ' selected' : '') + '>' + html(text) + '</option>').join("") + '</select></label>';
    return '<p>Beantwoord een paar vragen en krijg een voorstel uit de oefeningen van TDF Trainings Lab.</p>' +
      '<form class="panel personal-form" data-form="advisor">' +
      select("goal", "Wat wil je verbeteren?", Object.fromEntries(Object.entries(advisorGoals).map(([id, goal]) => [id, goal.label])), values.goal) +
      select("level", "Welk niveau past bij jou?", advisorLevels, values.level) +
      '<div class="personal-fields">' + inputInt("frequency", "Trainingsdagen per week", values.frequency, 1, 7) +
      inputInt("weeks", "Aantal weken", values.weeks, 1, 26) +
      select("minutes", "Tijd per trainingsdag", Object.fromEntries(Object.keys(sessionBudgets).map(minutes => [minutes, minutes + " minuten"])), values.minutes) + '</div>' +
      '<fieldset class="personal-options" data-advisor-average' + (values.goal === "average" ? '' : ' hidden disabled') +
      '><legend>501-gemiddelde (optioneel)</legend><div class="personal-fields">' +
      field("baseline", "Huidig gemiddelde", "number", values.baseline, 'min="0.1" max="167" step="0.1"') +
      field("target", "Doelgemiddelde", "number", values.target, 'min="0.1" max="167" step="0.1"') + '</div></fieldset>' +
      '<fieldset class="personal-options" data-advisor-measure' + (values.goal === "average" && values.minutes === 60 ? '' : ' hidden disabled') +
      '><legend>501-meting binnen je sessie</legend><label class="personal-choice"><input type="checkbox" name="measureInSession"' +
      (values.measureInSession ? ' checked' : '') + '> Plan drie 501-legs als hoofdblok</label>' +
      '<p class="hint">De meting vervangt je laatste sessie van de week. Bij één sessie per week wissel je meting en training af.</p></fieldset>' +
      '<button class="button primary" type="submit">Maak een voorstel</button></form>';
  }

  function adviceSummary(advice) {
    const level = advisorLevels[advice.level] ?? "";
    return '<section class="panel"><h2>Trainingsadvies</h2><p><strong>' + html(level) + ' · ' +
      html(advice.minutes) + ' min beschikbaar per trainingsdag</strong></p><p>' + html(advice.reason) +
      '</p><p class="hint">Wissel de oefeningen af. Je hoeft ze niet allemaal op dezelfde dag te spelen.</p></section>';
  }

  function planForm(plan, exercises, preset, proposal) {
    const blank = preset ? { title: "Van 50 naar 70 gemiddeld", goal: "Mijn 501-gemiddelde verhogen van 50 naar 70.",
      start: localDay(), weeks: 8, frequency: 3, baseline: 50, target: 70,
      choices: advisorGoals.average.plans.groei.map(id => "tdf:" + id) } : {
      start: localDay(), weeks: 4, frequency: 3, choices: []
    };
    const values = plan ?? proposal ?? blank;
    const choice = (id, title) => '<label class="personal-choice"><input type="checkbox" name="choice" value="' +
      html(id) + '"' + (values.choices.includes(id) ? " checked" : "") + '> ' + html(title) + '</label>';
    return '<form class="panel personal-form" data-form="plan" data-id="' + html(plan?.id) + '">' +
      inputText("title", "Naam", values.title, 70) + inputText("goal", "Doel", values.goal, 160) +
      '<div class="personal-fields">' + field("start", "Startdatum", "date", values.start, "required") +
      inputInt("weeks", "Aantal weken", values.weeks, 1, 26) +
      inputInt("frequency", "Trainingsdagen per week", values.frequency, 1, 7) + '</div>' +
      '<div class="personal-fields">' +
      field("baseline", "501-startgemiddelde (optioneel)", "number", values.baseline, 'min="0.1" max="167" step="0.1"') +
      field("target", "501-doelgemiddelde (optioneel)", "number", values.target, 'min="0.1" max="167" step="0.1"') + '</div>' +
      '<fieldset class="personal-options"><legend>Oefeningen in dit traject</legend><div>' +
      available.map(id => choice("tdf:" + id, Training.modes[id].title)).join("") +
      itemsByTitle(exercises).map(item => choice("own:" + item.id, item.title + " · eigen training")).join("") +
      '</div></fieldset><button class="button primary" type="submit">Traject bewaren</button></form>';
  }

  function planView(plan, progress) {
    const personal = progress.personal;
    const days = planDays(plan, progress);
    const current = weekOf(plan, new Date());
    const measures = personal.measure.filter(item => item.plan === plan.id);
    const measureFor = week => measures.find(item => item.week === week && item.start === plan.start);
    const latest = measures.filter(item => item.start === plan.start && item.week <= plan.weeks).sort((a, b) => b.week - a.week)[0];
    const options = days.map((_, index) => index + 1).filter(week => week <= current);
    const exercises = plan.choices.map(choice => {
      const id = choice.slice(4);
      if (choice.startsWith("tdf:")) return link("#speel/" + id, Training.modes[id].title);
      const item = match(personal.exercise, id);
      return item ? link(href("training", id), item.title) : "";
    });
    const info = '<div class="personal-meta">' + plan.weeks + ' weken · ' + plan.frequency + ' trainingsdagen per week</div>';
    return '<p>' + html(plan.goal) + '</p>' + info + (plan.advice ? adviceSummary(plan.advice) : '') +
      scheduleMarkup(plan, Math.max(1, Math.min(current, plan.weeks))) +
      '<section class="panel"><h2>Mijn oefeningen</h2><div class="personal-actions">' +
      exercises.join("") + '</div><p class="hint">Een trainingsdag telt zodra je minstens één oefening uit dit traject afrondt' +
      (plan.advice?.measureInSession ? ' of een geplande 501-meting op die dag bewaart.' : '.') + '</p></section>' +
      '<section class="panel"><h2>Weekoverzicht</h2><div class="stats-table"><table><thead><tr><th scope="col">Week</th><th scope="col">Trainingsdagen</th>' +
      '<th scope="col">501-gemiddelde</th></tr></thead><tbody>' + days.map((count, index) => {
        const week = index + 1;
        const measure = measureFor(week);
        return '<tr><th scope="row">' + week + (week === current ? ' · deze week' : '') + '</th><td>' +
          count + ' / ' + plan.frequency + '</td><td>' +
          (measure ? number.format(average501(measure.counts)) : '—') + '</td></tr>';
      }).join("") + '</tbody></table></div>' +
      '<p class="hint">' + [
        plan.baseline === null ? "" : "Startwaarde " + number.format(plan.baseline),
        plan.target === null ? "" : "Doel " + number.format(plan.target),
        latest ? "Laatste meting " + number.format(average501(latest.counts)) : ""
      ].filter(Boolean).join(" · ") + '</p></section>' +
      '<section class="panel"><h2>501-meting</h2>' +
      '<p>Speel drie volledige 501-legs met double-out. Vul het aantal pijlen per leg in. Een bust telt als drie pijlen. Tel bij je uitgooi alleen de werkelijk gegooide pijlen.</p>' +
      (options.length ? '<form class="personal-form" data-form="measure" data-id="' + html(plan.id) + '">' +
        '<label>Week<select name="week">' + options.map(week => '<option value="' + week + '"' +
          (week === options.at(-1) ? " selected" : "") + '>Week ' + week + (measureFor(week) ? " · meting bewaard" : "") + '</option>').join("") + '</select></label>' +
        '<div class="personal-fields">' + [1,2,3].map(leg => inputInt("leg" + leg, "Pijlen in leg " + leg, "", 9, 999)).join("") +
        '</div><p class="hint">Een nieuwe meting voor dezelfde week vervangt de vorige.</p><button class="button primary" type="submit">501-meting bewaren</button></form>' :
        '<p class="hint">Je kunt een eerste meting toevoegen vanaf de startdatum.</p>') + '</section>';
  }
  function exerciseView(exercise, personal, session) {
    const history = newest(personal.result.filter(item => item.exercise === exercise.id)).slice(0, 10);
    const metric = exercise.metric === "accuracy" ? "pijlen" : "beurten";
    const details = exercise.count + " " + metric + (exercise.targets.length ? " · " + exercise.targets.map(label).join(", ") : "");
    let play = '<button class="button primary" type="button" data-own-action="start">Start training</button>';
    if (session) {
      const active = session.exercise;
      const entries = session.entries;
      const done = entries.length === active.count;
      const target = active.targets[entries.length % active.targets.length];
      const score = entries.length ? summarizeExercise(active, entries) : null;
      const stat = entries.length ? resultValue({score:score.score, metric:active.metric}) : "—";
      play = '<p>' + entries.length + ' / ' + active.count + ' afgewerkt · ' + stat + '</p>' +
        '<progress value="' + entries.length + '" max="' + active.count + '" aria-label="Afgewerkte worpen"></progress>' +
        (done ? '<h3>Training afgerond</h3><p>' + stat + '</p>' +
          (score.targets ? '<ul>' + Object.entries(score.targets).map(([id, stats]) =>
            '<li>' + html(label(id)) + ' · ' + stats.hits + ' / ' + stats.count + ' geraakt</li>').join("") + '</ul>' : '') +
          '<button type="button" class="button primary" data-own-action="save">Resultaat bewaren</button>' :
          (target ? '<p class="personal-target">' + html(label(target)) + '</p>' : '') +
          (active.metric === "accuracy" ? '<div class="personal-actions"><button type="button" class="button primary" data-own-action="hit">Raak</button>' +
            '<button type="button" class="button" data-own-action="miss" data-mark="miss">Mis</button></div>' :
            '<form class="personal-form" data-form="points">' +
            inputInt("points", "Score met drie pijlen", "", 0, 180) +
            '<button class="button primary" type="submit">Beurt toevoegen</button></form>')) +
        '<div class="personal-actions personal-tools"><button type="button" class="button" data-own-action="undo"' +
        (entries.length ? '' : ' disabled') + '>Laatste invoer herstellen</button><button type="button" class="button" data-own-action="discard">Sessie afbreken</button></div>';
    }
    return '<p>' + html(exercise.goal) + '</p><div class="personal-meta">' + html(details) + '</div>' +
      '<section class="panel" aria-label="Oefening spelen">' + play + '</section>' +
      (history.length ? '<section class="panel"><h2>Vorige resultaten</h2><ul class="history-list">' +
        history.map(result => '<li><div><strong>' + dateLabel(result.date) + '</strong><span>' +
          result.count + (result.metric === "accuracy" ? ' pijlen' : ' beurten') + '</span></div><span class="item-score">' +
          resultValue(result) + '</span></li>').join("") + '</ul></section>' : '');
  }
  function list(personal) {
    const cards = (items, kind, emptyText) => items.length ? '<ul class="personal-list">' +
      itemsByTitle(items).map(item => '<li>' + link(href(kind, item.id), item.title, "category-link") + '</li>').join("") +
      '</ul>' : '<p class="hint">' + emptyText + '</p>';
    return '<div class="personal-actions">' + link(href("trajectadviseur"), "Trajectadviseur", "button primary") +
      link(href("nieuw-traject"), "Nieuw traject") +
      link(href("nieuw-traject-50-70"), "Start met 50 → 70") + link(href("nieuwe-training"), "Eigen training maken") + '</div>' +
      '<section class="panel"><h2>Verbetertrajecten</h2>' + cards(personal.plan, "traject", "Je hebt nog geen verbetertraject.") + '</section>' +
      '<section class="panel"><h2>Eigen trainingen</h2>' + cards(personal.exercise, "training", "Je hebt nog geen eigen training.") + '</section>';
  }

  function mount(root, getProgress, save, announce) {
    const drafts = new Map();
    const status = root.querySelector("#personal-status");
    const title = root.querySelector("#personal-title");
    const body = root.querySelector("#personal-content");
    let hash, selected, page, busy = false;
    let advisorInputs = { ...defaultAdvisor };
    let proposal = null;
    const showError = error => {
      status.textContent = error.message === "conflict"
        ? "Deze gegevens zijn intussen gewijzigd. Vernieuw de pagina en probeer opnieuw."
        : error.message;
    };
    function render(nextHash) {
      hash = nextHash;
      status.textContent = "";
      const personal = getProgress().personal;
      let [view, id] = hash.slice(path.length + 1).split("/");
      if (id && !ownKey.test(id)) id = "";
      page = view;
      selected = match(view === "traject" || view === "traject-bewerken" ? personal.plan : personal.exercise, id);
      const back = root.querySelector("#personal-back");
      back.href = view ? path : "#trainingen";
      back.textContent = view ? "Naar mijn trajecten" : "Naar trainingen";
      if (view === "trajectadviseur") {
        title.textContent = "Trajectadviseur";
        body.innerHTML = advisorForm(advisorInputs);
      } else if (view === "trajectvoorstel" && proposal) {
        title.textContent = "Jouw trajectvoorstel";
        body.innerHTML = link(href("trajectadviseur"), "Keuzes aanpassen", "text-link") +
          adviceSummary(proposal.advice) + scheduleMarkup(proposal, 1, true) + '<p>Pas de oefeningen of weekplanning aan en bewaar daarna je traject.</p>' +
          planForm(null, personal.exercise, false, proposal);
      } else if (view === "training" && selected) {
        title.textContent = selected.title;
        body.innerHTML = link(href("training-bewerken", id), "Bewerk training", "text-link") +
          exerciseView(selected, personal, drafts.get(id));
      } else if (view === "traject" && selected) {
        title.textContent = selected.title;
        body.innerHTML = link(href("traject-bewerken", id), "Bewerk traject", "text-link") + planView(selected, getProgress());
      } else if (view === "nieuw-traject" || view === "nieuw-traject-50-70" || (view === "traject-bewerken" && selected)) {
        title.textContent = selected ? "Traject bewerken" : "Nieuw verbetertraject";
        body.innerHTML = planForm(selected, personal.exercise, view === "nieuw-traject-50-70");
      } else if (view === "nieuwe-training" || (view === "training-bewerken" && selected)) {
        title.textContent = selected ? "Training bewerken" : "Eigen training maken";
        body.innerHTML = exerciseForm(selected);
      } else {
        title.textContent = "Mijn trajecten";
        body.innerHTML = list(personal);
        if (view) status.textContent = "Deze training of dit traject is niet beschikbaar op je account.";
      }
    }
    async function persist(kind, entry, previous, success) {
      const source = hash;
      busy = true;
      body.inert = true;
      try {
        if (await save(kind, entry, previous) && location.hash === source) success();
      } catch (error) {
        if (location.hash === source) showError(error);
      } finally {
        busy = false;
        body.inert = false;
      }
    }
    function changeDraft(session, selector) {
      render(hash);
      if (session.entries.length === session.exercise.count) selector = '[data-own-action="save"]';
      body.querySelector(selector)?.focus({ preventScroll: true });
      announce(session.entries.length + " van " + session.exercise.count + " ingevuld.");
    }
    root.addEventListener("change", event => {
      const control = event.target;
      const form = control.form;
      if (form?.dataset.form !== "advisor" || !["goal", "minutes"].includes(control.name)) return;
      const average = form.elements.goal.value === "average";
      const group = form.querySelector("[data-advisor-average]");
      const measure = form.querySelector("[data-advisor-measure]");
      group.hidden = group.disabled = !average;
      measure.hidden = measure.disabled = !average || form.elements.minutes.value !== "60";
    });
    root.addEventListener("submit", event => {
      event.preventDefault();
      if (busy) return;
      const form = event.target;
      const values = new FormData(form);
      try {
        if (form.dataset.form === "advisor" && page === "trajectadviseur") {
          const settings = { goal: values.get("goal"), level: values.get("level"), weeks: Number(values.get("weeks")),
            frequency: Number(values.get("frequency")), minutes: Number(values.get("minutes")),
            baseline: values.get("baseline") ?? "", target: values.get("target") ?? "", measureInSession: values.has("measureInSession") };
          advisorInputs = settings;
          proposal = advise(settings);
          location.hash = href("trajectvoorstel");
          return;
        }
        if (form.dataset.form === "exercise" || form.dataset.form === "plan") {
          const kind = form.dataset.form;
          const previous = selected;
          const parsed = kind === "exercise" ? parseExercise(values) : parsePlan(values, getProgress().personal.exercise);
          const entry = { ...parsed, id: previous?.id ?? crypto.randomUUID(), revision: crypto.randomUUID() };
          if (kind === "plan") {
            const suggested = page === "nieuw-traject-50-70" ? advise(defaultAdvisor) :
              page === "trajectvoorstel" ? proposal : previous;
            if (suggested?.advice) entry.advice = suggested.advice;
            if (entry.advice?.goal) {
              entry.choices = [...suggested.choices.filter(choice => parsed.choices.includes(choice)),
                ...parsed.choices.filter(choice => !suggested.choices.includes(choice))];
            }
          }
          persist(kind, entry, previous, () => {
            if (page === "trajectvoorstel") proposal = null;
            location.hash = href(kind === "exercise" ? "training" : "traject", entry.id);
          });
          return;
        }
        if (form.dataset.form === "measure" && page === "traject" && selected) {
          const week = Number(values.get("week"));
          const counts = [1, 2, 3].map(leg => Number(values.get("leg" + leg)));
          if (!integer(week, 1, Math.min(selected.weeks, weekOf(selected, new Date()))) ||
              counts.some(count => !integer(count, 9, 999))) throw Error("Kies een gestarte week en vul voor elke leg het aantal pijlen in (9 tot 999).");
          const entry = { id: selected.id + "-" + selected.start + "-" + week, plan: selected.id, start: selected.start,
            week, counts, date: new Date().toISOString() };
          persist("measure", entry, null, () => {
            render(hash);
            status.textContent = "501-meting voor week " + week + " bewaard.";
          });
          return;
        }
        const draft = drafts.get(selected?.id);
        if (form.dataset.form === "points" && draft?.exercise.metric === "points" && draft.entries.length < draft.exercise.count) {
          const value = values.get("points");
          if (!integer(value, 0, 180) || !Training.isVisitScore(Number(value))) {
            throw Error("Vul een mogelijke score met drie pijlen in.");
          }
          draft.entries.push(Number(value));
          changeDraft(draft, '[name="points"]');
        }
      } catch (error) { showError(error); }
    });
    root.addEventListener("click", event => {
      const action = event.target.closest("[data-own-action]")?.dataset.ownAction;
      if (!action || busy || page !== "training" || !selected) return;
      const key = selected.id;
      if (action === "start") {
        const session = { id: crypto.randomUUID(), exercise: selected, entries: [] };
        drafts.set(key, session);
        changeDraft(session, selected.metric === "accuracy" ? '[data-own-action="hit"]' : '[name="points"]');
        return;
      }
      const session = drafts.get(key);
      if (!session) return;
      if (action === "discard") {
        if (!window.confirm("Wil je deze sessie afbreken? Het resultaat wordt niet bewaard.")) return;
        drafts.delete(key);
        render(hash);
        body.querySelector('[data-own-action="start"]').focus({ preventScroll: true });
      } else if (action === "save" && session.entries.length === session.exercise.count) {
        const exercise = session.exercise;
        const entry = { id: session.id, exercise: key, title: exercise.title, metric: exercise.metric,
          count: exercise.count, ...summarizeExercise(exercise, session.entries), date: new Date().toISOString() };
        persist("result", entry, null, () => {
          drafts.delete(key);
          render(hash);
          status.textContent = "Resultaat bewaard.";
        });
      } else if (action === "undo" || (session.exercise.metric === "accuracy" &&
          (action === "hit" || action === "miss") && session.entries.length < session.exercise.count)) {
        if (action === "undo") session.entries.pop();
        else session.entries.push(action === "hit");
        const next = session.exercise.metric === "accuracy"
          ? '[data-own-action="' + (action === "miss" ? "miss" : "hit") + '"]' : '[name="points"]';
        changeDraft(session, next);
      }
    });
    return { render, clear() {
      drafts.clear();
      hash = "";
      advisorInputs = { ...defaultAdvisor };
      proposal = null;
    } };
  }
  return { path, kinds, empty, mount, progressMarkup, average501, planDays, weekOf, parseExercise, parsePlan, summarizeExercise, advise };
})();
