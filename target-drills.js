"use strict";

const TargetDrills = (() => {
  const definitions = {
    singleroute: { title:"Zet je dubbel klaar", group:"singles", category:"Training", count:18, meta:"18 eerste pijlen",
      description:"Raak de single die je gewenste dubbel klaarzet.",
      goal:"Je krijgt een restscore en een einddubbel. Gooi één pijl op de single die je op die dubbel zet. Registreer het werkelijk geraakte vak." },
    singleswitch: { title:"Switch op commando", group:"singles", category:"Training", count:30, meta:"10 beurten",
      description:"Mik binnen één beurt op drie verschillende singles.",
      goal:"Volg de getoonde volgorde. Ook na een misser speel je de volgende pijl op het nieuwe doel. Na tien beurten zie je welke wissels het best lukken." },
    routekraker: { title:"Routekraker", group:"singles", category:"Spel", count:6, meta:"6 finishes",
      description:"Gooi uit op de opgegeven dubbel, ook als je eerste pijl afwijkt.",
      goal:"Gooi in maximaal drie pijlen uit op de opgegeven dubbel. Een geldige finish in twee pijlen levert 2 punten op, in drie pijlen 1 punt. Registreer elke pijl, ook als je afwijkt van de route." },
    bullcontrole: { title:"Bullcontrole", group:"bull", category:"Training", count:24, meta:"24 pijlen",
      description:"Meet je trefzekerheid op buitenbull en bull apart.",
      goal:"Gooi eerst 12 pijlen op buitenbull (25), daarna 12 op bull (50). Registreer waar elke pijl belandt. Het protocol is op elk niveau gelijk." },
    bullwissel: { title:"Van buiten naar binnen", group:"bull", category:"Training", count:27, meta:"9 beurten",
      description:"Wissel binnen een beurt tussen 25 en 50.",
      goal:"Volg negen patronen van drie pijlen. Registreer elke pijl en probeer zo veel mogelijk volledige reeksen te raken." },
    bullkans: { title:"Bull als laatste kans", group:"bull", category:"Spel", count:10, meta:"10 finishes",
      description:"Speel korte checkouts met bull als verplichte eindpijl.",
      goal:"Gooi in maximaal drie pijlen uit op bull (50). Twee pijlen leveren 2 punten op en drie pijlen 1 punt. Een buitenbull van 25 kan je beurt onherstelbaar maken." },
  };
  const finishes = new Set(["routekraker","bullkans"]);
  const bullPicker = new Set(["bullcontrole","bullwissel"]);
  const category = mode => Object.hasOwn(definitions, mode) ? definitions[mode].group : null;
  const keys = group => Object.keys(definitions).filter(mode => category(mode) === group);
  const doubleRoutes = {
    start: [[12,20],[9,16],[4,20],[8,16],[16,20],[3,16],[6,20],[7,16],[1,20]],
    groei: [[9,16],[15,10],[12,18],[7,8],[20,12],[17,6],[3,20],[13,14],[6,4],[11,16],[5,10],[16,8],[18,12],[8,18],[4,6],[19,14],[2,4],[14,20]],
    uitdaging: [[12,20],[17,11],[14,9],[19,5],[8,13],[16,7],[3,17],[1,19],[7,15],[5,3],[11,2],[13,14],[6,18],[4,11],[20,13],[2,15],[10,7],[18,17]],
  };
  const singles = {
    start: [20, 19, 18, 16, 14, 12, 8, 10],
    groei: [20, 7, 14, 3, 17, 11, 6, 13, 19, 8],
    uitdaging: [1, 17, 4, 16, 13, 7, 2, 18, 5, 12, 10, 6, 15, 9, 11, 3, 20, 8, 14, 19],
  };
  const bullSingles = {
    start: [20,16,12,10,8,4,18,14,6,2],
    groei: [11,17,7,19,9,13,15,16,5,12],
    uitdaging: [3,7,13,19,1,17,11,4,15,9],
  };
  const bullPatterns = {
    start: [["25","Bull","25"],["25","25","Bull"],["Bull","25","25"]],
    groei: [["25","Bull","25"],["Bull","25","Bull"],["25","Bull","Bull"]],
    uitdaging: [["Bull","Bull","25"],["Bull","25","Bull"],["25","Bull","Bull"]],
  };
  const display = dart => dart === "25" ? "Buitenbull · 25" : dart === "Bull" ? "Bull · 50" : dart === "0" ? "Buiten beide / mis" : dart;
  const levelText = (mode, level) => {
    if (mode === "bullcontrole") return "Vaste meting: 12 op 25 en 12 op 50";
    if (mode === "singleswitch") return {start:"Vertrouwde singles",groei:"Wissels over het hele bord",uitdaging:"Twintig verschillende doelvakken"}[level];
    if (mode === "bullwissel") return {start:"Twee buitenbulls per reeks",groei:"Afwisselende patronen",uitdaging:"Twee bulls per reeks"}[level];
    return {start:"Route zichtbaar",groei:mode === "singleroute" ? "Oplossing na je worp" : "Hint na een afwijkende pijl",uitdaging:"Zelf rekenen zonder routehint"}[level];
  };
  function getTask(mode, level, count) {
    if (mode === "bullcontrole") return { target: count < 12 ? "25" : "Bull" };
    if (mode === "bullwissel") {
      const patterns = bullPatterns[level];
      const pattern = patterns[Math.floor(count / 3) % patterns.length];
      return { pattern, target: pattern[count % 3] };
    }
    if (mode === "singleswitch") {
      const pool = singles[level];
      const start = Math.floor(count / 3) * 3;
      const pattern = [0,1,2].map(offset => "S" + pool[(start + offset) % pool.length]);
      return { pattern, target: pattern[count % 3] };
    }
    if (mode === "bullkans") {
      const single = bullSingles[level][count % bullSingles[level].length];
      return { target:"S" + single, finish:"Bull", finishPoints:50, start:50 + single };
    }
    const [single, double] = doubleRoutes[level][count % doubleRoutes[level].length];
    return { target:"S" + single, finish:"D" + double, finishPoints:double * 2, start:single + double * 2 };
  }
  function visit(task, darts, scores) {
    let remaining = task.start;
    for (const dart of darts) {
      remaining -= scores[dart];
      if (remaining === 0 && dart === task.finish) return { remaining, outcome:"finish" };
      if (remaining <= 1) return { remaining:task.start, outcome:"bust" };
      if (remaining < task.finishPoints) return { remaining, outcome:"wrong-route" };
    }
    return { remaining, outcome:darts.length === 3 ? "miss" : null };
  }
  function inspect(session, scores) {
    const {mode, level, attempts} = session;
    const max = definitions[mode].count;
    const count = attempts.length;
    const hits = attempts.filter(attempt => attempt.hit).length;
    const points = attempts.reduce((total, attempt) => total + (attempt.points ?? 0), 0);
    const task = getTask(mode, level, count);
    const pending = session.pending ?? [];
    const state = finishes.has(mode) ? visit(task, pending, scores) : null;
    const previous = pending.at(-1);
    const remainingSetup = state ? state.remaining - task.finishPoints : task.start - task.finishPoints;
    const hintAllowed = level === "start" || (level === "groei" && previous && previous !== task.target);
    const routeHint = hintAllowed && task.finish
      ? remainingSetup === 0 ? task.finish : (remainingSetup <= 20 && remainingSetup > 0) ? "S" + remainingSetup + (state ? " → " + task.finish : "") : ""
      : "";
    return { ...task, pending, count, max, hits, points, done:count >= max,
      remaining:state?.remaining, routeHint };
  }
  function score(session, dart, scores) {
    const {mode, attempts} = session;
    if (!Object.hasOwn(scores,dart) || (bullPicker.has(mode) && !["0","25","Bull"].includes(dart))) return session;
    const info = inspect(session, scores);
    if (info.done) return session;
    const darts = [...info.pending,dart];
    const entry = { target:info.target, darts, hit:dart === info.target };
    if (finishes.has(mode)) {
      const state = visit(info,darts,scores);
      if (!state.outcome) return { ...session, pending:darts };
      const hit = state.outcome === "finish";
      Object.assign(entry,{target:info.start, finish:info.finish, hit, outcome:state.outcome, points:hit ? 4-darts.length : 0 });
    } else if (mode === "singleswitch" && info.count % 3) {
      entry.transition = info.pattern[info.count % 3 - 1] + " → " + info.target;
    }
    return {...session, attempts:[...attempts,entry], pending:[]};
  }
  function result(session, info, date) {
    const {mode,level,id,attempts}=session;
    const rows = {};
    for(const attempt of attempts) {
      const key = finishes.has(mode) ? attempt.finish : attempt.transition ?? attempt.target;
      const row = rows[key] ??= { attempts:0, hits:0, actual:{} };
      row.attempts++;
      row.hits += Number(attempt.hit);
      if (mode === "singleroute" || bullPicker.has(mode)) {
        const dart=attempt.darts[0];
        row.actual[dart]=(row.actual[dart] ?? 0)+1;
      }
    }
    const full = mode === "bullwissel" || mode === "singleswitch"
      ? attempts.filter((attempt,index) => index%3===2 && attempt.hit && attempts[index-1].hit && attempts[index-2].hit).length : 0;
    return { id,mode,level,date,hits:info.hits,rounds:info.max,points:info.points,full,drillRows:rows };
  }
  return { definitions,category,keys,display,levelText,inspect,score,result,finishes,bullPicker };
})();

if (typeof module !== "undefined") module.exports = TargetDrills;
