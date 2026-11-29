/**
 * Tableau des scores des serious games (kbot1.github.io/prive/) — version 2.
 * Accepte automatiquement tout nouveau jeu et garde l'historique des scores (courbes de progression).
 *
 * Installation : coller dans le projet https://script.google.com, puis
 * Déployer → Gérer les déploiements → crayon (modifier) → Version : « Nouvelle version » → Déployer.
 * (L'URL /exec reste la même.)
 * Premier déploiement : Déployer → Nouveau déploiement → Application Web,
 * « Exécuter en tant que : moi », « Qui a accès : Tout le monde ».
 */
const ENTETE = ["jeu", "prénom", "score", "détail", "mis à jour", "titre", "unité", "max"];

function classeur_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty("SHEET_ID"), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create("Scores serious games"); props.setProperty("SHEET_ID", ss.getId()); }
  return ss;
}

function feuilles_() {
  const ss = classeur_();
  let sc = ss.getSheetByName("Scores");
  if (!sc) { sc = ss.getSheets()[0]; sc.setName("Scores"); }
  const hd = sc.getRange(1, 1, 1, ENTETE.length);
  if (hd.getValues()[0].join("|") !== ENTETE.join("|")) { hd.setValues([ENTETE]); sc.setFrozenRows(1); }
  let hi = ss.getSheetByName("Historique");
  if (!hi) {
    hi = ss.insertSheet("Historique");
    hi.getRange(1, 1, 1, 4).setValues([["date", "jeu", "prénom", "score"]]);
    hi.setFrozenRows(1);
    // amorce : les scores déjà présents deviennent le premier point de chaque courbe
    const v = sc.getDataRange().getValues().slice(1).filter(r => r[0]);
    if (v.length) hi.getRange(2, 1, v.length, 4).setValues(v.map(r => [r[4] instanceof Date ? r[4] : new Date(), r[0], r[1], Number(r[2]) || 0]));
  }
  return { sc, hi };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
const iso_ = d => d instanceof Date ? d.toISOString() : String(d || "");

function doGet(e) {
  const { sc, hi } = feuilles_();
  const rows = sc.getDataRange().getValues().slice(1).filter(r => r[0]).map(r => ({
    game: String(r[0]), name: String(r[1]), total: Number(r[2]) || 0, detail: String(r[3] || "{}"),
    updated: iso_(r[4]), title: String(r[5] || ""), unit: String(r[6] || ""), max: Number(r[7]) || 0
  }));
  const out = { ok: true, v: 2, rows };
  if (e && e.parameter && e.parameter.h) {
    out.hist = hi.getDataRange().getValues().slice(1).filter(r => r[1]).map(r => [iso_(r[0]), String(r[1]), String(r[2]), Number(r[3]) || 0]);
  }
  return json_(out);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const b = JSON.parse(e.postData.contents);
    const game = String(b.game || "").toLowerCase();
    let name = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 20);
    if (!/^[a-z0-9-]{2,30}$/.test(game) || !name) return json_({ ok: false });
    if (/^[=+\-@]/.test(name)) name = "'" + name;
    const total = Math.max(0, Math.min(1e6, Math.round(Number(b.total) || 0)));
    const detail = JSON.stringify(b.detail || {}).slice(0, 45000);
    const title = String(b.title || "").replace(/^[=+\-@]/, "").slice(0, 60);
    const unit = String(b.unit || "").slice(0, 20);
    const max = Math.max(0, Math.min(1e6, Math.round(Number(b.max) || 0)));
    const { sc, hi } = feuilles_(), v = sc.getDataRange().getValues();
    let row = -1, old = null;
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][0]) === game && String(v[i][1]).toLowerCase() === name.toLowerCase()) { row = i + 1; name = String(v[i][1]); old = Number(v[i][2]) || 0; break; }
    }
    const now = new Date(), vals = [game, name, total, detail, now, title, unit, max || ""];
    if (row > 0) sc.getRange(row, 1, 1, vals.length).setValues([vals]); else sc.appendRow(vals);
    if (old === null || old !== total) hi.appendRow([now, game, name, total]);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
