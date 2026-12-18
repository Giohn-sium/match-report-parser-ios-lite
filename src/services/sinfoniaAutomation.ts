import {
  DocSlotKey,
  RefertoData,
  SinfoniaCredentials,
  UploadedDoc,
} from '../types/referto';

export interface AttachmentPayload {
  slot: Exclude<DocSlotKey, 'taccuino'>;
  tipo: '1' | '3';
  squadraSide: 'casa' | 'fuori' | null;
  filename: string;
  mimeType: string;
  base64: string;
}

export interface SinfoniaStepOptions {
  credentials: SinfoniaCredentials;
  loginAlreadyAttempted: boolean;
  matchAlreadyOpened: boolean;
  compileAlreadyStarted: boolean;
}

export function buildAttachmentPayloads(
  docs: Record<DocSlotKey, UploadedDoc | null>
): AttachmentPayload[] {
  const out: AttachmentPayload[] = [];
  const casa = docs.distintaCasa;
  if (casa) {
    out.push({
      slot: 'distintaCasa',
      tipo: '1',
      squadraSide: 'casa',
      filename: casa.name,
      mimeType: casa.mimeType,
      base64: casa.base64,
    });
  }
  const fuori = docs.distintaFuori;
  if (fuori) {
    out.push({
      slot: 'distintaFuori',
      tipo: '1',
      squadraSide: 'fuori',
      filename: fuori.name,
      mimeType: fuori.mimeType,
      base64: fuori.base64,
    });
  }
  const mod2 = docs.mod2;
  if (mod2) {
    out.push({
      slot: 'mod2',
      tipo: '3',
      squadraSide: null,
      filename: mod2.name,
      mimeType: mod2.mimeType,
      base64: mod2.base64,
    });
  }
  return out;
}

/**
 * Generates self-contained JS to run inside the Sinfonia4You WKWebView.
 * SAFETY: Strictly saves drafts only (Salva Scheda / Salva Tutto).
 * NEVER clicks "Invia al G.S.", "INVIA REFERTO", or any delete/remove button.
 */
export function buildSinfoniaInjectionScript(
  data: RefertoData,
  attachments: AttachmentPayload[],
  options: SinfoniaStepOptions
): string {
  const payloadJson = JSON.stringify({ data, attachments, options });

  return `
(async function() {
  if (window.__s4yStepRunning) return;
  window.__s4yStepRunning = true;

  const PAYLOAD = ${payloadJson};
  const { data, attachments, options } = PAYLOAD;

  const postEvent = (obj) => {
    try {
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(obj));
    } catch (e) {}
  };

  const postLog = (level, message) => {
    postEvent({ type: 'log', level, message });
  };

  const postPhase = (phase) => {
    postEvent({ type: 'phase', phase });
  };

  const postDone = (ok, message) => {
    postEvent({ type: 'done', ok, message });
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => String(s || '')
    .toUpperCase()
    .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();

  const singleLine = (s) => String(s || '').replace(/[\\r\\n]+/g, ' ').trim();

  const triggerChange = (el) => {
    if (!el) return;
    try {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
    } catch (e) {}
    try {
      if (window.jQuery) {
        window.jQuery(el).trigger('change');
      }
    } catch (e) {}
  };

  const isVisible = (el) => Boolean(el && el.offsetParent !== null && !el.disabled);

  const byIdOrName = (key) =>
    document.getElementById(key) || document.querySelector('[name="' + key + '"]');

  const findButton = (root, textIncludes) => {
    const btns = Array.from((root || document).querySelectorAll('button, input[type="button"], input[type="submit"], a'));
    const matches = btns.filter((b) => {
      const txt = (b.textContent || b.value || '').trim();
      // Safety guard: never match submit-to-GS, delete, cancel, or remove buttons
      if (/Invia al G\\.S\\.|INVIA REFERTO|Elimina|Rimuovi Persona|Cancella|\\bRimuovi\\b/i.test(txt)) return false;
      return txt.includes(textIncludes);
    });
    return matches.find(isVisible) || matches[0] || null;
  };

  const hasEditorDom = () => Boolean(
    document.querySelector('ul.ui-tabs-nav') ||
    document.querySelector('#tabs') ||
    document.querySelector('#tabs-Svolgimento') ||
    document.querySelector('#tabs-Liste') ||
    document.querySelector('a[href="#tabs-Svolgimento"]')
  );

  const waitFor = async (fn, timeoutMs = 20000, intervalMs = 250) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const res = fn();
      if (res) return res;
      await sleep(intervalMs);
    }
    return null;
  };

  const getDataRows = (container, requiredSelector) => {
    if (!container) return [];
    return Array.from(container.querySelectorAll('tr')).filter((tr) =>
      Boolean(tr.querySelector(requiredSelector))
    );
  };

  const getOrAddRow = async (container, requiredSelector, addBtnText, isRowEmptyFn) => {
    if (!container) return null;
    const existing = getDataRows(container, requiredSelector);
    if (isRowEmptyFn) {
      const emptyRow = existing.find((r) => isRowEmptyFn(r));
      if (emptyRow) return emptyRow;
    }

    const addBtn = findButton(container, addBtnText);
    if (!addBtn) return null;
    const beforeCount = existing.length;
    addBtn.click();

    const rowsAfter = await waitFor(() => {
      const curr = getDataRows(container, requiredSelector);
      return curr.length > beforeCount ? curr : null;
    }, 3000, 150);

    if (rowsAfter && rowsAfter.length > 0) {
      return rowsAfter[rowsAfter.length - 1];
    }
    const fallback = getDataRows(container, requiredSelector);
    return fallback.length > beforeCount ? fallback[fallback.length - 1] : null;
  };

  const setMinuteOption = async (mSel, minute) => {
    if (!mSel) return false;
    await waitFor(() => mSel.options && mSel.options.length > 1, 1500, 100);
    const minNum = Number(minute);
    const opts = Array.from(mSel.options || []);
    let targetOpt = null;

    if (!Number.isNaN(minNum)) {
      if (minNum <= 45) {
        targetOpt =
          opts.find((o) => o.value === String(minNum) && o.getAttribute('data-tipo') === 'G') ||
          opts.find((o) => o.value === String(minNum));
      } else {
        const rec = minNum - 45;
        targetOpt =
          opts.find((o) => o.getAttribute('data-tipo') === 'R' && (o.value === String(rec) || norm(o.text).startsWith(String(rec)))) ||
          opts.find((o) => o.value === String(minNum));
      }
    }

    if (!targetOpt) {
      targetOpt = opts.find((o) => o.value === String(minute) || norm(o.text).startsWith(String(minute) + ' '));
    }

    if (targetOpt) {
      mSel.value = targetOpt.value;
      triggerChange(mSel);
      return true;
    }
    return false;
  };

  const clickTab = async (panelId, labelText) => {
    let link =
      document.querySelector('ul.ui-tabs-nav a[href="#' + panelId + '"]') ||
      document.querySelector('a[href="#' + panelId + '"]');
    if (!link) {
      const links = Array.from(document.querySelectorAll('ul.ui-tabs-nav a, #tabs ul a'));
      const target = norm(labelText);
      link = links.find((a) => norm(a.textContent).includes(target)) || null;
    }
    if (!link) throw new Error('Tab non trovata: ' + panelId + ' (' + labelText + ')');
    link.click();
    await waitFor(() => {
      const panel = document.querySelector('#' + panelId);
      return panel && panel.offsetParent !== null;
    }, 3000, 150);
    await sleep(300);
  };

  const saveCurrentTab = async (label, panelId) => {
    const panel = panelId ? document.querySelector('#' + panelId) : null;
    const btn = (panel && findButton(panel, 'Salva Scheda')) || findButton(document, 'Salva Scheda');
    if (!btn) throw new Error('Pulsante Salva Scheda non trovato per ' + label);
    window.alert = () => true;
    window.confirm = () => true;
    btn.click();
    await sleep(1800);
    postLog('success', 'Salvata scheda: ' + label);
  };

  const STOP_WORDS = new Set([
    'ASD', 'SSD', 'ACD', 'USD', 'GSD', 'FCD', 'AC', 'FC', 'SC', 'US', 'GS',
    'POL', 'POLISPORTIVA', 'CALCIO', 'SPORT', 'SPORTIVA', 'UNIONE', 'SOCIETA',
    'CLUB', 'FOOTBALL', 'NUOVA', 'ATLETICO', 'CITTA', 'DEL', 'DELLA', 'DEI',
    'DI', 'LA', 'IL', 'LO', 'LE', 'GL', 'SAN', 'SANTA', 'SANTO'
  ]);

  const extractTeamTokens = (name) => {
    const clean = norm(name);
    const words = clean.split(' ').filter(Boolean);
    const distinctive = words.filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
    if (distinctive.length > 0) return distinctive;
    const longer = words.filter((w) => w.length > 3);
    if (longer.length > 0) return longer;
    return clean ? [clean] : [];
  };

  const findOpenBtn = (tr) => {
    const direct = tr.querySelector('button[name="MODIFICA REFERTO"], button[name="INSERISCI REFERTO"], input[name="MODIFICA REFERTO"], input[name="INSERISCI REFERTO"]');
    if (direct) return direct;
    const btns = Array.from(tr.querySelectorAll('button, input[type="button"], input[type="submit"], a'));
    return btns.find((b) => {
      const txt = (b.textContent || b.value || '').trim();
      const onClick = b.getAttribute('onclick') || '';
      if (/Invia|Elimina|Stampa|PDF|Cancella/i.test(txt)) return false;
      if (/Inserisci_Nuovo\\s*\\(/i.test(onClick)) return true;
      return /MODIFICA REFERTO|INSERISCI REFERTO|COMPILA REFERTO/i.test(txt);
    }) || null;
  };

  try {
    const url = window.location.href || '';

    // CASE 1: Login page (#S4YForm / #username / #password)
    const loginForm = document.querySelector('#S4YForm');
    const userEl = document.querySelector('#username') || document.querySelector('input[name="username"]');
    const passEl = document.querySelector('#password') || document.querySelector('input[name="password"]');

    if (loginForm && userEl && passEl) {
      const captchaEl = document.querySelector(
        'input[name*="captcha" i], input[id*="captcha" i], input[name*="codice" i], img[src*="captcha" i]'
      );
      if (captchaEl) {
        postEvent({
          type: 'need_user',
          reason: 'captcha',
          message: 'Sinfonia4You richiede un codice di sicurezza. Completalo manualmente qui sotto e premi Accedi: l\\'app continuera da sola dopo l\\'accesso.',
        });
        return;
      }

      const username = options && options.credentials ? (options.credentials.username || '').trim() : '';
      const password = options && options.credentials ? (options.credentials.password || '').trim() : '';
      if (!username || !password) {
        postEvent({
          type: 'need_credentials',
          message: 'Credenziali Sinfonia4You non salvate. Inseriscile in Impostazioni per l\\'accesso automatico oppure accedi manualmente qui sotto.',
        });
        return;
      }

      if (options && options.loginAlreadyAttempted) {
        postDone(false, 'Accesso a Sinfonia4You non riuscito. Verifica Codice Meccanografico e Password nelle Impostazioni (rispetta MAIUSCOLE/minuscole).');
        return;
      }

      const dlgButtons = Array.from(document.querySelectorAll('.ui-dialog button, #dialog-modal ~ .ui-dialog-buttonpane button'));
      for (const b of dlgButtons) {
        const t = (b.textContent || '').trim();
        if (/^Ok$/i.test(t)) {
          b.click();
          await sleep(200);
          break;
        }
      }
      const dlg = document.querySelector('#dialog-modal');
      if (dlg && dlg.parentElement && dlg.parentElement.classList.contains('ui-dialog')) {
        dlg.parentElement.style.display = 'none';
      }
      document.querySelectorAll('.ui-widget-overlay').forEach((ov) => { ov.style.display = 'none'; });

      userEl.focus();
      userEl.value = username;
      triggerChange(userEl);

      passEl.focus();
      passEl.value = password;
      triggerChange(passEl);

      postPhase('login');
      postLog('info', 'Inserimento credenziali e accesso automatico a Sinfonia4You...');
      await sleep(300);

      const submitBtn =
        document.querySelector('#S4YForm input[type="submit"]') ||
        document.querySelector('input[value*="ACCEDI"]');
      if (submitBtn) {
        submitBtn.click();
      } else {
        loginForm.submit();
      }
      return;
    }

    // CASE 2: Authenticated Sinfonia4You page, but not yet on Gestione Referti or Editor
    if (!url.includes('/gestione_referti/') && !hasEditorDom()) {
      await sleep(350);
      const loginStillPresent = Boolean(
        document.querySelector('#S4YForm') &&
        document.querySelector('#username') &&
        document.querySelector('#password')
      );
      if (!loginStillPresent && url.includes('sinfonia4you')) {
        postPhase('navigating');
        postLog('info', 'Accesso effettuato! Apertura sezione Gestione Referti...');
        window.location.href = 'https://servizi.aia-figc.it/sinfonia4you/area_utenti/area_tecnica/gestione_referti/default.asp';
        return;
      }
    }

    // CASE 3: Match list page (gestione_referti/default.asp)
    if (url.includes('/gestione_referti/') && !url.includes('/nuovo_inserimento/') && !hasEditorDom()) {
      if (options && options.matchAlreadyOpened) {
        return;
      }

      postLog('info', 'Ricerca gara nella lista Gestione Referti...');
      await waitFor(() => {
        const allRows = Array.from(document.querySelectorAll('tr'));
        return allRows.some((tr) => Boolean(findOpenBtn(tr)));
      }, 4000, 250);

      const casaTokens = extractTeamTokens(data.match.squadraCasa);
      const fuoriTokens = extractTeamTokens(data.match.squadraFuori);

      const rows = Array.from(document.querySelectorAll('tr')).reverse();
      const matchRow = rows.find((tr) => {
        if (!findOpenBtn(tr)) return false;
        const txt = norm(tr.innerText);
        const hitCasa = casaTokens.length > 0 && casaTokens.some((tok) => txt.includes(tok));
        const hitFuori = fuoriTokens.length > 0 && fuoriTokens.some((tok) => txt.includes(tok));
        return hitCasa && hitFuori;
      });

      if (!matchRow) {
        postDone(
          false,
          'Gara non trovata automaticamente nella lista Gestione Referti. Apri manualmente la gara dalla tabella qui sotto e poi premi "Compila Bozza".'
        );
        return;
      }

      const openBtn = findOpenBtn(matchRow);
      postPhase('opening_match');
      postLog('info', 'Gara trovata! Apertura editor referto (attendi caricamento Liste Gara)...');
      openBtn.click();
      return;
    }

    // CASE 4: Inside Referto Editor (nuovo_inserimento/default.asp)
    if (options && options.compileAlreadyStarted) {
      return;
    }

    postPhase('compiling');
    postLog('info', 'Editor referto aperto! Attesa caricamento schede...');

    const editorReady = await waitFor(() => hasEditorDom(), 35000, 300);
    if (!editorReady) {
      throw new Error('Editor referto non si e caricato in tempo.');
    }

    postLog('info', 'Inizio compilazione bozza su Sinfonia4You...');

    // TAB 1: Svolgimento
    await clickTab('tabs-Svolgimento', 'SVOLGIMENTO');
    const svRadio =
      document.querySelector('#svolgimento_' + data.defaults.svolgimento) ||
      document.querySelector('input[name="svolgimento"][value="' + data.defaults.svolgimento + '"]');
    if (svRadio) {
      svRadio.click();
      svRadio.checked = true;
      triggerChange(svRadio);
    }
    await saveCurrentTab('Svolgimento', 'tabs-Svolgimento');

    // TAB 2: Sicurezza
    await clickTab('tabs-Ordine', 'SICUREZZA');
    const ordRadio =
      document.querySelector('#ordine_' + data.defaults.misureOrdine) ||
      document.querySelector('input[name="misure_ordine"][value="' + data.defaults.misureOrdine + '"]');
    const ambRadio =
      document.querySelector('#ambulanza_' + data.defaults.ambulanza) ||
      document.querySelector('input[name="presenza_ambulanza"][value="' + data.defaults.ambulanza + '"]');
    if (ordRadio) { ordRadio.click(); ordRadio.checked = true; triggerChange(ordRadio); }
    if (ambRadio) { ambRadio.click(); ambRadio.checked = true; triggerChange(ambRadio); }
    await saveCurrentTab('Sicurezza', 'tabs-Ordine');

    // TAB 3: Liste Gara (ONLY involved players & staff)
    await clickTab('tabs-Liste', 'LISTE GARA');
    const selectLoaded = await waitFor(
      () => byIdOrName('tc_p_1') || document.querySelector('select[name^="tc_p_"]'),
      40000,
      300
    );
    if (!selectLoaded) throw new Error('Liste Gara non si e caricata in tempo.');

    await waitFor(() => {
      const sel = byIdOrName('tc_p_1') || document.querySelector('select[name^="tc_p_"]');
      return sel && sel.options && sel.options.length > 1;
    }, 8000, 250);

    const findPersonValue = (selectEl, surname, name) => {
      const target1 = norm(surname + ' ' + name);
      const target2 = norm(surname);
      const opts = Array.from(selectEl.options);
      let found = opts.find((o) => norm(o.text).includes(target1));
      if (!found && target2.length >= 4) {
        found = opts.find((o) => norm(o.text).startsWith(target2 + ' '));
      }
      return found ? found.value : null;
    };

    const addMissingPerson = async (team, surname, name, birthDate) => {
      let addBtn = document.querySelector(team === 'casa' ? '.aggiungi_persona_casa' : '.aggiungi_persona_fuori');
      if (!addBtn) {
        const personaBtns = Array.from(document.querySelectorAll('#tabs-Liste button, #tabs-Liste input[type="button"]'))
          .filter((b) => isVisible(b) && /AGGIUNGI PERSONA/i.test((b.textContent || b.value || '').trim()));
        addBtn = team === 'casa' ? personaBtns[0] : personaBtns[1];
      }
      if (!addBtn) return false;
      addBtn.click();
      await waitFor(() => document.querySelector('#add_persona') && document.querySelector('#add_persona').offsetParent !== null, 5000);

      // Leave BOTH Matricola and Luogo di Nascita blank per verified Sinfonia4You quirk
      const mat = document.querySelector('#add_persona_matricola');
      const cog = document.querySelector('#add_persona_cognome');
      const nom = document.querySelector('#add_persona_nome');
      const ddn = document.querySelector('#add_persona_ddn');
      const com = document.querySelector('#com_search_1_0');
      const sex = document.querySelector('#add_persona_sesso');

      if (mat) mat.value = '';
      if (cog) cog.value = surname;
      if (nom) nom.value = name;
      if (ddn) { ddn.value = birthDate || '01/01/1900'; triggerChange(ddn); }
      if (com) com.value = '';
      if (sex) sex.value = 'M';

      const confirmSpan = Array.from(document.querySelectorAll('.ui-dialog-buttonpane button span'))
        .find((s) => s.textContent && s.textContent.includes('Conferma'));
      if (!confirmSpan) return false;
      confirmSpan.click();

      const closed = await waitFor(() => {
        const dlg = document.querySelector('#add_persona');
        return !dlg || dlg.offsetParent === null;
      }, 10000);
      await sleep(500);
      return Boolean(closed);
    };

    const fillPlayerRows = async (team, roleType) => {
      const list = data.players.filter((p) => p.team === team && p.roleType === roleType);
      const prefix = (roleType === 'titolare' ? 't' : 's') + (team === 'casa' ? 'c' : 'f');
      const nList = Array.from(document.querySelectorAll('select[name^="' + prefix + '_n_"]'));
      const pList = Array.from(document.querySelectorAll('select[name^="' + prefix + '_p_"]'));
      const cList = roleType === 'titolare'
        ? Array.from(document.querySelectorAll('select[name^="' + prefix + '_c_"]'))
        : [];
      const rList = Array.from(document.querySelectorAll('select[name^="' + prefix + '_r_"]'));
      const ndList = Array.from(document.querySelectorAll('input[name^="' + prefix + '_nd_"]'));

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const rowIdx = i + 1;
        const numEl = byIdOrName(prefix + '_n_' + rowIdx) || nList[i] || null;
        const perEl = byIdOrName(prefix + '_p_' + rowIdx) || pList[i] || null;
        const capEl = roleType === 'titolare'
          ? (byIdOrName(prefix + '_c_' + rowIdx) || cList[i] || null)
          : null;
        const docEl = byIdOrName(prefix + '_r_' + rowIdx) || rList[i] || null;
        const ndEl = byIdOrName(prefix + '_nd_' + rowIdx) || ndList[i] || null;

        if (!numEl || !perEl) {
          postLog('warn', 'Riga lista non disponibile: ' + prefix + ' #' + rowIdx);
          continue;
        }

        numEl.value = p.shirtNumber;
        triggerChange(numEl);

        let optVal = findPersonValue(perEl, p.surname, p.name);
        if (!optVal) {
          postLog('info', 'Aggiungo tesserato mancante: ' + p.surname + ' ' + p.name);
          await addMissingPerson(team, p.surname, p.name, p.birthDate);
          optVal = findPersonValue(perEl, p.surname, p.name);
        }

        if (optVal) {
          perEl.value = optVal;
          triggerChange(perEl);
        } else {
          postLog('warn', 'Tesserato non trovato in elenco: ' + p.surname + ' ' + p.name);
        }

        if (capEl && p.captainRole) {
          capEl.value = p.captainRole;
          triggerChange(capEl);
        }
        if (docEl) {
          docEl.value = p.docType || '1';
          triggerChange(docEl);
        }
        if (ndEl && p.docNumber) {
          ndEl.value = p.docNumber;
          triggerChange(ndEl);
        }
      }
    };

    const fillStaffRows = async (team) => {
      const list = data.staff.filter((s) => s.team === team);
      const prefix = 'd' + (team === 'casa' ? 'c' : 'f');
      const dList = Array.from(document.querySelectorAll('select[name^="' + prefix + '_d_"]'));
      const pList = Array.from(document.querySelectorAll('select[name^="' + prefix + '_p_"]'));
      const rList = Array.from(document.querySelectorAll('select[name^="' + prefix + '_r_"]'));
      const ndList = Array.from(document.querySelectorAll('input[name^="' + prefix + '_nd_"]'));

      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const rowIdx = i + 1;
        const roleEl = byIdOrName(prefix + '_d_' + rowIdx) || dList[i] || null;
        const perEl = byIdOrName(prefix + '_p_' + rowIdx) || pList[i] || null;
        const docEl = byIdOrName(prefix + '_r_' + rowIdx) || rList[i] || null;
        const ndEl = byIdOrName(prefix + '_nd_' + rowIdx) || ndList[i] || null;
        if (!roleEl || !perEl) continue;

        roleEl.value = s.roleCode;
        triggerChange(roleEl);

        let optVal = findPersonValue(perEl, s.surname, s.name);
        if (!optVal) {
          await addMissingPerson(team, s.surname, s.name, s.birthDate);
          optVal = findPersonValue(perEl, s.surname, s.name);
        }
        if (optVal) {
          perEl.value = optVal;
          triggerChange(perEl);
        } else {
          postLog('warn', 'Dirigente non trovato: ' + s.surname + ' ' + s.name);
        }

        if (docEl) { docEl.value = s.docType || '5'; triggerChange(docEl); }
        if (ndEl && s.docNumber) { ndEl.value = s.docNumber; triggerChange(ndEl); }
      }
    };

    await fillPlayerRows('casa', 'titolare');
    await fillPlayerRows('casa', 'riserva');
    await fillStaffRows('casa');
    await fillPlayerRows('fuori', 'titolare');
    await fillPlayerRows('fuori', 'riserva');
    await fillStaffRows('fuori');
    await saveCurrentTab('Liste Gara', 'tabs-Liste');

    // TAB 4: Durata
    await clickTab('tabs-Durata', 'DURATA');
    const tablesDurata = Array.from(document.querySelectorAll('#tabs-Durata table'));

    for (const tb of tablesDurata) {
      if ((tb.innerText || '').includes('Intervallo')) {
        const inp = tb.querySelector('input.minuti_evento');
        if (inp) {
          inp.value = String(data.duration.intervalloMin ?? 10);
          triggerChange(inp);
        }
      }
    }

    const findDurataBlock = (halfLabel) => {
      const otherLabel = halfLabel.includes('1') ? '2 Tempo' : '1 Tempo';
      const candidates = Array.from(document.querySelectorAll('#tabs-Durata table, #tabs-Durata fieldset, #tabs-Durata div'))
        .filter((el) => {
          const txt = el.innerText || '';
          return txt.includes(halfLabel) && !txt.includes(otherLabel) && Boolean(findButton(el, 'Aggiungi Evento'));
        });
      candidates.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
      return candidates[0] || tablesDurata.find((t) => (t.innerText || '').includes(halfLabel)) || null;
    };

    const addRecupero = async (halfLabel, mins) => {
      if (!mins || mins <= 0) return;
      const container = findDurataBlock(halfLabel);
      if (!container) {
        postLog('warn', 'Sezione Durata non trovata per ' + halfLabel);
        return;
      }

      const existingRows = getDataRows(container, 'select[name="evento"]');
      const existingRecRow = existingRows.find((r) => {
        const sel = r.querySelector('select[name="evento"]');
        return sel && sel.value === '4';
      });
      if (existingRecRow) {
        const minInp = existingRecRow.querySelector('input.minuti_evento');
        if (minInp) {
          minInp.value = String(mins);
          triggerChange(minInp);
        }
        return;
      }

      const targetRow = await getOrAddRow(
        container,
        'select[name="evento"]',
        'Aggiungi Evento',
        (r) => {
          const s = r.querySelector('select[name="evento"]');
          return Boolean(s && (!s.value || s.value === '0'));
        }
      );
      if (!targetRow) {
        postLog('warn', 'Impossibile aggiungere riga recupero per ' + halfLabel);
        return;
      }

      const sel = targetRow.querySelector('select[name="evento"]');
      const minInp = targetRow.querySelector('input.minuti_evento');
      if (sel) { sel.value = '4'; triggerChange(sel); }
      if (minInp) { minInp.value = String(mins); triggerChange(minInp); }
    };

    await addRecupero('1 Tempo', data.duration.recupero1Min);
    await addRecupero('2 Tempo', data.duration.recupero2Min);
    await saveCurrentTab('Durata', 'tabs-Durata');

    // TAB 5: Reti
    await clickTab('tabs-Reti', 'RETI');
    for (const team of ['casa', 'fuori']) {
      const table = document.querySelector(team === 'casa' ? '#Table_Reti_Casa' : '#Table_Reti_Fuori');
      if (!table) {
        postLog('warn', 'Tabella Reti non trovata per ' + team);
        continue;
      }
      const teamGoals = data.goals.filter((g) => g.team === team);
      let insertedGoals = 0;
      for (const g of teamGoals) {
        const row = await getOrAddRow(
          table,
          'select[name="tempo"]',
          'Aggiungi Rete',
          (r) => {
            const s = r.querySelector('select[name="tempo"]');
            return Boolean(s && (!s.value || s.value === '0'));
          }
        );
        if (!row) {
          postLog('warn', 'Impossibile ottenere riga Rete per ' + team);
          continue;
        }
        const tSel = row.querySelector('select[name="tempo"]');
        const mSel = row.querySelector('select[name="minuto"]');
        const rigChk = row.querySelector('input.rigore_rete');
        if (tSel) {
          tSel.value = String(g.half);
          triggerChange(tSel);
          await sleep(250);
        }
        await setMinuteOption(mSel, g.minute);
        if (rigChk) {
          rigChk.checked = Boolean(g.isPenalty);
          triggerChange(rigChk);
        }
        insertedGoals++;
      }
      if (teamGoals.length > 0) {
        postLog('info', 'Reti ' + team + ': compilate ' + insertedGoals + '/' + teamGoals.length);
      }
    }
    await saveCurrentTab('Reti', 'tabs-Reti');

    // TAB 6: Disciplina (spans 3 sibling <tr> rows: [tempo/minuto/persona], [motivo], [textarea])
    await clickTab('tabs-Disciplina', 'DISCIPLINA');
    const panelTitleMap = {
      AMMONIZIONE_CALCIATORI: 'AMMONIZIONE CALCIATORI',
      ESPULSIONE_CALCIATORI: 'ESPULSIONE CALCIATORI',
      AMMONIZIONE_DIRIGENTI: 'AMMONIZIONE DIRIGENTI',
      ESPULSIONE_DIRIGENTI: 'ESPULSIONE DIRIGENTI',
    };

    const findInRowGroup = (startRow, selector) => {
      if (!startRow) return null;
      let el = startRow.querySelector(selector);
      if (el) return el;
      let cur = startRow.nextElementSibling;
      let steps = 0;
      while (cur && steps < 4) {
        if (cur.querySelector('select[name="persona"]')) break;
        const curTxt = cur.textContent || '';
        if (curTxt.includes('Aggiungi Provvedimento')) break;
        el = cur.querySelector(selector);
        if (el) return el;
        cur = cur.nextElementSibling;
        steps++;
      }
      return null;
    };

    const matchDisciplinaPerson = (pSel, d) => {
      if (!pSel) return null;
      const opts = Array.from(pSel.options || []);
      const numStr = String(d.shirtNumber || '').trim();
      if (numStr && (d.category === 'AMMONIZIONE_CALCIATORI' || d.category === 'ESPULSIONE_CALCIATORI')) {
        const numRe = new RegExp('^\\\\*?\\\\s*' + numStr + '\\\\s*-');
        const byNum = opts.find((o) => numRe.test((o.text || '').trim()));
        if (byNum) return byNum;
      }
      const fullNorm = norm(d.personFullName);
      if (fullNorm) {
        const byFull = opts.find((o) => norm(o.text).includes(fullNorm));
        if (byFull) return byFull;
        const firstWord = fullNorm.split(' ').find((w) => w.length >= 3);
        if (firstWord) {
          const bySurname = opts.find((o) => norm(o.text).includes(firstWord));
          if (bySurname) return bySurname;
        }
      }
      return null;
    };

    for (const d of data.disciplinary) {
      const titleNeedle = panelTitleMap[d.category];
      const headers = Array.from(
        document.querySelectorAll('#accordion_disciplina h3, #tabs-Disciplina .ui-accordion-header, #tabs-Disciplina h3')
      );
      const header = headers.find((h) => norm(h.textContent).includes(titleNeedle));
      if (!header) {
        postLog('warn', 'Sezione Disciplina non trovata: ' + titleNeedle);
        continue;
      }

      if (!header.classList.contains('ui-state-active')) {
        const linkOrHeader = header.querySelector('a') || header;
        linkOrHeader.click();
        await sleep(350);
      }

      const panel = header.nextElementSibling;
      if (!panel) {
        postLog('warn', 'Pannello Disciplina non trovato per ' + titleNeedle);
        continue;
      }

      const addBtns = Array.from(panel.querySelectorAll('button, input[type="button"], a'))
        .filter((b) => {
          const txt = (b.textContent || b.value || '').trim();
          return !/Invia|Elimina|Cancella|\\bRimuovi\\b/i.test(txt) && txt.includes('Aggiungi Provvedimento');
        });
      const addBtn = d.team === 'casa' ? addBtns[0] : addBtns[1];
      const targetContainer = addBtn
        ? (addBtn.closest('table') || addBtn.parentElement?.closest('table') || panel)
        : null;

      if (!targetContainer) {
        postLog('warn', 'Tabella Disciplina non trovata per ' + d.category + ' ' + d.team);
        continue;
      }

      const existingRows = getDataRows(targetContainer, 'select[name="persona"]');
      const reusableRow = existingRows.find((r) => {
        const r_pSel = r.querySelector('select[name="persona"]');
        if (!r_pSel || !r_pSel.value || r_pSel.value === '0') return false;
        const matchedOpt = matchDisciplinaPerson(r_pSel, d);
        if (!matchedOpt || matchedOpt.value !== r_pSel.value) return false;
        const r_tSel = r.querySelector('select[name="tempo"]');
        const r_motSel =
          findInRowGroup(r, 'select[name="motivo"]') ||
          findInRowGroup(r, 'select.motivo_provvedimento');
        const motEmpty = !r_motSel || !r_motSel.value || r_motSel.value === '0';
        return (r_tSel && r_tSel.value === String(d.half)) || motEmpty;
      });

      const row =
        reusableRow ||
        (await getOrAddRow(
          targetContainer,
          'select[name="persona"]',
          'Aggiungi Provvedimento',
          (r) => {
            const s = r.querySelector('select[name="persona"]');
            return Boolean(s && (!s.value || s.value === '0'));
          }
        ));
      if (!row) {
        postLog('warn', 'Impossibile aggiungere provvedimento per ' + d.personFullName);
        continue;
      }

      const tSel = row.querySelector('select[name="tempo"]');
      const mSel = row.querySelector('select[name="minuto"]');
      const pSel = row.querySelector('select[name="persona"]');

      if (tSel) {
        tSel.value = String(d.half);
        triggerChange(tSel);
        await sleep(250);
      }
      await setMinuteOption(mSel, d.minute);

      if (pSel) {
        const opt = matchDisciplinaPerson(pSel, d);
        if (opt) {
          pSel.value = opt.value;
          triggerChange(pSel);
          await sleep(150);
        } else {
          postLog('warn', 'Persona non trovata in Disciplina: ' + d.personFullName);
        }
      }

      const motSel =
        findInRowGroup(row, 'select[name="motivo"]') ||
        findInRowGroup(row, 'select.motivo_provvedimento');
      const txt = findInRowGroup(row, 'textarea');

      if (motSel && d.motivoCode) {
        await waitFor(() => motSel.options && motSel.options.length > 1, 1000, 100);
        motSel.value = String(d.motivoCode);
        triggerChange(motSel);
        await sleep(100);
        if (motSel.value !== String(d.motivoCode)) {
          postLog('warn', 'Motivo non trovato (' + d.motivoCode + ') per ' + d.personFullName);
        }
      } else if (d.motivoCode) {
        postLog('warn', 'Campo motivo non trovato per ' + d.personFullName);
      }

      const cleanDesc = singleLine(d.description);
      if (txt && cleanDesc) {
        txt.value = cleanDesc;
        triggerChange(txt);
      } else if (cleanDesc) {
        postLog('warn', 'Campo descrizione non trovato per ' + d.personFullName);
      }
    }
    await saveCurrentTab('Disciplina', 'tabs-Disciplina');

    // TAB 7: Sostituzioni
    await clickTab('tabs-Sostituzioni', 'SOSTITUZIONI');
    const subTablesFallback = Array.from(document.querySelectorAll('#tabs-Sostituzioni table'))
      .filter((tb) => Boolean(findButton(tb, 'Aggiungi Sostituzione')));

    for (const sub of data.substitutions) {
      const table =
        document.querySelector(sub.team === 'casa' ? '#Table_Sostituzioni_Casa' : '#Table_Sostituzioni_Fuori') ||
        (sub.team === 'casa' ? subTablesFallback[0] : subTablesFallback[1]);
      if (!table) {
        postLog('warn', 'Tabella Sostituzioni non trovata per ' + sub.team);
        continue;
      }

      const row = await getOrAddRow(
        table,
        'select[name="esce"]',
        'Aggiungi Sostituzione',
        (r) => {
          const s = r.querySelector('select[name="esce"]');
          return Boolean(s && (!s.value || s.value === '0'));
        }
      );
      if (!row) {
        postLog('warn', 'Impossibile ottenere riga Sostituzione per ' + sub.team);
        continue;
      }

      const tSel = row.querySelector('select[name="tempo"]');
      const mSel = row.querySelector('select[name="minuto"]');
      const outSel = row.querySelector('select[name="esce"]');
      const inSel = row.querySelector('select[name="entra"]');

      if (tSel) {
        tSel.value = String(sub.half);
        triggerChange(tSel);
        await sleep(250);
      }
      await setMinuteOption(mSel, sub.minute);

      if (outSel) {
        const outNumRe = sub.outShirtNumber ? new RegExp('^\\\\*?\\\\s*' + sub.outShirtNumber + '\\\\b') : null;
        const optOut =
          (outNumRe && Array.from(outSel.options).find((o) => outNumRe.test(o.text.trim()))) ||
          Array.from(outSel.options).find((o) => sub.outName && norm(o.text).includes(norm(sub.outName)));
        if (optOut) { outSel.value = optOut.value; triggerChange(outSel); }
        else { postLog('warn', 'Giocatore uscente non trovato: #' + sub.outShirtNumber); }
      }
      if (inSel) {
        const inNumRe = sub.inShirtNumber ? new RegExp('^\\\\*?\\\\s*' + sub.inShirtNumber + '\\\\b') : null;
        const optIn =
          (inNumRe && Array.from(inSel.options).find((o) => inNumRe.test(o.text.trim()))) ||
          Array.from(inSel.options).find((o) => sub.inName && norm(o.text).includes(norm(sub.inName)));
        if (optIn) { inSel.value = optIn.value; triggerChange(inSel); }
        else { postLog('warn', 'Giocatore entrante non trovato: #' + sub.inShirtNumber); }
      }
    }
    await saveCurrentTab('Sostituzioni', 'tabs-Sostituzioni');

    // TAB 8: Note (optional)
    if (singleLine(data.notePubblico) || singleLine(data.noteVarie)) {
      await clickTab('tabs-Note', 'NOTE');
      const np = document.querySelector('#note_pubblico_incidenti');
      const nv = document.querySelector('#note_varie_eventuali');
      if (np && singleLine(data.notePubblico)) { np.value = singleLine(data.notePubblico); triggerChange(np); }
      if (nv && singleLine(data.noteVarie)) { nv.value = singleLine(data.noteVarie); triggerChange(nv); }
      await saveCurrentTab('Note', 'tabs-Note');
    }

    // TAB 9: Allegati (upload 3 non-taccuino files)
    if (attachments && attachments.length > 0) {
      await clickTab('tabs-Allegati', 'ALLEGATI');
      const tableAll = document.querySelector('#Table_Allegati_Referto') || document.querySelector('#tabs-Allegati');
      for (const att of attachments) {
        const row = await getOrAddRow(
          tableAll,
          'select[name="tipo"]',
          'Aggiungi Allegato',
          (r) => {
            const s = r.querySelector('select[name="tipo"]');
            const f = r.querySelector('input[type="file"]');
            return Boolean(s && (!s.value || s.value === '0') && f && !f.disabled);
          }
        );
        if (!row) {
          postLog('warn', 'Riga Allegato non disponibile per ' + att.filename);
          continue;
        }

        const tipoSel = row.querySelector('select[name="tipo"]');
        const sqSel = row.querySelector('select[name="squadra"]');
        const fileInp = row.querySelector('input[type="file"]');

        if (tipoSel) {
          tipoSel.value = att.tipo;
          triggerChange(tipoSel);
          await sleep(250);
        }

        if (sqSel && att.squadraSide) {
          await waitFor(() => !sqSel.disabled, 1200, 100);
          const teamTokens = extractTeamTokens(
            att.squadraSide === 'casa' ? data.match.squadraCasa : data.match.squadraFuori
          );
          const optSq = Array.from(sqSel.options).find((o) => {
            const t = norm(o.text);
            return teamTokens.some((tok) => t.includes(tok));
          });
          if (optSq) { sqSel.value = optSq.value; triggerChange(sqSel); }
        }

        if (fileInp) {
          const bin = atob(att.base64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const file = new File([bytes], att.filename, { type: att.mimeType });
          const dt = new DataTransfer();
          dt.items.add(file);
          fileInp.files = dt.files;
          triggerChange(fileInp);
          await sleep(250);
          if (!fileInp.files || fileInp.files.length === 0) {
            postLog('warn', 'Selezione file programmatica non supportata per ' + att.filename);
          }
        }

        const allegaBtn = findButton(row, 'ALLEGA');
        if (allegaBtn) {
          allegaBtn.click();
          await sleep(1800);
          postLog('success', 'Allegato caricato: ' + att.filename);
        } else {
          postLog('warn', 'Pulsante ALLEGA non trovato per ' + att.filename);
        }
      }
    }

    // FINAL SAVE: Salva Tutto (NEVER Invia al G.S.)
    const salvaTuttoBtn = findButton(document, 'Salva Tutto');
    if (salvaTuttoBtn) {
      window.alert = () => true;
      window.confirm = () => true;
      salvaTuttoBtn.click();
      await sleep(1800);
    }

    postDone(
      true,
      'Bozza completata e salvata con "Salva Tutto"! Controlla tutti i dati nella schermata qui sotto e premi manualmente "Invia al G.S." quando sei pronto.'
    );
  } catch (err) {
    postDone(false, 'Errore automazione: ' + (err && err.message ? err.message : String(err)));
  } finally {
    window.__s4yStepRunning = false;
  }
})();
true;
`;
}
