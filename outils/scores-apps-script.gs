/**
 * Tableau des scores des serious games (kbot1.github.io/prive/).
 * À coller dans un nouveau projet sur https://script.google.com, puis :
 * Déployer → Nouveau déploiement → type « Application Web »,
 * « Exécuter en tant que : moi », « Qui a accès : Tout le monde ».
 * Au premier appel, le script crée un Google Sheets « Scores serious games » dans ton Drive.
 */
const JEUX = ["archipel", "maths", "feynman2", "prehistoire"];

function feuille_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty("SHEET_ID"), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create("Scores serious games");
    props.setProperty("SHEET_ID", ss.getId());
  }
  let sh = ss.getSheetByName("Scores");
  if (!sh) {
    sh = ss.getSheets()[0];
    sh.setName("Scores");
    sh.getRange(1, 1, 1, 5).setValues([["jeu", "prénom", "étoiles", "détail", "mis à jour"]]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const v = feuille_().getDataRange().getValues();
  const rows = v.slice(1).filter(r => r[0]).map(r => ({
    game: String(r[0]), name: String(r[1]), total: Number(r[2]) || 0, detail: String(r[3] || "{}"),
    updated: r[4] instanceof Date ? r[4].toISOString() : String(r[4] || "")
  }));
  const g = e && e.parameter && e.parameter.game;
  return json_({ ok: true, rows: g ? rows.filter(r => r.game === g) : rows });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const b = JSON.parse(e.postData.contents);
    const game = String(b.game || "");
    let name = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 20);
    if (JEUX.indexOf(game) < 0 || !name) return json_({ ok: false });
    if (/^[=+\-@]/.test(name)) name = "'" + name;
    const total = Math.max(0, Math.min(1000, Math.round(Number(b.total) || 0)));
    const detail = JSON.stringify(b.detail || {}).slice(0, 40000);
    const sh = feuille_(), v = sh.getDataRange().getValues();
    let row = -1;
    for (let i = 1; i < v.length; i++) {
      if (v[i][0] === game && String(v[i][1]).toLowerCase() === name.toLowerCase()) { row = i + 1; name = String(v[i][1]); break; }
    }
    const vals = [game, name, total, detail, new Date()];
    if (row > 0) sh.getRange(row, 1, 1, 5).setValues([vals]); else sh.appendRow(vals);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
