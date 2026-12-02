# Akari Manager — Integrazione Home Assistant (HACS)

Custom component HA per gestire dispositivi Akari: pannello sidebar (diagnostica + config editor) e servizi verso la REST API del firmware. Nessuna entita' e nessun dispositivo: dalla v2.6.0 RAM, uptime, overlay e riavvio li pubblica il firmware via MQTT discovery, sotto l'unico dispositivo MQTT dell'istanza.

## Struttura

```
custom_components/akari_manager/
  __init__.py          — async_setup (panel + WS) + async_setup_entry (client API, rimozione entita'/dispositivi legacy)
  config_flow.py       — UI setup/discovery MQTT
  api_client.py        — client HTTP verso firmware REST API
  websocket_api.py     — WS handlers per il pannello frontend
  const.py             — costanti, path API, CONFIG_SECTIONS
  frontend/panel.js    — pannello sidebar vanilla web component
  manifest.json        — metadata (versione, dependencies)
  services.yaml        — definizione servizi HA
```

## Versione corrente: 2.7.0

## Architettura

- **Niente entita' ne' dispositivi** (v2.6.0): `async_setup_entry` rimuove a ogni avvio quelle rimaste dalle versioni precedenti (entita' e dispositivo della config entry). Gli stessi entity_id (`sensor.<istanza>_uptime`, `_ram_utilizzata`, `_ram_totale`, `binary_sensor.<istanza>_filesystem_overlay`, `button.<istanza>_riavvia_servizio`) li crea il firmware via MQTT. Nessun polling: l'API si chiama solo dal pannello e dai servizi.
- `hass.data[DOMAIN][entry_id]` e' l'`AkariApiClient` della entry.
- Scritture solo per amministratori: WS `config_update` e `restart` con `require_admin`, servizio `update_config_section` registrato come admin service. Le letture restano aperte.
- API key rifiutata all'avvio → `ConfigEntryAuthFailed` → flusso di reauth (`reauth_confirm`). Le opzioni cambiano host, porta e chiave (verifica che risponda lo stesso `device_id`) e ricaricano la entry.
- Versione minima HA in `hacs.json`: 2024.11.0 (`_get_reauth_entry`, `async_update_reload_and_abort(data_updates=...)`, `StaticPathConfig`).
- **Pannello**: vanilla web component, NO LitElement/build tools, NO auto-refresh
- **Config editor (v2.5)**: engine generico potenziato — nome entita' come **campo virtuale `_name`** (il firmware lo legge/scrive come commento eol YAML, non come chiave), **dropdown adapter** da `GET /api/adapters` (WS `akari_manager/adapters`), **add/remove** campi opzionali (`feedback`/`static` per switch/light, `input` per binary_sensor via `ENTITY_OPT` in `panel.js`). Degrada su firmware vecchio (adapter come text, niente `_name`).

## CONFIG_SECTIONS (15, devono matchare `ALL_FILES` del firmware)

Sistema: `system`, `mqtt` | Adattatori: `mcp`, `pca`, `pcf`, `gpio`, `modbus`, `onewire`, `display`, `inverter` | Entita': `switches`, `lights`, `covers`, `sensors`, `binary_sensors`

## Regole critiche

- Pannello: NO auto-refresh, solo pulsante "Aggiorna" manuale
- Dependencies manifest: `mqtt`, `http`, `frontend`, `panel_custom`
- Repo: `git@github.com:mattiagosetto9/ha-akari-manager.git`, branch `main`
