import "./lib/quiet.js";
import { LitElement, html, css, nothing } from "./vendor/lit.js";
import { baseStyles } from "./ui/styles.js";
import { icon } from "./ui/controls.js";
import "./ui/dialog.js";
import "./views/status-view.js";
import "./views/io-view.js";
import "./views/boards-view.js";
import "./views/system-view.js";
import { AkariApi, errorText } from "./lib/api.js";
import { DeviceModel, SECTION_LABELS } from "./lib/model.js";
import { validate } from "./lib/pins.js";

const TABS = [
  { id: "status", label: "Stato" },
  { id: "io", label: "Ingressi e uscite" },
  { id: "boards", label: "Schede" },
  { id: "system", label: "Sistema" },
];
const STORAGE_KEY = "akari-manager-entry";

const stored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

const store = (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    return undefined;
  }
};

export class AkariManagerPanel extends LitElement {
  static properties = {
    hass: { attribute: false },
    narrow: { type: Boolean },
    route: { attribute: false },
    panel: { attribute: false },
    _devices: { state: true },
    _entryId: { state: true },
    _tab: { state: true },
    _overview: { state: true },
    _overviewError: { state: true },
    _overviewLoading: { state: true },
    _updated: { state: true },
    _model: { state: true },
    _configError: { state: true },
    _dialog: { state: true },
    _busy: { state: true },
    _banner: { state: true },
    _openKey: { state: true },
  };

  static styles = [
    baseStyles,
    css`
      :host { display: block; min-height: 100vh; background: var(--ak-bg); }
      .header {
        position: sticky; top: 0; z-index: 4;
        background: var(--app-header-background-color, var(--ak-primary));
        color: var(--app-header-text-color, var(--text-primary-color, #fff));
        border-bottom: var(--app-header-border-bottom, none);
      }
      .toolbar { display: flex; align-items: center; gap: 8px; height: 56px; padding: 0 12px 0 16px; }
      .toolbar h1 { font-size: 20px; font-weight: 400; margin: 0; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      @media (max-width: 600px) {
        .toolbar h1 { display: none; }
        .toolbar .device { flex: 1; max-width: none; }
      }
      .device {
        height: 36px; max-width: 240px; padding: 0 32px 0 12px; border-radius: 18px; border: 1px solid currentColor;
        background: transparent; color: inherit; font: inherit; appearance: none; cursor: pointer;
        background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%);
        background-position: calc(100% - 16px) 16px, calc(100% - 11px) 16px; background-size: 5px 5px; background-repeat: no-repeat;
      }
      .device option { color: var(--ak-text); background: var(--ak-card); }
      .tabs { display: flex; gap: 4px; padding: 0 8px; overflow-x: auto; scrollbar-width: none; }
      .tabs::-webkit-scrollbar { display: none; }
      .tab {
        height: 44px; padding: 0 14px; border: 0; background: none; cursor: pointer; white-space: nowrap; opacity: 0.75;
        border-bottom: 2px solid transparent; color: inherit; font-weight: 500;
      }
      .tab.on { opacity: 1; border-bottom-color: currentColor; }
      main { max-width: 1100px; margin: 0 auto; padding: 16px 16px 120px; }
      .banner { margin-bottom: 16px; align-items: center; }
      .banner span { flex: 1; }
      .savebar {
        position: fixed; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; justify-content: center;
        padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); pointer-events: none;
      }
      .savebar .inner {
        pointer-events: auto; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
        background: var(--ak-card); border: 1px solid var(--ak-border); border-radius: 16px;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18); padding: 10px 12px 10px 16px; max-width: 760px; width: 100%;
      }
      .savebar .what { flex: 1 1 200px; min-width: 0; }
      .offline { text-align: center; padding: 48px 16px; }
      .offline .icon { width: 40px; height: 40px; color: var(--ak-muted); }
      ul.plain { margin: 8px 0 0; padding-left: 18px; }
    `,
  ];

  constructor() {
    super();
    this._devices = [];
    this._tab = "status";
    this._onModelChange = () => this.requestUpdate();
  }

  willUpdate(changed) {
    if (changed.has("hass") && this.hass && !this._api) {
      this._api = new AkariApi(this.hass);
      this._loadDevices();
    } else if (changed.has("hass") && this._api) {
      this._api.hass = this.hass;
    }
  }

  get _device() {
    return this._devices.find((d) => d.entry_id === this._entryId);
  }

  async _loadDevices() {
    try {
      this._devices = await this._api.devices();
    } catch (err) {
      this._devices = [];
      this._overviewError = errorText(err);
      return;
    }
    const preferred = stored();
    const pick = this._devices.find((d) => d.entry_id === preferred) ?? this._devices.find((d) => d.online) ?? this._devices[0];
    if (pick) this._selectDevice(pick.entry_id);
  }

  _selectDevice(entryId) {
    this._entryId = entryId;
    store(entryId);
    this._overview = null;
    this._overviewError = "";
    this._configError = "";
    this._banner = null;
    this._setModel(null);
    if (this._device?.online) {
      this._loadOverview();
      this._loadConfig();
    }
  }

  _setModel(model) {
    this._model?.removeEventListener("change", this._onModelChange);
    this._model = model;
    model?.addEventListener("change", this._onModelChange);
  }

  async _loadOverview() {
    const entryId = this._entryId;
    this._overviewLoading = true;
    try {
      const overview = await this._api.overview(entryId);
      if (entryId !== this._entryId) return;
      this._overview = overview;
      this._overviewError = "";
      this._updated = new Date();
    } catch (err) {
      if (entryId === this._entryId) this._overviewError = errorText(err);
    } finally {
      if (entryId === this._entryId) this._overviewLoading = false;
    }
  }

  async _loadConfig() {
    const entryId = this._entryId;
    try {
      const sections = await this._api.config(entryId);
      if (entryId !== this._entryId) return;
      this._setModel(new DeviceModel(sections));
      this._configError = "";
    } catch (err) {
      if (entryId === this._entryId) this._configError = errorText(err);
    }
  }

  render() {
    const device = this._device;
    return html`
      <div class="header">
        <div class="toolbar">
          ${this.narrow && customElements.get("ha-menu-button")
            ? html`<ha-menu-button .hass=${this.hass} .narrow=${this.narrow}></ha-menu-button>`
            : nothing}
          <h1>Akari Manager</h1>
          ${this._devices.length
            ? html`<select class="device" aria-label="Dispositivo" @change=${this._onDeviceChange}>
                ${this._devices.map((d) => html`<option value=${d.entry_id} ?selected=${d.entry_id === this._entryId}>
                  ${d.name}${d.online ? "" : " (offline)"}</option>`)}
              </select>`
            : nothing}
        </div>
        <nav class="tabs" role="tablist">
          ${TABS.map((t) => html`<button class="tab ${this._tab === t.id ? "on" : ""}" role="tab" aria-selected=${this._tab === t.id}
            @click=${() => { this._tab = t.id; }}>${t.label}</button>`)}
        </nav>
      </div>
      <main>
        ${this._banner ? this._bannerView() : nothing}
        ${this._content(device)}
      </main>
      ${this._saveBar()}
      ${this._dialogView()}`;
  }

  _content(device) {
    if (!this._devices.length) {
      return html`<div class="card empty">${this._overviewError || "Nessun dispositivo Akari configurato. Aggiungilo da Impostazioni › Dispositivi e servizi."}</div>`;
    }
    if (!device?.online) {
      return html`<div class="card offline">${icon("network")}
        <h2 style="margin:12px 0 6px">${device?.name ?? ""} non è raggiungibile</h2>
        <p class="muted">Home Assistant riprova da solo. Controlla che il dispositivo sia acceso e in rete.</p></div>`;
    }
    if (this._tab === "status") {
      return html`<ak-status-view .overview=${this._overview} .updatedAt=${this._updated} ?loading=${this._overviewLoading}
        .error=${this._overviewError} @refresh=${this._loadOverview} @restart=${() => { this._dialog = "restart"; }}></ak-status-view>`;
    }
    if (this._configError) {
      return html`<div class="card empty"><p>Configurazione non disponibile: ${this._configError}</p>
        <p style="margin-top:12px"><button class="btn outline" @click=${this._loadConfig}>${icon("refresh")} Riprova</button></p></div>`;
    }
    if (!this._model) return html`<div class="empty">Caricamento…</div>`;
    if (this._tab === "io") {
      return html`<ak-io-view .model=${this._model} .openKey=${this._openKey}
        @opened=${() => { this._openKey = null; }}></ak-io-view>`;
    }
    if (this._tab === "boards") {
      return html`<ak-boards-view .model=${this._model} @open-entity=${(e) => { this._openKey = e.detail.key; this._tab = "io"; }}></ak-boards-view>`;
    }
    return html`<ak-system-view .model=${this._model}></ak-system-view>`;
  }

  _bannerView() {
    const b = this._banner;
    return html`<div class="notice ${b.type} banner">${icon(b.type === "ok" ? "ok" : b.type === "err" ? "alert" : "info")}
      <span>${b.text}</span>
      ${b.action ? html`<button class="btn outline" @click=${b.action.run}>${b.action.label}</button>` : nothing}
      <button class="btn icon-only" title="Chiudi" @click=${() => { this._banner = null; }}>${icon("close")}</button>
    </div>`;
  }

  _saveBar() {
    const dirty = this._model?.dirty ?? [];
    if (!dirty.length || !this._device?.online) return nothing;
    const issues = validate(this._model.data);
    return html`<div class="savebar"><div class="inner">
      <div class="what">
        <b>Modifiche non salvate</b><br />
        <span class="small muted">${dirty.map((s) => SECTION_LABELS[s]).join(", ")}</span>
        ${issues.length ? html`<br /><span class="small" style="color:var(--ak-err)">${issues.length} da sistemare in Ingressi e uscite o Schede</span>` : nothing}
      </div>
      <button class="btn outline" @click=${() => this._model.reset()}>${icon("undo")} Annulla</button>
      <button class="btn primary" ?disabled=${issues.length > 0} @click=${() => { this._dialog = "save"; }}>${icon("save")} Salva</button>
    </div></div>`;
  }

  _dialogView() {
    if (this._dialog === "save") {
      const dirty = this._model.dirty;
      return html`<ak-dialog open heading="Salvare sul dispositivo?" @close=${this._closeDialog}>
        <p>Verranno scritte su <b>${this._device?.name}</b> queste parti della configurazione:</p>
        <ul class="plain">${dirty.map((s) => html`<li>${SECTION_LABELS[s]}</li>`)}</ul>
        <div class="notice warn" style="margin-top:16px">${icon("alert")}
          <span>Nei file salvati si perdono i commenti scritti a mano; i nomi delle entità restano.
          Le modifiche valgono dopo il riavvio di akari.</span></div>
        <button slot="footer" class="btn outline" @click=${this._closeDialog}>Annulla</button>
        <button slot="footer" class="btn primary" ?disabled=${this._busy} @click=${this._save}>${icon("save")} Salva</button>
      </ak-dialog>`;
    }
    if (this._dialog === "restart") {
      return html`<ak-dialog open heading="Riavviare akari?" @close=${this._closeDialog}>
        <p>${this._device?.name} si riavvia: per una decina di secondi i comandi da Home Assistant non vengono eseguiti.</p>
        <button slot="footer" class="btn outline" @click=${this._closeDialog}>Annulla</button>
        <button slot="footer" class="btn danger" ?disabled=${this._busy} @click=${this._restart}>${icon("restart")} Riavvia</button>
      </ak-dialog>`;
    }
    if (this._dialog?.type === "switch") {
      return html`<ak-dialog open heading="Modifiche non salvate" @close=${this._closeDialog}>
        <p>Su ${this._device?.name} ci sono modifiche non salvate. Cambiando dispositivo vanno perse.</p>
        <button slot="footer" class="btn outline" @click=${this._closeDialog}>Resta</button>
        <button slot="footer" class="btn danger" @click=${() => { const id = this._dialog.entryId; this._dialog = null; this._selectDevice(id); }}>Scarta e cambia</button>
      </ak-dialog>`;
    }
    return nothing;
  }

  _closeDialog() {
    this._dialog = null;
  }

  _onDeviceChange(e) {
    const entryId = e.target.value;
    if (this._model?.dirty.length) {
      e.target.value = this._entryId;
      this._dialog = { type: "switch", entryId };
      return;
    }
    this._selectDevice(entryId);
  }

  async _save() {
    const sections = Object.fromEntries(this._model.dirty.map((s) => [s, this._model.data[s]]));
    this._busy = true;
    try {
      const result = await this._api.saveConfig(this._entryId, sections);
      this._model.commit(result.saved);
      this._banner = {
        type: "ok",
        text: "Configurazione salvata. Per applicarla serve riavviare akari.",
        action: { label: "Riavvia ora", run: () => { this._dialog = "restart"; } },
      };
    } catch (err) {
      this._banner = { type: "err", text: `Salvataggio non riuscito: ${errorText(err)}` };
      await this._loadConfig();
    } finally {
      this._busy = false;
      this._dialog = null;
    }
  }

  async _restart() {
    this._busy = true;
    try {
      await this._api.restart(this._entryId);
      this._banner = { type: "info", text: "Riavvio in corso: tra una ventina di secondi premi Aggiorna in Stato." };
    } catch (err) {
      this._banner = { type: "err", text: `Riavvio non riuscito: ${errorText(err)}` };
    } finally {
      this._busy = false;
      this._dialog = null;
    }
  }
}

customElements.define("akari-manager-panel", AkariManagerPanel);
