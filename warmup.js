"use strict";

const Warmup = (function () {
  const path = "#trainingen/opwarmen";
  const soloPath = "#speel/solo501";
  const routines = [
    {
      id: "rustig-inspelen",
      title: "Rustig inspelen",
      description: "Vind je worpritme voor een korte training.",
      blocks: [
        [2, "Grote singles", "Kies ruime singlevakken en gooi ontspannen. Zoek je gewone worpritme."],
        [2, "Single 20 en single 19", "Gooi drie pijlen naar S20 en daarna drie naar S19. Herhaal."],
        [1, "Je vertrouwde dubbel", "Kies één dubbel waarop je graag uitgooit. Gebruik je volledige gooiroutine bij elke pijl."]
      ]
    },
    {
      id: "bordscan",
      title: "Bordscan",
      description: "Speel je in op verschillende hoogtes van het bord.",
      blocks: [
        [2, "Vrij inspelen", "Kies grote singlevakken over het hele bord. Gooi op je eigen tempo."],
        [3, "Single 20 → buitenbull → single 3", "Gooi per beurt één pijl naar elk doel. Begin de volgende beurt opnieuw bovenaan."],
        [2, "Buitenbull en bull", "Wissel na elke pijl tussen buitenbull (25) en bull (50)."],
        [3, "Dubbel 20 en dubbel 16", "Wissel na elke beurt tussen D20 en D16, of kies twee eigen favoriete dubbels."]
      ]
    },
    {
      id: "wedstrijdklaar",
      title: "Wedstrijdklaar",
      description: "Speel in op scoring, bull, dubbels en finishes voor je eerste leg.",
      blocks: [
        [3, "Grote singles", "Gooi ontspannen naar grote singlevakken. Zoek een stabiele stand en maak je worp rustig af."],
        [3, "Scoren op 20 en 19", "Gooi drie pijlen op het 20-vak, dan drie op het 19-vak. Gooi de derde beurt 20 → 19 → 20. Herhaal."],
        [3, "Buitenbull en bull", "Gooi één beurt naar buitenbull (25), één naar bull (50) en één volgens 25 → 50 → 25. Herhaal."],
        [3, "Vertrouwde dubbels", "Wissel per beurt tussen D20 en D16 of gebruik je favoriete dubbels. Raak je S16 bij een poging op D16 en heb je nog een pijl? Ga dan naar D8."],
        [3, "Checkouts op 61 en 82", "Wissel af tussen 61 met twee pijlen (S11 → bull) en 82 met drie pijlen (bull → D16). Raak je bij 82 eerst buitenbull? Herstel via S17 → D20. Begin na elke poging aan de andere finish."]
      ]
    }
  ];

  const validReturn = hash => /^#speel\/solo501(?:\?[^#]*)?$/.test(hash ?? "");
  const wedstrijdLink = hash => `${path}/wedstrijdklaar?terug=${encodeURIComponent(validReturn(hash) ? hash : soloPath)}`;
  const escapeHref = hash => hash.replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const minutes = routine => routine.blocks.reduce((total, [duration]) => total + duration, 0);
  const initialTime = (routine, index) => routine.blocks[index][0] * 60000;

  function mount(root) {
    const heading = root.querySelector("#warmup-title");
    const back = root.querySelector("#warmup-back");
    const content = root.querySelector("#warmup-content");
    let state = null;
    let interval;

    function secondsLeft() {
      const remaining = state.deadline === null ? state.remaining : state.deadline - Date.now();
      return Math.max(0, Math.ceil(remaining / 1000));
    }

    function freeze() {
      clearInterval(interval);
      if (!state || state.deadline === null) return;
      state.remaining = Math.max(0, state.deadline - Date.now());
      state.deadline = null;
    }

    function paintClock() {
      const seconds = secondsLeft();
      const clock = content.querySelector(".warmup-clock");
      clock.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      if (seconds === 0) {
        freeze();
        const toggle = content.querySelector('[data-warmup-action="toggle"]');
        const next = content.querySelector('[data-warmup-action="next"]');
        next.hidden = false;
        if (document.activeElement === toggle) next.focus();
        toggle.hidden = true;
        content.querySelector("[role=status]").textContent = "Tijd om. Maak je beurt af.";
        clock.classList.add("is-expired");
      }
    }

    function showBlock() {
      const { routine, index, deadline, remaining } = state;
      const [, target, instructions] = routine.blocks[index];
      const upcoming = routine.blocks[index + 1];
      const isFresh = initialTime(routine, index) === remaining;
      content.innerHTML = `<section class="panel warmup-panel" aria-labelledby="warmup-target">
        <p class="hint">Blok ${index + 1} van ${routine.blocks.length}</p>
        <h2 id="warmup-target">${target}</h2>
        <p>${instructions}</p>
        <div class="warmup-clock" role="timer" aria-label="Resterende tijd"></div>
        <p class="warmup-status" role="status"></p>
        <div class="warmup-actions">
          <button class="button primary" type="button" data-warmup-action="toggle">${deadline !== null ? "Pauzeren" : isFresh ? "Start blok" : "Hervatten"}</button>
          <button class="button primary" type="button" data-warmup-action="next" hidden>${upcoming ? "Volgend blok" : "Opwarming afronden"}</button>
        </div>
        ${upcoming ? `<p class="hint"><strong>Hierna</strong> ${upcoming[1]}</p>` : ""}
      </section>`;
      paintClock();
    }

    function showComplete() {
      const href = state.returnTo ?? path;
      content.innerHTML = `<section class="panel warmup-panel">
        <h2 tabindex="-1">Opwarming afgerond</h2>
        <a class="button primary" href="${escapeHref(href)}">${state.returnTo ? "Naar 501 solo" : "Terug naar opwarmen"}</a>
        <a class="back-link" href="#trainingen">Naar trainingen</a>
      </section>`;
      content.querySelector("h2").focus();
    }

    function render(hash) {
      const queryStart = hash.indexOf("?");
      const route = queryStart < 0 ? hash : hash.slice(0, queryStart);
      const query = queryStart < 0 ? "" : hash.slice(queryStart + 1);
      const routine = routines.find(item => route === `${path}/${item.id}`);
      const requestedReturn = new URLSearchParams(query).get("terug");
      const returnTo = validReturn(requestedReturn) ? requestedReturn : null;
      if (!routine) {
        freeze();
        state = null;
        heading.textContent = "Opwarmen";
        back.href = "#trainingen";
        back.textContent = "Naar trainingen";
        content.innerHTML = `<div class="category-links warmup-list">${routines.map(item => `
          <a class="category-link" href="${path}/${item.id}">
            <strong>${item.title} <span class="warmup-duration">${minutes(item)} min</span></strong>
            <span>${item.description}</span>
          </a>`).join("")}</div>`;
        return;
      }

      if (state?.routine !== routine || state.returnTo !== returnTo) {
        freeze();
        state = { routine, returnTo, index: 0, remaining: initialTime(routine, 0), deadline: null, complete: false };
      }
      heading.textContent = `${routine.title} · ${minutes(routine)} min`;
      back.href = returnTo ?? path;
      back.textContent = returnTo ? "Terug naar 501 solo" : "Terug naar opwarmen";
      if (state.complete) showComplete();
      else showBlock();
    }

    content.addEventListener("click", event => {
      const button = event.target.closest("[data-warmup-action]");
      if (!button || !state || state.complete) return;
      if (button.dataset.warmupAction === "toggle") {
        if (!secondsLeft()) return;
        if (state.deadline !== null) {
          freeze();
          button.textContent = "Hervatten";
        } else {
          state.deadline = Date.now() + state.remaining;
          button.textContent = "Pauzeren";
          interval = setInterval(paintClock, 200);
        }
        paintClock();
      } else if (!secondsLeft()) {
        state.index += 1;
        if (state.index === state.routine.blocks.length) {
          state.complete = true;
          showComplete();
        } else {
          state.remaining = initialTime(state.routine, state.index);
          showBlock();
          content.querySelector('[data-warmup-action="toggle"]').focus();
        }
      }
    });

    return { render, leave: freeze, clear() { freeze(); state = null; } };
  }

  return { path, wedstrijdLink, mount };
})();
