(function(){
const C = CONTENU, FB = C.firebase || {}, $ = id => document.getElementById(id);
const base = `https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents/invites`;
const cotes = C.cotes.map(t => t.replace('{1}', C.prenom1).replace('{2}', C.prenom2));
const el = (t, c, x) => { const e = document.createElement(t); if(c) e.className = c; if(x !== undefined) e.textContent = x; return e; };
let jeton = null, exp = 0, liste = [], echecs = 0, verrou = 0, derniere = Date.now(), minuteur = null;
$('lt').textContent = $('ttl').textContent = `${C.prenom1} & ${C.prenom2}`; $('sous').textContent = C.dateTexte;
document.title = `Admin — ${C.prenom1} & ${C.prenom2}`;

function deconnexion(msg){
  jeton = null; liste = []; clearInterval(minuteur);
  $('app').hidden = true; $('login').hidden = false; $('tb').replaceChildren(); $('lerr').textContent = msg || '';
}
async function api(url, opt = {}){
  if(!jeton || Date.now() > exp){ deconnexion('Session expirée, reconnectez-vous.'); throw new Error('exp'); }
  const r = await fetch(url, {...opt, headers:{'Content-Type':'application/json', Authorization:'Bearer ' + jeton}});
  if(r.status === 401 || r.status === 403){
    deconnexion(r.status === 403 ? 'Accès refusé : ce compte n’est pas administrateur.' : 'Session expirée, reconnectez-vous.'); throw new Error('auth');
  }
  return r;
}
async function charger(){
  const tout = []; let tok = '';
  do{
    const r = await api(`${base}?pageSize=300&key=${FB.apiKey}${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`);
    const j = await r.json();
    (j.documents || []).forEach(d => { const f = d.fields || {};
      tout.push({id:d.name.split('/').pop(), n:f.n?.stringValue || '', p:f.p?.stringValue || '', t:f.t?.stringValue || '',
        c:+(f.c?.integerValue || 0), o:+(f.o?.integerValue || 0), entre:!!f.entre?.booleanValue,
        heure:f.heure?.timestampValue || '', date:f.date?.timestampValue || '', tab:f.tab?.stringValue || '', boisson:f.boisson?.stringValue || ''}); });
    tok = j.nextPageToken || '';
  } while(tok);
  await chargerReglages(); liste = tout; rendre();
}
const hr = h => h ? new Date(h).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'}) : '';
function rendre(){
  const total = liste.length, oui = liste.filter(x => x.o === 1).length, non = liste.filter(x => x.o === 0).length, att = total - oui - non, ent = liste.filter(x => x.entre).length;
  $('kT').textContent = total; $('kO').textContent = oui; $('kN').textContent = non; $('kA').textContent = att; $('kE').textContent = ent;
  const pe = oui ? Math.round(ent / oui * 100) : 0;
  $('kEs').textContent = `sur ${oui} présents (${pe} %)`; $('kEb').style.width = Math.min(100, pe) + '%';
  const po = total ? oui / total * 100 : 0, pn = total ? non / total * 100 : 0;
  $('donut').innerHTML = `<svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="15.9155" fill="none" stroke="#E7D6BF" stroke-width="6"/><circle cx="21" cy="21" r="15.9155" fill="none" stroke="#4C7A4A" stroke-width="6" stroke-dasharray="${po.toFixed(1)} ${(100 - po).toFixed(1)}" stroke-dashoffset="25"/><circle cx="21" cy="21" r="15.9155" fill="none" stroke="#B4563A" stroke-width="6" stroke-dasharray="${pn.toFixed(1)} ${(100 - pn).toFixed(1)}" stroke-dashoffset="${(25 - po).toFixed(1)}"/><text x="21" y="23.5" text-anchor="middle" font-size="8" fill="#3A2318">${total}</text></svg><div class="leg"><p><i style="background:#4C7A4A"></i>Présents : ${oui}</p><p><i style="background:#B4563A"></i>Absents : ${non}</p><p><i style="background:#E7D6BF"></i>Sans réponse : ${att}</p></div>`;
  const nc = cotes.map((_, i) => liste.filter(x => x.c === i && x.o === 1).length), mx = Math.max(1, ...nc);
  $('cotes').replaceChildren(...cotes.map((nom, i) => {
    const d = el('div', 'ligne'), l = el('div'), b = el('div', 'barre'), s = el('i');
    l.append(el('span', '', nom), el('b', '', nc[i])); s.style.width = nc[i] / mx * 100 + '%'; b.append(s); d.append(l, b); return d; }));
  const jr = []; for(let k = 13; k >= 0; k--){ const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() - k); jr.push(d); }
  const cn = jr.map(d => liste.filter(x => x.date && new Date(x.date).toDateString() === d.toDateString()).length), m = Math.max(1, ...cn);
  $('jours').replaceChildren(...jr.map((d, i) => { const c = el('div'), b = el('i');
    b.style.height = Math.round(cn[i] / m * 70) + 'px'; c.append(el('span', '', cn[i] || ''), b, el('span', '', d.getDate())); return c; }));
  tablesUI(); boissonsUI(); tableau();
}
const lien = id => (C.urlSite || location.origin).replace(/\/+$/, '') + '/?i=' + id;
const chiffres = t => t.replace(/\D/g, '');
const numWa = t => { const d = chiffres(t); if(t.trim().startsWith('+')) return d; if(d.startsWith('00')) return d.slice(2); return (C.indicatif || '') + d.replace(/^0+/, ''); };
const msgWa = x => (C.messageWhatsapp || 'Bonjour {nom}, voici votre invitation au mariage de {1} & {2} : {lien}')
  .replace('{nom}', `${x.n} ${x.p}`).replace('{1}', C.prenom1).replace('{2}', C.prenom2).replace('{lien}', lien(x.id));
/* ----- Réglages : tables et boissons ----- */
let reglages = {tables:[], boissons:[]};
const setUrl = `https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents/reglages/evenement`;
const idCourt = () => Math.random().toString(36).slice(2, 8);
const occ = id => liste.filter(x => x.tab === id && x.o !== 0).length;
const nomTable = x => (reglages.tables.find(t => t.id === x.tab) || {}).nom || '';
async function chargerReglages(){
  const r = await api(`${setUrl}?key=${FB.apiKey}`);
  if(!r.ok){ reglages = {tables:[], boissons:[]}; return; }
  const f = (await r.json()).fields || {}, L = k => (f[k]?.arrayValue?.values || []).map(v => v.stringValue);
  reglages = {tables:L('tables').map(s => { const [id, nom, pl] = s.split('|'); return {id, nom, places:+pl || 0}; }), boissons:L('boissons')};
}
async function sauverReglages(){
  const A = a => ({arrayValue:a.length ? {values:a.map(s => ({stringValue:s}))} : {}});
  const r = await api(`${setUrl}?key=${FB.apiKey}`, {method:'PATCH', body:JSON.stringify({fields:{tables:A(reglages.tables.map(t => `${t.id}|${t.nom}|${t.places}`)), boissons:A(reglages.boissons)}})});
  if(!r.ok) alert('Enregistrement impossible. Vérifiez que les règles Firestore sont à jour.');
  await chargerReglages(); rendre();
}
function tablesUI(){
  const box = $('tablesBox'); box.replaceChildren();
  reglages.tables.forEach(t => {
    const n = occ(t.id), d = el('div', 'tuile'), h = el('div', 'tt'), b = el('div', 'barre'), s = el('i'), act = el('div', 'ta');
    h.append(el('b', '', t.nom), el('span', n > t.places ? 'plein' : '', `${n} / ${t.places}`));
    s.style.width = Math.min(100, t.places ? n / t.places * 100 : 0) + '%'; b.append(s);
    const bn = el('button', '', 'Renommer'); bn.onclick = () => { const v = (prompt('Nom de la table :', t.nom) || '').replace(/\|/g, '').trim(); if(v){ t.nom = v.slice(0, 40); sauverReglages(); } };
    const bp = el('button', '', 'Places'); bp.onclick = () => { const v = parseInt(prompt('Nombre de places :', t.places), 10); if(v > 0){ t.places = v; sauverReglages(); } };
    const bs = el('button', '', 'Supprimer'); bs.onclick = () => { if(confirm(`Supprimer « ${t.nom} » ? Les invités placés ici n’auront plus de table.`)){ reglages.tables = reglages.tables.filter(x => x !== t); sauverReglages(); } };
    act.append(bn, bp, bs); d.append(h, b, act); box.append(d);
  });
  if(!reglages.tables.length) box.append(el('p', 'nb', 'Aucune table pour le moment.'));
}
function boissonsUI(){
  const box = $('boissonsBox'); box.replaceChildren();
  reglages.boissons.forEach(b => {
    const c = el('span', 'puce', b), x = el('button', '', '✕'); x.title = 'Retirer';
    x.onclick = () => { reglages.boissons = reglages.boissons.filter(y => y !== b); sauverReglages(); }; c.append(x); box.append(c);
  });
  if(!reglages.boissons.length) box.append(el('p', 'nb', 'Aucune boisson pour le moment.'));
  const cn = reglages.boissons.map(b => liste.filter(x => x.o === 1 && x.boisson === b).length), mx = Math.max(1, ...cn);
  $('boisGraph').replaceChildren(...reglages.boissons.map((b, i) => {
    const d = el('div', 'ligne'), l = el('div'), bar = el('div', 'barre'), s = el('i');
    l.append(el('span', '', b), el('b', '', cn[i])); s.style.width = cn[i] / mx * 100 + '%'; bar.append(s); d.append(l, bar); return d; }));
  if(!reglages.boissons.length) $('boisGraph').append(el('p', 'nb', 'Les choix des invités apparaîtront ici.'));
}
async function placer(x, id){
  const t = reglages.tables.find(y => y.id === id);
  if(t && occ(id) >= t.places && x.tab !== id && !confirm(`« ${t.nom} » est complète. Placer quand même ?`)){ tableau(); return; }
  await api(`${base}/${x.id}?updateMask.fieldPaths=tab&key=${FB.apiKey}`, {method:'PATCH', body:JSON.stringify({fields:id ? {tab:{stringValue:id}} : {}})});
  x.tab = id; rendre();
}
$('tf').addEventListener('submit', ev => {
  ev.preventDefault();
  const nom = $('tn').value.replace(/\|/g, '').trim(), pl = parseInt($('tp').value, 10);
  if(!nom || !(pl > 0) || reglages.tables.length >= 60) return;
  reglages.tables.push({id:idCourt(), nom:nom.slice(0, 40), places:pl}); $('tf').reset(); sauverReglages();
});
$('tmulti').onclick = () => {
  const n = parseInt(prompt('Combien de tables voulez-vous créer ?'), 10);
  if(!(n > 0) || reglages.tables.length + n > 60) return;
  const pl = parseInt(prompt('Nombre de places par table :', '8'), 10); if(!(pl > 0)) return;
  const dep = reglages.tables.length; for(let i = 1; i <= n; i++) reglages.tables.push({id:idCourt(), nom:`Table ${dep + i}`, places:pl});
  sauverReglages();
};
$('bf').addEventListener('submit', ev => {
  ev.preventDefault();
  const v = $('bn').value.replace(/\|/g, '').trim().slice(0, 40);
  if(!v || reglages.boissons.includes(v) || reglages.boissons.length >= 40) return;
  reglages.boissons.push(v); $('bf').reset(); sauverReglages();
});
const CONSEILS = [
  ['mdp', 'Mot de passe fort et unique', 'Au moins 12 caractères, jamais partagé par message. Changez-le après la fête.'],
  ['deuxfa', 'Validation en deux étapes sur votre compte Google', 'Il donne accès à toute la base : c’est le maillon le plus important.'],
  ['alertes', 'Surveiller l’onglet Utilisation de Firestore', 'À regarder dans les jours qui précèdent la fête.'],
  ['sauv', 'Sauvegarde Excel', 'Cliquez sur « Exporter (Excel) » de temps en temps et gardez une copie.'],
  ['donnees', 'Données personnelles', 'Prévenez les invités que les téléphones sont collectés, et effacez les fiches après l’événement.'],
  ['appcheck', 'App Check (reCAPTCHA), facultatif', 'Bloque les robots qui rempliraient la base. Non activé pour l’instant.'],
  ['liste', 'Liste fermée et lien personnel', 'Actif : seuls les invités créés par vous peuvent répondre.', true]
];
(() => {
  let etat = {}; try{ etat = JSON.parse(localStorage.getItem('conseils') || '{}'); }catch(e){}
  $('conseils').replaceChildren(...CONSEILS.map(([k, t, d, fixe]) => {
    const l = el('label'), i = el('input'), s = el('span'), sm = el('small', '', d);
    i.type = 'checkbox'; i.checked = !!fixe || !!etat[k]; i.disabled = !!fixe;
    i.onchange = () => { etat[k] = i.checked; try{ localStorage.setItem('conseils', JSON.stringify(etat)); }catch(e){} };
    s.append(el('b', '', t), sm); l.append(i, s); return l; }));
})();
const badge = (t, c) => el('span', 'badge ' + c, t);
function tableau(){
  const q = $('q').value.trim().toLowerCase(), f = $('f').value;
  const v = liste.filter(x => (!q || `${x.n} ${x.p} ${x.t}`.toLowerCase().includes(q)) &&
    (f === 'tous' || (f === 'oui' && x.o === 1) || (f === 'non' && x.o === 0) || (f === 'rep' && x.o === 2) || (f === 'entre' && x.entre) || (f === 'attente' && x.o === 1 && !x.entre)))
    .sort((a, b) => (a.n + a.p).localeCompare(b.n + b.p, 'fr'));
  const dup = {}; liste.forEach(x => { const k = chiffres(x.t); if(k.length >= 8) dup[k] = (dup[k] || 0) + 1; });
  const nd = Object.values(dup).filter(n => n > 1).length;
  $('nb').textContent = `${v.length} invité(s)` + (nd ? ` · ${nd} numéro(s) en double` : '');
  $('tb').replaceChildren(...v.map(x => {
    const tr = el('tr'), td = (...n) => { const e = el('td'); e.append(...n); return e; };
    const sel = el('select'), vide = el('option', '', '—'); vide.value = ''; sel.append(vide);
    reglages.tables.forEach(t => { const o = el('option', '', `${t.nom} (${Math.max(0, t.places - occ(t.id))} libres)`); o.value = t.id; sel.append(o); });
    sel.value = reglages.tables.some(t => t.id === x.tab) ? x.tab : ''; sel.onchange = () => placer(x, sel.value);
    const act = td();
    if(chiffres(x.t).length >= 8){ const w = el('a', '', 'WhatsApp'); w.href = 'https://wa.me/' + numWa(x.t) + '?text=' + encodeURIComponent(msgWa(x)); w.target = '_blank'; w.rel = 'noopener'; act.append(w); }
    if(x.entre){ const b = el('button', '', 'Remettre à zéro'); b.onclick = () => raz(x); act.append(b); }
    if(x.o !== 2 && !x.entre){ const b = el('button', '', 'Réponse à zéro'); b.onclick = () => rep0(x); act.append(b); }
    const s = el('button', '', 'Supprimer'); s.onclick = () => suppr(x); act.append(s);
    tr.append(td(el('b', '', `${x.n} ${x.p}`), ...(dup[chiffres(x.t)] > 1 ? [document.createTextNode(' '), badge('Doublon', 'b-no')] : [])), td(cotes[x.c] || ''), td(x.t), td(sel), td(x.boisson || '—'), td(badge(['Absent','Présent','En attente'][x.o], ['b-no','b-ok','b-gr'][x.o])),
      td(x.entre ? badge('Entré à ' + hr(x.heure), 'b-ok') : badge(x.o === 1 ? 'Pas encore' : '—', 'b-gr')), act);
    return tr; }));
}
async function raz(x){
  if(!confirm(`Remettre l’entrée de ${x.n} ${x.p} à zéro ?`)) return;
  await api(`${base}/${x.id}?updateMask.fieldPaths=entre&updateMask.fieldPaths=heure&key=${FB.apiKey}`, {method:'PATCH', body:JSON.stringify({fields:{entre:{booleanValue:false}}})});
  charger();
}
async function rep0(x){
  if(!confirm(`Remettre ${x.n} ${x.p} en attente de réponse ? Il pourra répondre à nouveau avec son lien.`)) return;
  await api(`${base}/${x.id}?updateMask.fieldPaths=o&updateMask.fieldPaths=rep&key=${FB.apiKey}`, {method:'PATCH', body:JSON.stringify({fields:{o:{integerValue:'2'}}})});
  charger();
}
async function suppr(x){
  if(!confirm(`Supprimer définitivement ${x.n} ${x.p} ? Son code QR ne fonctionnera plus.`)) return;
  await api(`${base}/${x.id}?key=${FB.apiKey}`, {method:'DELETE'}); charger();
}
function csv(){
  const e = s => { s = String(s ?? ''); if(/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const l = [['Nom','Post-nom','Téléphone','Côté','Table','Boisson','Présence','Entré','Heure d’entrée','Inscrit le']].concat(liste.map(x =>
    [x.n, x.p, x.t, cotes[x.c] || '', nomTable(x), x.boisson || '', ['Absent','Présent','En attente'][x.o], x.entre ? 'Oui' : 'Non', x.heure ? new Date(x.heure).toLocaleString('fr-FR') : '', x.date ? new Date(x.date).toLocaleDateString('fr-FR') : '']));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + l.map(r => r.map(e).join(';')).join('\r\n')], {type:'text/csv;charset=utf-8'}));
  a.download = 'invites.csv'; a.click();
}
$('lf').addEventListener('submit', async ev => {
  ev.preventDefault();
  if(Date.now() < verrou){ $('lerr').textContent = `Trop d’essais. Patientez ${Math.ceil((verrou - Date.now()) / 1000)} s.`; return; }
  $('lerr').textContent = '';
  try{
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FB.apiKey}`,
      {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email:$('mail').value.trim(), password:$('mdp').value, returnSecureToken:true})});
    if(!r.ok) throw new Error('login');
    const j = await r.json(); jeton = j.idToken; exp = Date.now() + (+j.expiresIn - 120) * 1000; echecs = 0; $('mdp').value = '';
  }catch(x){
    if(++echecs >= 5){ verrou = Date.now() + 60000; echecs = 0; }
    $('lerr').textContent = 'E-mail ou mot de passe incorrect.'; return;
  }
  $('login').hidden = true; $('app').hidden = false; derniere = Date.now();
  clearInterval(minuteur);
  minuteur = setInterval(() => { if(Date.now() - derniere > 30*60000) deconnexion('Déconnecté après 30 minutes d’inactivité.'); else if(!document.hidden) charger().catch(() => {}); }, 120000);
  charger().catch(() => {});
});
['click','keydown','touchstart'].forEach(e => addEventListener(e, () => derniere = Date.now()));
$('maj').onclick = () => charger().catch(() => {}); $('csv').onclick = csv; $('out').onclick = () => deconnexion('Vous êtes déconnecté.');
$('ac').innerHTML = '<option value="">Côté…</option>' + cotes.map((t, i) => `<option value="${i}">${t}</option>`).join('');
$('add').onclick = () => { $('ajout').hidden = !$('ajout').hidden; };
$('af').addEventListener('submit', async ev => {
  ev.preventDefault(); $('aerr').textContent = '';
  const n = $('an').value.trim(), p = $('ap').value.trim(), t = $('at').value.trim(), c = $('ac').value;
  if(!n || !p || c === ''){ $('aerr').textContent = 'Nom, post-nom et côté sont obligatoires.'; return; }
  const id = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''), S = v => ({stringValue:String(v)});
  try{
    const r = await api(`${base}?documentId=${id}&key=${FB.apiKey}`, {method:'POST', body:JSON.stringify({fields:{n:S(n), p:S(p), t:S(t), c:{integerValue:String(+c)}, o:{integerValue:'2'}, cote:S(cotes[+c]), date:{timestampValue:new Date().toISOString()}}})});
    if(!r.ok) throw new Error('add');
    $('af').reset(); await charger();
  }catch(e){ if(e.message === 'add') $('aerr').textContent = 'Ajout impossible. Vérifiez les règles Firestore puis réessayez.'; }
});
$('impAide').textContent = 'Une ligne par invité : Nom;Post-nom;Téléphone;N° du côté (vous pouvez coller depuis Excel). Côtés : ' + cotes.map((t, i) => `${i + 1} = ${t}`).join(', ') + '.';
$('impBtn').onclick = async () => {
  $('aerr').textContent = '';
  const lignes = $('imp').value.split(/\r?\n/).map(l => l.split(/[;\t]/).map(s => s.trim())).filter(a => a[0] || a[1]);
  if(!lignes.length) return;
  const bad = lignes.findIndex(a => !a[0] || !a[1] || !(+a[3] >= 1 && +a[3] <= cotes.length));
  if(bad >= 0){ $('aerr').textContent = `Ligne ${bad + 1} incorrecte : il faut Nom;Post-nom;Téléphone;N° du côté.`; return; }
  const racine = `projects/${FB.projectId}/databases/(default)/documents/invites/`, S = v => ({stringValue:String(v)});
  const idHex = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  const mk = a => { const c = +a[3] - 1; return {update:{name:racine + idHex(), fields:{n:S(a[0]), p:S(a[1]), t:S(a[2] || ''), c:{integerValue:String(c)}, o:{integerValue:'2'}, cote:S(cotes[c]), date:{timestampValue:new Date().toISOString()}}}, currentDocument:{exists:false}}; };
  for(let i = 0; i < lignes.length; i += 200){
    const r = await api(`https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents:commit?key=${FB.apiKey}`, {method:'POST', body:JSON.stringify({writes:lignes.slice(i, i + 200).map(mk)})});
    if(!r.ok){ $('aerr').textContent = 'Import interrompu. Vérifiez les règles Firestore et le format des lignes.'; return; }
  }
  $('imp').value = ''; $('aerr').textContent = `${lignes.length} invité(s) importé(s).`; charger();
};
$('purge').onclick = async () => {
  if(!liste.length) return;
  csv();
  if(prompt(`Une sauvegarde Excel vient d’être téléchargée.\nTapez SUPPRIMER pour effacer définitivement les ${liste.length} fiches.`) !== 'SUPPRIMER') return;
  const racine = `projects/${FB.projectId}/databases/(default)/documents/invites/`;
  for(let i = 0; i < liste.length; i += 400){
    const r = await api(`https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents:commit?key=${FB.apiKey}`, {method:'POST', body:JSON.stringify({writes:liste.slice(i, i + 400).map(x => ({delete:racine + x.id}))})});
    if(!r.ok){ alert('Suppression interrompue.'); break; }
  }
  charger();
};
$('q').addEventListener('input', tableau); $('f').addEventListener('change', tableau);
})();
