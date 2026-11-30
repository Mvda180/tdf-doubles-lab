import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, doc, collection, getDocsFromServer, runTransaction, getDocFromServer, setDoc, query, limit, startAfter }
  from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import { firebaseConfig } from "./firebase-config.js?v=independent-accounts";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
auth.languageCode = "nl";
const db = getFirestore(app);
const el = id => document.getElementById(id);
const trainingMenu = el("training-menu");
const status = message => { el("auth-status").textContent = message; };
let player, creating = false, generation = 0, progressStore, local;
let settingsFromGate = false;
const resetDocId = "__progress_reset";
const personalPrefix = "__personal_";
const personalDocId = (kind, id) => personalPrefix + kind + "_" + id;
const isPersonalDoc = id => id.startsWith(personalPrefix);
const isPersonalDefinition = id => id.startsWith(personalPrefix + "plan_") || id.startsWith(personalPrefix + "exercise_");
function screen(form, title, intro) {
  window.doublesLab.setAccount(null);
  trainingMenu.hidden = true;
  el("gate").hidden = false;
  for (const id of ["access", "profile-form", "local-import", "cloud-import", "settings-panel", "reset-progress-panel"]) el(id).hidden = id !== form;
  el("gate-title").textContent = title;
  el("gate-intro").textContent = intro;
  el("gate").classList.toggle("show-settings", form === "settings-panel");
  el("close-settings").hidden = form !== "settings-panel";
  el("gate-settings").hidden = !auth.currentUser || form === "settings-panel" || form === "cloud-import" || (form === "profile-form" && !el("cancel-profile").hidden) || form === "reset-progress-panel";
  el("auth-retry").hidden = true;
  status("");
}
function login() {
  screen("access", creating ? "Trainings Lab-account aanmaken" : "Aanmelden bij\nTDF Trainings Lab",
    creating ? "Kies je e-mailadres en een wachtwoord voor Trainings Lab. Daarna maak je je spelerskaart aan." : "Meld je aan met je e-mailadres en wachtwoord om verder te trainen.");
  el("auth-submit").textContent = creating ? "Account aanmaken" : "Aanmelden";
  el("switch-auth").textContent = creating ? "Ik heb al een account" : "Nieuw account aanmaken";
  el("reset-password").hidden = creating;
  el("access").elements.password.autocomplete = creating ? "new-password" : "current-password";
  el("access").elements.password.minLength = creating ? 6 : 1;
}
function message(error) {
  return ({
    "auth/invalid-credential":"E-mailadres of wachtwoord klopt niet.",
    "auth/email-already-in-use":"Er bestaat al een account met dit e-mailadres. Kies ‘Ik heb al een account’.",
    "auth/weak-password":"Kies een wachtwoord van minstens zes tekens.",
    "auth/too-many-requests":"Te veel pogingen. Probeer het later opnieuw.",
    "auth/invalid-email":"Controleer je e-mailadres.",
    "permission-denied":"Je account heeft geen toegang tot deze gegevens.",
    "progress-reset-pending":"Het wissen is onderbroken. Open Instellingen en kies opnieuw ‘Voortgang wissen’ om het af te maken.",
    "progress-reset-changed":"Je voortgang is op een ander toestel gewist. Vernieuw de pagina."
  })[error.code] || "De verbinding met je account is mislukt. Probeer het opnieuw.";
}
el("switch-auth").onclick = () => { creating = !creating; login(); };
el("access").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  form.inert = true;
  try {
    const authenticate = creating ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
    await authenticate(auth, form.elements.email.value.trim(), form.elements.password.value);
    form.reset();
  } catch (error) { status(message(error)); }
  finally { form.inert = false; }
};
el("reset-password").onclick = async () => {
  const email = el("access").elements.email;
  if (!email.reportValidity()) return;
  try {
    await sendPasswordResetEmail(auth, email.value.trim());
    status("Als er een account bestaat, ontvang je een e-mail om je wachtwoord te herstellen.");
  } catch (error) { status(message(error)); }
};
el("logout").onclick = async () => { try { await signOut(auth); } catch (error) { status(message(error)); } };
el("auth-retry").onclick = () => location.reload();

async function profile(uid, fields) {
  const ref = doc(db, "accounts", uid, "profile", "active");
  if (!fields) return (await getDocFromServer(ref)).data() ?? {};
  await setDoc(ref, fields, { merge: true });
}
function card() {
  const editing = Boolean(player?.firstName && player?.lastName);
  el("cancel-profile").hidden = !editing;
  screen("profile-form", editing ? "Spelerskaart bewerken" : "Mijn spelerskaart",
    editing ? "" : "Vul je spelerskaart voor Trainings Lab in.");
  el("profile-form").reset();
  el("profile-photo-remove").hidden = !player?.photo;
  for (const key of ["firstName","lastName","nickname","darts"]) {
    el("profile-form").elements[key].value = player?.[key] ?? (key === "nickname" ? player?.name || "" : "");
  }
}
async function loadProgress(database, uid) {
  const sessions = collection(database, "accounts", uid, "doublesLabSessions");
  const records = collection(database, "accounts", uid, "doublesLabResults");
  const [s, r] = await Promise.all([getDocsFromServer(sessions), getDocsFromServer(records)]);
  const personal = PersonalTraining.empty();
  for (const entry of s.docs.filter(item => isPersonalDoc(item.id))) {
    const kind = entry.id.slice(personalPrefix.length).split("_", 1)[0];
    if (PersonalTraining.kinds.includes(kind)) personal[kind].push(JSON.parse(entry.data().payload));
  }
  return {
    version: 2,
    personal,
    sessions: Object.fromEntries(s.docs.filter(d => d.id !== resetDocId && !isPersonalDoc(d.id)).map(d => [d.id, JSON.parse(d.data().payload)])),
    records: r.docs.map(d => JSON.parse(d.data().payload)).sort((a, b) => b.date.localeCompare(a.date))
  };
}
function storeFor(uid) {
  const sessions = collection(db, "accounts", uid, "doublesLabSessions");
  const records = collection(db, "accounts", uid, "doublesLabResults");
  const resetRef = doc(sessions, resetDocId);
  let loadedReset;
  const resetState = snapshot => JSON.parse(snapshot.data()?.payload ?? "null");
  const checkReset = state => {
    if (state?.pending) throw Object.assign(new Error("reset pending"), { code: "progress-reset-pending" });
  };
  const readReset = async () => {
    const state = resetState(await getDocFromServer(resetRef));
    checkReset(state);
    return state;
  };
  const hasReset = async () => {
    const state = await readReset();
    loadedReset = state?.id;
    return Boolean(state);
  };
  const load = async () => {
    const resetId = (await readReset())?.id;
    const progress = await loadProgress(db, uid);
    if ((await readReset())?.id !== resetId) {
      throw Object.assign(new Error("reset changed"), { code: "progress-reset-changed" });
    }
    loadedReset = resetId;
    return progress;
  };
  const writeProgress = (action, expectedReset) => runTransaction(db, async tx => {
    const state = resetState(await tx.get(resetRef));
    if (state?.pending || state?.id !== expectedReset) throw Error("conflict");
    return action(tx);
  });
  const reset = async () => {
    const requestedId = crypto.randomUUID();
    const id = await runTransaction(db, async tx => {
      const state = resetState(await tx.get(resetRef));
      if (state?.pending) return state.id;
      tx.set(resetRef, { payload: JSON.stringify({ id: requestedId, pending: true }) });
      return requestedId;
    });

    // The marker blocks new saves and lets a retry continue after an interrupted batch.
    for (const group of [sessions, records]) {
      let cursor;
      while (true) {
        const batch = query(group, limit(100));
        const snapshot = await getDocsFromServer(cursor ? query(batch, startAfter(cursor)) : batch);
        if (snapshot.empty) break;
        cursor = snapshot.docs.at(-1);
        const entries = snapshot.docs.filter(entry => group !== sessions || (entry.id !== resetDocId && !isPersonalDefinition(entry.id)));
        if (!entries.length) continue;
        const deleted = await runTransaction(db, async tx => {
          const state = resetState(await tx.get(resetRef));
          if (state?.id !== id || !state.pending) return false;
          for (const entry of entries) tx.delete(entry.ref);
          return true;
        });
        if (!deleted) return;
      }
    }
    const completed = await runTransaction(db, async tx => {
      const state = resetState(await tx.get(resetRef));
      if (state?.id !== id) return false;
      if (state.pending) tx.set(resetRef, { payload: JSON.stringify({ id, pending: false }) });
      return true;
    });
    if (completed) loadedReset = id;
  };
  const save = (session, previous, record) => writeProgress(async tx => {
    const ref = doc(sessions,session.mode);
    const latest = await tx.get(ref);
    if (latest.data()?.payload !== JSON.stringify(previous)) throw Error("conflict");
    tx.set(ref,{payload:JSON.stringify(session)});
    const result = doc(records,session.id);
    if (record) tx.set(result,{payload:JSON.stringify(record)});
    else if (previous?.id === session.id && Training.inspect(previous).done) tx.delete(result);
  }, loadedReset);
  const discard = session => writeProgress(async tx => {
    const ref = doc(sessions, session.mode);
    const latest = await tx.get(ref);
    if (!latest.exists()) return;
    if (latest.data().payload !== JSON.stringify(session) || Training.inspect(session).done) {
      throw Error("conflict");
    }
    tx.delete(ref);
  }, loadedReset);
  const importMissing = async (items, group, key, resetId) => {
    for (const item of items) {
      const ref = doc(group,item[key]);
      if (group === sessions && (ref.id === resetDocId || isPersonalDoc(ref.id))) continue;
      await writeProgress(async tx => {
        if (!(await tx.get(ref)).exists()) tx.set(ref,{payload:JSON.stringify(item)});
      }, resetId);
    }
  };
  const savePersonal = (kind, entry, previous, { remove = false } = {}) => writeProgress(async tx => {
    const ref = doc(sessions, personalDocId(kind, entry.id));
    if (kind === "exercise" || kind === "plan") {
      const snapshot = await tx.get(ref);
      const current = JSON.parse(snapshot.data()?.payload ?? "null");
      if (current?.revision !== previous?.revision || Boolean(current) !== Boolean(previous)) throw Error("conflict");
      if (remove) {
        tx.delete(ref);
        return;
      }
    }
    if (kind === "plan") {
      const ownChoices = entry.choices.filter(choice => choice.startsWith("own:"));
      const exercises = await Promise.all(ownChoices.map(choice =>
        tx.get(doc(sessions, personalDocId("exercise", choice.slice(4))))));
      if (exercises.some(exercise => !exercise.exists())) throw Error("conflict");
    }
    if (kind === "measure") {
      const planDoc = await tx.get(doc(sessions, personalDocId("plan", entry.plan)));
      const plan = JSON.parse(planDoc.data()?.payload ?? "null");
      if (plan?.start !== entry.start || entry.week > plan.weeks) throw Error("conflict");
    }
    if (kind === "result") {
      if ((await tx.get(ref)).exists()) return;
      const exercise = await tx.get(doc(sessions, personalDocId("exercise", entry.exercise)));
      if (!exercise.exists()) throw Error("conflict");
    }
    tx.set(ref, { payload: JSON.stringify(entry) });
  }, loadedReset);
  return {load,save,discard,reset,hasReset,savePersonal,async importProgress(old) {
    const resetId = loadedReset;
    await importMissing(old.records,records,"id",resetId);
    await importMissing(Object.values(old.sessions),sessions,"mode",resetId);
  }};
}
async function enter(epoch) {
  const store = progressStore;
  const data = await store.load();
  if (epoch !== generation) return;
  renderPlayerCard();
  el("gate").hidden = true;
  trainingMenu.hidden = false;
  window.doublesLab.setAccount(store,data);
}
function recovered(error, epoch) {
  if (epoch !== generation) return;
  status(message(error));
  el("auth-retry").hidden = false;
}
function localProgress() {
  try {
    if (localStorage.getItem("tdf-lab-migration-complete")) return null;
    const old = Training.readProgress(localStorage.getItem("tdf-doubles-lab-v2") ?? localStorage.getItem("tdf-doubles-lab-v1"));
    return old.records.length || Object.keys(old.sessions).length ? old : null;
  } catch { return null; }
}
async function next(epoch) {
  const wasReset = await progressStore.hasReset();
  if (epoch !== generation) return;
  local = wasReset ? null : localProgress();
  if (local) screen("local-import","Trainingen op dit toestel","Zijn deze resultaten van jou? Voeg ze toe aan je account. Bestaande accountresultaten blijven behouden.");
  else await enter(epoch);
}
async function prepareProfilePhoto(file) {
  if (file.size > 12_000_000) throw new Error("Kies een foto van maximaal 12 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const side = Math.min(width, height);
    if (!side) throw new Error("Lege afbeelding");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const context = canvas.getContext("2d", { alpha: false });
    context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 320, 320);
    const photo = canvas.toDataURL("image/jpeg", 0.82);
    if (!photo.startsWith("data:image/jpeg;base64,") || photo.length > 200_000) {
      throw new Error("Afbeelding te groot");
    }
    return photo;
  } catch {
    throw new Error("Deze foto kon niet worden verwerkt. Probeer een JPG, PNG of WebP.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

el("profile-form").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget, epoch = generation;
  const fields = Object.fromEntries(["firstName", "lastName", "nickname", "darts"].map(
    key => [key, form.elements[key].value.trim()]
  ));
  if (!fields.firstName || !fields.lastName) { status("Vul je voornaam en achternaam in."); return; }
  form.inert = true;
  try {
    const file = el("profile-photo-input").files[0];
    if (file) {
      try { fields.photo = await prepareProfilePhoto(file); }
      catch (error) {
        if (epoch === generation) status(error.message);
        return;
      }
    } else if (form.elements.removePhoto.checked) {
      fields.photo = null;
    }
    if (epoch !== generation) return;
    await profile(auth.currentUser.uid, fields);
    if (epoch !== generation) return;
    const editing = Boolean(player?.firstName && player?.lastName);
    player = { ...player, ...fields };
    if (editing) await returnToApp(el("edit-card"));
    else await next(epoch);
  } catch (error) { recovered(error,epoch); }
  finally { form.inert = false; }
};
function renderPlayerCard() {
  const names = [player.firstName, player.lastName].filter(Boolean);
  const fullName = names.join(" ");
  const displayName = player.nickname || player.name || fullName || "Speler";
  el("player-display-name").textContent = displayName;
  el("player-full-name").textContent = fullName;
  el("player-full-name").hidden = !fullName || fullName === displayName;
  el("player-darts").textContent = player.darts || "Niet ingevuld";
  el("player-initials").textContent = (names.length ? names : [displayName])
    .map(name => Array.from(name.trim())[0] || "").join("").toLocaleUpperCase("nl-BE");
  const photo = el("player-photo");
  const source = typeof player.photo === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(player.photo)
    ? player.photo : "";
  if (source && photo.getAttribute("src") !== source) photo.src = source;
  if (!source) photo.removeAttribute("src");
  updatePlayerPhoto();
}
function updatePlayerPhoto() {
  const photo = el("player-photo");
  const loaded = photo.hasAttribute("src") && photo.complete && photo.naturalWidth > 0;
  photo.hidden = !loaded;
  el("player-initials").hidden = loaded;
}
el("player-photo").onload = updatePlayerPhoto;
el("player-photo").onerror = updatePlayerPhoto;
el("edit-card").onclick = () => {
  card();
  el("profile-form").elements.firstName.focus();
};
function showSettings() {
  screen("settings-panel", "Instellingen", "");
  el("open-cloud-import").hidden = settingsFromGate;
  el("open-reset-progress").hidden = !progressStore || !player?.firstName || !player?.lastName;
  el("settings-training").hidden = el("open-cloud-import").hidden && el("open-reset-progress").hidden;
  el("gate-title").focus();
}
el("show-settings").onclick = () => {
  settingsFromGate = false;
  showSettings();
};
el("gate-settings").onclick = () => {
  settingsFromGate = true;
  showSettings();
};
el("close-settings").onclick = () => {
  if (settingsFromGate) location.reload();
  else returnToApp(el("app-menu-toggle"));
};
el("open-reset-progress").onclick = () => {
  screen("reset-progress-panel", "Voortgang wissen",
    "Je wist alle trainings- en spelresultaten, je 501-metingen, je instaptest en alle lopende sessies op je Trainings Lab-account. De oefeningen en trajecten die je hebt gemaakt blijven behouden, net als je spelerskaart. Wissen kan niet ongedaan worden gemaakt.");
  el("gate-title").focus();
};
el("cancel-reset-progress").onclick = showSettings;
el("reset-progress-panel").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.inert || !progressStore) return;
  const epoch = generation;
  const store = progressStore;
  form.inert = true;
  status("Je voortgang wordt gewist…");
  try {
    await store.reset();
    if (epoch !== generation) return;
    local = null;
    showSettings();
    status("Je voortgang is gewist. Je kunt opnieuw beginnen.");
  } catch (error) {
    if (epoch === generation) {
      status(error.code === "permission-denied"
        ? "Je account heeft geen toestemming om de voortgang te wissen."
        : "Wissen kon niet worden afgerond. Controleer je verbinding en probeer opnieuw.");
    }
  } finally {
    form.inert = false;
  }
};
el("open-cloud-import").onclick = () => {
  el("cloud-import").reset();
  screen("cloud-import", "Oude trainingen overzetten",
    "Meld je hier eenmalig aan met je vroegere account om je Trainings Lab-resultaten te kopiëren naar je nieuwe account.");
};
el("close-cloud-import").onclick = () => {
  el("cloud-import").reset();
  showSettings();
};
el("cloud-import").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const epoch = generation;
  const store = progressStore;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  form.reset();
  form.inert = true;
  el("logout").disabled = true;
  status("Oude trainingen ophalen…");
  try {
    const { readLegacyProgress } = await import("./legacy-import.js");
    const previous = await readLegacyProgress(email, password, loadProgress);
    if (epoch !== generation) return;
    await store.importProgress(previous);
    if (epoch !== generation) return;
    status(previous.records.length || Object.keys(previous.sessions).length
      ? "Je trainingsgegevens zijn overgezet. Bestaande resultaten bleven behouden."
      : "Bij dit account zijn geen oude Trainings Lab-trainingen gevonden.");
  } catch (error) {
    if (epoch === generation) status(message(error));
  } finally {
    form.inert = false;
    el("logout").disabled = false;
  }
};
function returnToApp(focusTarget) {
  const epoch = generation;
  return enter(epoch).then(() => {
    if (epoch === generation) focusTarget?.focus();
  }).catch(error => recovered(error, epoch));
}
el("cancel-profile").onclick = async () => {
  const form = el("profile-form");
  form.inert = true;
  try { await returnToApp(el("edit-card")); }
  finally { form.inert = false; }
};
el("import-yes").onclick = async () => {
  const epoch = generation;
  el("local-import").inert = true;
  try {
    await progressStore.importProgress(local);
    if (epoch !== generation) return;
    try { localStorage.setItem("tdf-lab-migration-complete","1"); } catch {}
    await enter(epoch);
  } catch (error) { recovered(error,epoch); }
  finally { el("local-import").inert = false; }
};
el("import-no").onclick = () => { const epoch=generation; enter(epoch).catch(error=>recovered(error,epoch)); };
onAuthStateChanged(auth, async user => {
  const epoch = ++generation;
  el("cloud-import").reset();
  player = progressStore = local = null;
  el("profile-form").reset();
  if (!user) { creating = false; login(); return; }
  screen(null,"Spelerskaart laden","Je accountgegevens worden opgehaald.");
  try {
    const loaded = await profile(user.uid);
    if (generation !== epoch) return;
    player = loaded;
    progressStore = storeFor(user.uid);
    if (!player.firstName || !player.lastName) card();
    else await next(epoch);
  } catch (error) { recovered(error,epoch); }
});
