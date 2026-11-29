"use strict";

const Solo501 = (() => {
  const mode = "solo501";
  const definition = {
    title:"501 solo", category:"Training", meta:"Zelfgekozen aantal legs",
    description:"Speel volledige 501-legs en volg je gemiddelde, checkoutpercentage en pijlen per leg.",
    goal:"Begin elke leg op 501 en eindig exact op nul met een dubbel of bull (50). Voer je beurtscore in."
  };
  const maxLegs = 50;
  const single = Array.from({length:20},(_,index)=>index+1);
  const doubles=[...single.map(value=>2*value),50];
  const scores=[...new Set([0,25,50,...single.flatMap(value=>[value,2*value,3*value])])];
  const totals=[new Set([0])];
  for(let darts=1;darts<=3;darts++) totals.push(new Set([...totals[darts-1]].flatMap(sum=>scores.map(score=>score+sum))));
  const finishOptions = remaining => [1,2,3].filter(darts=>doubles.some(double=>totals[darts-1].has(remaining-double)));
  function freshLeg() { return {points:0,darts:0,atDouble:0,turns:0,checkout:null,used:null}; }
  function inspect(session) {
    const legs=[];
    let active=freshLeg();
    for(const turn of session.attempts){
      active.points+=turn.points;
      active.darts+=turn.darts;
      active.atDouble+=turn.atDouble;
      active.turns++;
      if(turn.finish){
        active.checkout=turn.points;
        active.used=turn.darts;
        legs.push(active);
        active=freshLeg();
      }
    }
    const total=aggregate([...legs,active]);
    return {legs,active,total,remaining:501-active.points,done:legs.length===session.legCount,last:session.attempts.at(-1)};
  }
  function aggregate(legs) {
    return legs.reduce((sum,leg)=>({
      points:sum.points+leg.points,darts:sum.darts+leg.darts,
      atDouble:sum.atDouble+leg.atDouble,finishes:sum.finishes+Number(leg.checkout!==null)
    }),{points:0,darts:0,atDouble:0,finishes:0});
  }
  function prepare(remaining, score, manualBust = false) {
    const options=finishOptions(remaining);
    const maxDouble=options.length ? 4-options[0] : 0;
    if(manualBust) return remaining<=181 ? {points:0,bust:true,maxDouble,finishDarts:[]} : null;
    if(!Number.isInteger(score)||!totals[3].has(score)) return null;
    const rest=remaining-score;
    if(rest===0 && options.length)return {points:score,bust:false,maxDouble,finishDarts:options};
    const bust=rest<=1;
    return {points:bust?0:score,bust,maxDouble,finishDarts:[]};
  }
  function commit(session, choice, darts, atDouble) {
    const info=inspect(session);
    if(info.done||!choice)return session;
    const finish=choice.finishDarts.length>0;
    if(finish ? !choice.finishDarts.includes(darts) : darts!==3)return session;
    const max=finish ? darts-choice.finishDarts[0]+1 : choice.maxDouble;
    if(!Number.isInteger(atDouble)||atDouble<(finish?1:0)||atDouble>max)return session;
    return {...session,attempts:[...session.attempts,{points:choice.points,darts,atDouble,finish,bust:choice.bust}]};
  }
  function start(id,legCount) {
    if(!Number.isInteger(legCount)||legCount<1||legCount>maxLegs) throw Error("Ongeldig aantal legs");
    return {id,mode,level:null,legCount,attempts:[]};
  }
  function result(session,date) {
    const info=inspect(session);
    if(!info.done)return null;
    return {id:session.id,mode,level:null,date,legs:info.legs,...info.total,
      ...(session.measurement ? {measurement:session.measurement} : {})};
  }
  return {mode,definition,maxLegs,start,inspect,result,prepare,commit,aggregate};
})();
if(typeof module!=="undefined") module.exports=Solo501;
