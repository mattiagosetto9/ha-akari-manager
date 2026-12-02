import { LitElement, html, css, nothing } from "../vendor/lit.js";
import { baseStyles } from "../ui/styles.js";
import { icon } from "../ui/controls.js";
import { duration, time } from "../lib/format.js";
import { CHIP_TYPES } from "../lib/pins.js";

const statePill = (ok, onText, offText) =>
  html`<span class="pill ${ok ? "ok" : "err"}"><span class="dot"></span>${ok ? onText : offText}</span>`;

export class AkStatusView extends LitElement {
  static properties = {
    overview: { attribute: false },
    loading: { type: Boolean },
    error: { type: String },
    updatedAt: { attribute: false },
  };

  static styles = [
    baseStyles,
    css`
      .tiles { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 160px), 1fr)); margin-bottom: 16px; }
      .tile { background: var(--ak-card); border: 1px solid var(--ak-border); border-radius: var(--ak-radius); padding: 12px 14px; }
      .tile .k { font-size: 12px; color: var(--ak-muted); display: flex; align-items: center; gap: 6px; }
      .tile .k .icon { width: 16px; height: 16px; flex-basis: 16px; }
      .tile .v { font-size: 20px; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .bar { height: 4px; border-radius: 2px; background: var(--ak-border); margin-top: 8px; overflow: hidden; }
      .bar > span { display: block; height: 100%; background: var(--ak-primary); }
      .rows { display: flex; flex-direction: column; }
      .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; padding: 10px 0; border-top: 1px solid var(--ak-border); }
      .row:first-child { border-top: 0; padding-top: 0; }
      .row:last-child { padding-bottom: 0; }
      .row .name { font-weight: 500; }
      .row .sub { grid-column: 1; font-size: 12px; color: var(--ak-muted); }
      .row .pill { grid-row: 1 / span 2; grid-column: 2; }
      .toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; }
      .toolbar .grow { flex: 1; }
      .maint { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
      .maint p { flex: 1 1 260px; }
    `,
  ];

  render() {
    if (this.error && !this.overview) {
      return html`<div class="card empty">
        <p>${this.error}</p>
        <p style="margin-top:12px"><button class="btn outline" @click=${this._refresh}>${icon("refresh")} Riprova</button></p>
      </div>`;
    }
    if (!this.overview) return html`<div class="empty">Caricamento…</div>`;
    const { system_info: si = {}, diagnostics: d = {}, adapters = [] } = this.overview;
    return html`
      <div class="toolbar">
        <span class="small muted grow">${this.updatedAt ? `Aggiornato alle ${time(this.updatedAt)}` : ""}</span>
        ${this.error ? html`<span class="pill err">${this.error}</span>` : nothing}
        <button class="btn outline" ?disabled=${this.loading} @click=${this._refresh}>${icon("refresh")} Aggiorna</button>
      </div>
      ${this._tiles(si)}
      <div class="grid">
        ${this._chips(d, adapters)}
        ${this._modbus(d.modbus)}
        ${this._sensors(d)}
      </div>
      <div class="card" style="margin-top:16px">
        <div class="maint">
          <p><b>Riavvia akari</b><br /><span class="small muted">Serve per applicare la configurazione salvata.
            Per una decina di secondi i comandi da Home Assistant non vengono eseguiti.</span></p>
          <button class="btn danger" @click=${this._restart}>${icon("restart")} Riavvia</button>
        </div>
      </div>`;
  }

  _tiles(si) {
    const used = si.memory_used_mb;
    const total = si.memory_total_mb;
    const pct = used != null && total ? Math.round((used / total) * 100) : null;
    const tile = (key, label, value, extra = nothing) =>
      html`<div class="tile"><div class="k">${icon(key)} ${label}</div><div class="v">${value}</div>${extra}</div>`;
    return html`<div class="tiles">
      ${tile("network", "Stato", html`<span class="pill ok"><span class="dot"></span>Online</span>`)}
      ${tile("info", "Versione firmware", si.version || "—")}
      ${tile("timer", "Acceso da", duration(si.uptime_seconds))}
      ${tile("chip", "Temperatura CPU", si.cpu_temp != null ? `${si.cpu_temp.toFixed(1)} °C` : "—")}
      ${tile("memory", "Memoria", pct != null ? `${Math.round(used)} / ${Math.round(total)} MB` : "—",
        pct != null ? html`<div class="bar"><span style="width:${pct}%"></span></div>` : nothing)}
      ${tile("shield", "Scheda SD", si.overlay_active ? "Protetta" : html`<span style="color:var(--ak-warn)">Scrivibile</span>`)}
    </div>`;
  }

  _chips(d, adapters) {
    const rows = [];
    for (const type of ["mcp", "pca", "pcf"]) {
      for (const chip of d[type]?.chips ?? []) {
        rows.push(html`<div class="row">
          <span class="name">${chip.name}</span>
          ${statePill(chip.online, "Collegato", "Non risponde")}
          <span class="sub">${CHIP_TYPES[type].label} · ${chip.address} · uscite attive a livello ${chip.active_low ? "basso" : "alto"}</span>
        </div>`);
      }
    }
    if (adapters.some((a) => a.type === "gpio")) {
      rows.push(html`<div class="row">
        <span class="name">GPIO del processore</span>
        ${statePill(d.gpio?.available, "Disponibile", "Non disponibile")}
        <span class="sub mono">${d.gpio?.chip_path ?? ""}</span>
      </div>`);
    }
    if (!rows.length) return nothing;
    return html`<div class="card"><div class="card-head">${icon("chip")}<h2>Chip e GPIO</h2></div>
      <div class="rows">${rows}</div></div>`;
  }

  _modbus(m) {
    if (!m?.enabled) return nothing;
    return html`<div class="card">
      <div class="card-head">${icon("serial")}<h2>Modbus</h2>${statePill(m.adapter_online, "Adattatore collegato", "Adattatore assente")}</div>
      <div class="rows">
        ${(m.devices ?? []).map((dev) => html`<div class="row">
          <span class="name">${dev.name}</span>
          ${statePill(dev.connected, "Risponde", "Non risponde")}
          <span class="sub mono">${m.adapter_port}</span>
        </div>`)}
        ${m.devices?.length ? nothing : html`<p class="muted">Nessun dispositivo configurato</p>`}
      </div>
    </div>`;
  }

  _sensors(d) {
    const rows = [];
    if (d.ds18b20?.count) {
      rows.push(html`<div class="row"><span class="name">Sonde di temperatura 1-Wire</span>
        <span class="pill info">${d.ds18b20.count}</span>
        <span class="sub">${d.ds18b20.sensors.join(", ")}</span></div>`);
    }
    if (d.ina3221?.count) {
      rows.push(html`<div class="row"><span class="name">INA3221</span>
        <span class="pill info">${d.ina3221.count} canali</span>
        <span class="sub">${d.ina3221.channels.map((c) => c.name).join(", ")} · ${[...new Set(d.ina3221.channels.map((c) => c.i2c_address))].join(", ")}</span></div>`);
    }
    if (d.cpu_temp?.enabled) {
      rows.push(html`<div class="row"><span class="name">Temperatura CPU</span><span class="pill ok">Attiva</span><span class="sub">Pubblicata su MQTT</span></div>`);
    }
    if (!rows.length) return nothing;
    return html`<div class="card"><div class="card-head">${icon("sensor")}<h2>Sensori</h2></div><div class="rows">${rows}</div></div>`;
  }

  _refresh() {
    this.dispatchEvent(new CustomEvent("refresh"));
  }

  _restart() {
    this.dispatchEvent(new CustomEvent("restart"));
  }
}

customElements.define("ak-status-view", AkStatusView);

