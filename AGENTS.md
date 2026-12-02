# Akari Manager — Integrazione Home Assistant (HACS)

Custom component HA per gestire i dispositivi Akari: pannello nella barra laterale (stato e configurazione) e servizi verso la REST API del firmware. Nessuna entita' e nessun dispositivo: RAM, uptime, overlay e riavvio li pubblica il firmware via MQTT discovery, sotto l'unico dispositivo MQTT dell'istanza.

## Struttura

```
custom_components/akari_manager/
  __init__.py        setup/unload della entry: client API, rimozione entita'/dispositivi legacy
  panel.py           registra pannello e cartella frontend versionata (/akari_manager_static/<hash>/)
  websocket_api.py   comandi del pannello: devices, overview, config, config_save, restart
  services.py        servizi HA get_config_section, update_config_section (admin), get_devices
  api_client.py      client HTTP verso il firmware (AkariError, AkariConnectionError, AkariAuthError, AkariRequestError)
  config_flow.py     setup (MQTT o manuale), reauth, opzioni (host, porta, chiave)
  const.py           costanti, CONFIG_SECTIONS
  frontend/
    akari-panel.js   <akari-manager-panel>: intestazione, scelta dispositivo, schede, barra di salvataggio, dialoghi
    views/           status-view, io-view, entity-editor, boards-view, system-view
    ui/              styles (variabili del tema HA), controls (campi, toggle, scelta pin), dialog
    lib/             api, model (DeviceModel: sezioni, originale, modifiche), entities, pins (adattatori, uso pin, validazione), schema (campi in italiano con default del firmware), format, icons
    vendor/          lit.js (Lit 3.3.1, file unico) e NOTICE
tests/frontend/      test node --test della logica (entities, pins)
```

## Versione corrente: 3.0.0

## Architettura

- Frontend in Lit, file unico in `vendor/`, moduli ES senza build. La cartella e' servita con l'hash dei file nel percorso: ogni versione ha URL nuovi, quindi niente cache vecchia.
- Il pannello carica tutte le 15 sezioni in una chiamata (`akari_manager/config`), lavora su una copia (`DeviceModel`) e salva solo le sezioni cambiate in una chiamata (`config_save`, admin). Nessun aggiornamento automatico: Stato si aggiorna col pulsante.
- Le entita' (luci, switch, tapparelle, ingressi, sensori) sono una vista unica sulle 5 sezioni del firmware; `lib/entities.js` legge e riscrive senza perdere campi sconosciuti, ordine e nomi (`_name` = commento eol per switch/luci/ingressi, `name` per tapparelle/sensori). `command_whitelist` diventa l'interruttore «Ripristina l'ultimo comando».
- Validazione prima del salvataggio (`lib/pins.js`): chip mancante o vuoto, pin fuori range o gia' usato (ingresso letto come ritorno di stato e come sensore binario con lo stesso topic e' ammesso), topic duplicati o non validi, chip con lo stesso indirizzo, sensori Modbus/1-Wire incompleti.
- Topic di entita' gia' salvate non modificabili dal pannello (cambiarli crea entita' nuove in HA).
- Scritture solo per amministratori (WS `config_save` e `restart`, servizio `update_config_section`).
- API key rifiutata → `ConfigEntryAuthFailed` → reauth. Opzioni: host, porta, chiave, con verifica del `device_id` e ricarica della entry.
- Versione minima HA 2024.11.0.

## Limiti del firmware che il pannello rispetta

- Il salvataggio di una sezione riscrive il file: i commenti scritti a mano si perdono (restano i nomi delle entita'). Il pannello lo dice prima di salvare.
- Il firmware unisce le chiavi di primo livello (`dict.update`): un chip gia' salvato non si puo' togliere. Si possono togliere solo quelli aggiunti e non ancora salvati.

## Test

`node --test tests/frontend/*.test.mjs`. Prove visive su pagina locale con dati finti/letti dal dispositivo e Playwright: mai installare un Home Assistant di prova.

## Regole

- Pannello senza aggiornamento automatico
- Dependencies manifest: `mqtt`, `http`, `frontend`, `panel_custom`
- Repo: `git@github.com:mattiagosetto9/ha-akari-manager.git`, branch `main`
