"use strict";

const TrainingSchedule = (() => {
  const dayMs = 86400000;
  const time = { 15:{warmup:2,finish:1,max:1}, 30:{warmup:4,finish:2,max:2}, 60:{warmup:6,finish:4,max:4} };
  const weekdays = ["Zondag","Maandag","Dinsdag","Woensdag","Donderdag","Vrijdag","Zaterdag"];
  const levels = ["start","groei","uitdaging"];
  const phases = ["Basis","Doelwissel en herstel","Wedstrijddruk"];
  const catalog = {
    honderd20:[20,"Tel treffers op 20 en T20 afzonderlijk."],
    koudedoubles:[6,"Gebruik telkens je volledige routine voor je eerste pijl."],
    wissel:[12,"Herpak je routine bij elke doelwissel."],
    leg:[10,"Gooi uit binnen het afgesproken aantal pijlen."],
    scoringsvloer:[10,"Volg je gemiddelde over de vier laagste beurten."],
    groepering:[10,"Kijk hoeveel pijlen samen in het doelvak landen."],
    blokkade:[12,"Vergelijk je score vóór en na een wissel."],
    singleroute:[6,"Raak met je eerste pijl de single die je dubbel klaarzet."],
    singleswitch:[10,"Let op welke doelwissel je het vaakst mist."],
    routekraker:[10,"Herreken je route als de eerste pijl afwijkt."],
    bullcontrole:[6,"Noteer raak op 25 en 50 apart."],
    bullwissel:[10,"Wissel bewust tussen buitenbull en bull."],
    bullkans:[10,"Gebruik bull als eindpijl binnen drie pijlen."],
    burenlek:[10,"Kijk naar welk buurvak je het vaakst afwijkt."],
    sprint:[10,"Maak je checkout af onder puntendruk."],
    scorerace:[10,"Hou je scoringsritme vast terwijl de tegenstander punten pakt."],
    bingo:[6,"Richt je op de dubbels die nog openstaan."],
    rescue:[6,"Kies een veilige route om je finish te redden."]
  };
  const protocols = {
    doubles:{ measure:"koudedoubles", core:["koudedoubles","wissel","leg"], extra:["bingo","wissel","leg","sprint"] },
    scoring:{ measure:"scoringsvloer", core:["groepering","blokkade","scorerace"], extra:["burenlek","groepering","blokkade","scorerace"] },
    singles:{ measure:"singleroute", core:["singleroute","singleswitch","routekraker"], extra:["singleswitch","routekraker","burenlek"] },
    bull:{ measure:"bullcontrole", core:["bullcontrole","bullwissel","bullkans"], extra:["bullwissel","bullkans","singleroute"] },
    average:{ measure:null, core:["scoringsvloer","blokkade","scorerace"], extra:["burenlek","sprint","koudedoubles","wissel","leg"] }
  };
  const averageFocuses = {
    low: { label:"Ik gooi te veel lage beurten", measure:"scoringsvloer", core:["groepering","blokkade"],
      reason:"Groepering en doelwissels helpen je een lage beurt op te vangen." },
    triple: { label:"Ik raak de 20, maar te weinig T20", measure:"honderd20", core:["groepering","blokkade"],
      reason:"Je oefent gericht op de 20 en controleert afzonderlijk hoeveel pijlen in T20 landen." },
    setup: { label:"Ik mis de single om mijn dubbel klaar te zetten", measure:"singleroute", core:["singleswitch","routekraker"],
      reason:"Je oefent de eerste single en leert je route herstellen als die pijl afwijkt." },
    checkout: { label:"Ik laat te veel pijlen liggen op dubbels", measure:"koudedoubles", core:["wissel","leg"],
      reason:"Je oefent doelwissels op dubbel en past die toe met beperkte uitgooikansen." },
    unknown: { label:"Ik weet het nog niet", measure:"scoringsvloer", core:["groepering","wissel"],
      reason:"Vaste metingen voor scoring en dubbels geven je een eerste aanwijzing waar je kunt beginnen." }
  };
  const averageFocus = key => Object.hasOwn(averageFocuses, key) ? averageFocuses[key] : null;
  const day = (date = new Date()) => new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString().slice(0,10);
  const add = (date, offset) => new Date(Date.parse(date + "T00:00:00Z") + dayMs * offset).toISOString().slice(0,10);
  const weekday = date => new Date(date + "T00:00:00Z").getUTCDay();
  const hasSchedule = plan => plan.schedule?.version === 1;
  const fixed = plan => plan.schedule?.weekdays ?? plan.advice?.weekdays ?? [];
  const phaseFor = (week,weeks) => week <= Math.max(1, Math.floor(weeks / 3)) ? 0 : week <= Math.floor(weeks * 2 / 3) ? 1 : 2;
  const benchmark = (week,weeks) => week === 1 || week === weeks || (week > 1 && week % 2 === 1);
  const planHash = id => "#trainingen/mijn-trajecten/traject/" + encodeURIComponent(id);
  const makeKey = (week,index,position,choice) => [week,index,position,choice.replace(":","-")].join("-");
  function selectedWeekdays(raw, frequency) {
    const values = [...new Set(raw.map(Number))].sort((a,b)=>a-b);
    if (values.some(n=>!Number.isInteger(n) || n<0 || n>6) || (values.length && values.length!==frequency)) {
      throw Error("Kies evenveel vaste weekdagen als trainingsdagen per week, of laat de weekdagen leeg.");
    }
    return values;
  }

  function generate(plan, ownExercises, previous, progress, today = day()) {
    const { goal, level, minutes, measureInSession, applicationLevel } = plan.advice;
    const rules = protocols[goal];
    const budget = time[minutes];
    if (!rules || !budget || !levels.includes(level)) throw Error("Kies een geldig trainingsdoel, niveau en tijdsblok.");
    const selected = plan.choices;
    const days = selectedWeekdays(plan.advice.weekdays ?? [], plan.frequency);
    const cap = minutes - budget.warmup - budget.finish;
    const focus501 = goal === "average" ? averageFocus(plan.advice.focus) : null;
    const shortTriple = focus501?.measure === "honderd20" && catalog.honderd20[0] > cap;
    const focusMeasure = shortTriple ? "groepering" : focus501?.measure;
    const splitDiagnosis = plan.advice.focus === "unknown" && cap < catalog.scoringsvloer[0] + catalog.koudedoubles[0];
    const focusCheckpoints = [...new Set([1, Math.min(3, plan.weeks), plan.weeks])];
    const shortDiagnosisWeeks = [...new Set([1, 3, plan.weeks])].filter(week => week < plan.weeks);
    const old = hasSchedule(previous ?? {}) ? previous.schedule.weeks : [];
    const linked = new Set(old.flatMap(week => week.sessions).flatMap(session => session.blocks).filter(block =>
      matchingRecords(previous, block, progress).length || Object.values(progress.sessions ?? {}).some(session =>
        session.scheduleLink?.planId===previous.id && session.scheduleLink?.key===block.key)).map(block=>block.key));
    const locked = old.filter(week => add(week.start,6) < today ||
      week.sessions.some(session=>session.blocks.some(block=>linked.has(block.key))) ||
      measurements(previous,progress).some(record=>record.week===week.number));
    if (locked.length && (plan.start!==previous.start || plan.weeks < locked.at(-1).number)) {
      throw Error("De startdatum en de weken die al begonnen of afgerond zijn, horen bij je bestaande planning.");
    }

    const lockedBenchmarks = locked.flatMap(week=>week.sessions).flatMap(session=>session.blocks).filter(block=>block.benchmark);
    const benchmarkLevel = lockedBenchmarks[0]?.level ?? level;
    const blockFor = choice => {
      if (choice.startsWith("tdf:")) {
        const [duration,reason] = catalog[choice.slice(4)] ?? [10,"Werk de volledige oefening af en bewaar je resultaat."];
        return {duration, reason};
      }
      const exercise = ownExercises.find(item=>item.id===choice.slice(4));
      if (!exercise) return null;
      return {duration:Math.max(6,Math.ceil((exercise.metric==="points"?exercise.count*3:exercise.count)/3)),
        reason:"Volg de doelen en aantallen van je eigen oefening."};
    };
    const weeks = Array.from({length:plan.weeks},(_,i)=>{
      const number=i+1;
      const preserved=locked.find(week=>week.number===number);
      if(preserved)return preserved;
      const start=add(plan.start,i*7);
      const phase=phaseFor(number,plan.weeks);
      const isBenchmarkWeek=benchmark(number,plan.weeks);
      const dated = days.length ? Array.from({length:7},(_,offset)=>add(start,offset)).filter(date=>days.includes(weekday(date))) : [];
      const sessions = Array.from({length:plan.frequency},(_,index)=>{
        const base={index:index+1,date:dated[index]??null,minutes,warmup:budget.warmup,finish:budget.finish};
        const last=index===plan.frequency-1;
        if(goal==="average" && isBenchmarkWeek && last && measureInSession && minutes===60 &&
          (plan.frequency>1 || (focus501 ? !focusCheckpoints.includes(number) : number===plan.weeks && plan.weeks>1)))return {...base,measure501:true,blocks:[]};
        const focusMeasurements = [];
        if (focus501 && index === 0 && focusCheckpoints.includes(number)) {
          focusMeasurements.push(focusMeasure);
          if (plan.advice.focus === "unknown" && !splitDiagnosis) focusMeasurements.push("koudedoubles");
        }
        if (focus501 && splitDiagnosis &&
          (plan.frequency > 1 ? index === 1 && focusCheckpoints.includes(number) :
            index === 0 && shortDiagnosisWeeks.some(week => week + 1 === number))) {
          focusMeasurements.unshift("koudedoubles");
        }
        const fixedMeasure=rules.measure && isBenchmarkWeek && (number===1 && index===0 || number===plan.weeks && last || number!==plan.weeks && index===0);
        const focus = goal === "average"
          ? (index % 3 === 1 ? "koudedoubles" : rules.core[phase])
          : rules.core[phase === 0 ? index % 3 : phase];
        const baseMain=fixedMeasure ? rules.measure : focus;
        const extra = goal==="average" && index%3!==0 ? ["sprint",...rules.extra] : rules.extra;
        const priority = focus501
          ? [...focusMeasurements, focus501.core[phase === 0 ? 0 : 1], ...focus501.core]
          : [];
        const candidates = [...new Set([...priority.map(mode=>"tdf:"+mode), "tdf:"+baseMain, ...extra.map(mode=>"tdf:"+mode), ...selected])];
        const blocks=[];
        let spare=cap;
        for(const choice of candidates) {
          const pinned=Boolean(fixedMeasure && choice==="tdf:"+rules.measure) || focusMeasurements.some(mode=>choice==="tdf:"+mode);
          if(!pinned && !selected.includes(choice))continue;
          if(blocks.length >= budget.max)break;
          const block=blockFor(choice);
          if(!block || block.duration>spare)continue;
          const position=blocks.length+1;
          const measurementLevel = lockedBenchmarks.find(item=>item.choice===choice)?.level ?? (focus501 ? level : benchmarkLevel);
          const reason = pinned && focus501
            ? (shortTriple ? "Vergelijk je groepering op hetzelfde niveau. Een sessie van 15 minuten gebruikt deze kortere meting." : "Herhaal deze meting op hetzelfde niveau om je voortgang te vergelijken.")
            : focus501?.core.includes(choice.slice(4)) && choice.startsWith("tdf:") ? focus501.reason + " " + block.reason : block.reason;
          let blockLevel = choice.startsWith("tdf:") ? (pinned ? measurementLevel :
            (position>1 || phase>0 || focus===rules.core[2]) && applicationLevel ? applicationLevel : level) : null;
          if (!pinned && plan.advice.focus === "triple" && choice === "tdf:groepering" && blockLevel === "start") blockLevel = "groei";
          blocks.push({...block,reason,choice,level:blockLevel,benchmark:pinned,
            key:makeKey(number,index+1,position,choice)});
          spare-=block.duration;
        }
        return {...base,blocks};
      });
      return {number,start,phase,measure501:goal==="average" && isBenchmarkWeek,sessions};
    });
    if(weeks.some(week=>week.sessions.some(session=>!session.measure501 && !session.blocks.length))) {
      throw Error("Minstens één volledige gekozen oefening moet binnen de beschikbare tijd passen.");
    }
    return {version:1,goal,weekdays:days,weeks};
  }

  function matchingRecords(plan,block,progress) {
    if(!plan?.id)return [];
    const [kind,id]=block.choice.split(":");
    const records=kind==="tdf"?progress.records:progress.personal.result;
    return records.filter(record=>record.scheduleLink?.planId===plan.id && record.scheduleLink?.key===block.key &&
      (kind==="tdf"?record.mode===id && record.level===block.level:record.exercise===id));
  }
  function resolve(progress, route) {
    const value=new URLSearchParams(route.split("?")[1]??"").get("sessie");
    if(!value)return null;
    const [id,key]=value.split("/");
    const plan=progress.personal.plan.find(item=>item.id===id);
    if(!plan || !hasSchedule(plan))return null;
    const block=plan.schedule.weeks.flatMap(week=>week.sessions).flatMap(session=>session.blocks).find(item=>item.key===key);
    if(!block)return null;
    return {plan,block,done:matchingRecords(plan,block,progress).length>0,link:{planId:id,key}};
  }
  const query = (id,key) => "?sessie=" + encodeURIComponent(id+"/"+key);
  const current = (plan,today=day()) => [...plan.schedule.weeks].reverse().find(week=>week.start<=today) ?? plan.schedule.weeks[0];
  function measurementLink(plan,week) {
    return "#speel/solo501?" + new URLSearchParams({meting:plan.id, week:String(week), start:plan.start});
  }
  function measurementContext(progress,route,today=day()) {
    const params=new URLSearchParams(route.split("?")[1]??"");
    const plan=progress.personal.plan.find(item=>item.id===params.get("meting") && item.start===params.get("start"));
    const week=Number(params.get("week"));
    if(!plan || !Number.isInteger(week) || week<1 || week>plan.weeks || add(plan.start,(week-1)*7)>today)return null;
    return {planId:plan.id,week,start:plan.start};
  }
  function measurements(plan,progress) {
    const rows=new Map();
    const accept=item=>{
      if(item.plan!==plan.id || item.start!==plan.start || item.week>plan.weeks)return;
      const previous=rows.get(item.week);
      if(!previous || item.date>previous.date)rows.set(item.week,item);
    };
    for(const item of progress.personal.measure)accept(item);
    for(const record of progress.records) {
      if(record.mode!=="solo501" || !record.measurement || record.legs.length!==3)continue;
      const {planId,week,start}=record.measurement;
      accept({plan:planId,week,start,date:record.date,counts:record.legs.map(leg=>leg.darts)});
    }
    return [...rows.values()].sort((a,b)=>a.week-b.week);
  }
  function complete(plan,week,session,progress) {
    return session.measure501 ? measurements(plan,progress).some(item=>item.week===week.number)
      : session.blocks.every(block=>matchingRecords(plan,block,progress).length>0);
  }
  function nextSession(plan,progress) {
    for(const week of plan.schedule.weeks) {
      const session=week.sessions.find(item=>item.measure501 ? !complete(plan,week,item,progress) :
        item.blocks.some(block=>!matchingRecords(plan,block,progress).length &&
          (block.choice.startsWith("tdf:") || progress.personal.exercise.some(exercise=>block.choice==="own:"+exercise.id))));
      if(session)return {week,session};
    }
    return null;
  }
  function skillMeasurements(plan, progress) {
    return plan.schedule.weeks.flatMap(week=>week.sessions).flatMap(session=>session.blocks)
      .filter(block=>block.benchmark)
      .flatMap(block=>matchingRecords(plan,block,progress).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,1))
      .map(record=>({kind:record.mode,record,value:record.floor ?? record.segments?.T20 ?? record.groups ?? record.hits}));
  }
  function comparable(plan, progress) {
    if(plan.schedule.goal==="average")return measurements(plan,progress).map(item=>({value:4509/item.counts.reduce((sum,darts)=>sum+darts,0),kind:"501"}));
    return skillMeasurements(plan,progress);
  }
  return {time,weekdays,levels,phases,protocols,averageFocuses,averageFocus,skillMeasurements,day,weekday,hasSchedule,fixed,selectedWeekdays,generate,resolve,query,planHash,current,complete,nextSession,comparable,matchingRecords,measurementLink,measurementContext,measurements};
})();
