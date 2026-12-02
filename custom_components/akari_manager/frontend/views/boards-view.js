import { LitElement, html, css, nothing } from "../vendor/lit.js";
import { baseStyles } from "../ui/styles.js";
import { extraFields, fieldGroup, icon } from "../ui/controls.js";
import "../ui/dialog.js";
import { hex, setPath, slug } from "../lib/format.js";
import { listOf } from "../lib/entities.js";
import { CHIP_TYPES, adaptersOf, freeAddress, nextChipName, pinUsage } from "../lib/pins.js";
import {
  DISPLAY_GROUPS, GPIO_FIELDS, INVERTER_GROUPS, INVERTER_METRIC_FIELDS, MODBUS_GENERAL, MODBUS_PORT_FIELDS,
  ONEWIRE_GROUPS, chipFields, knownPaths, modbusDeviceFields,
} from "../lib/schema.js";

const DISPLAY_DEFAULTS = {
  enabled: false, type: "ssd1306", i2c_address: 0x3c, width: 128, height: 32, rotation: 0,
  layout: "system_info", screen_interval: 4, refresh_interval: 2,
};
const PORT_DEFAULTS = { path: "/dev/ttyMODBUS", baudrate: 9600, parity: "N", stopbits: 1, bytesize: 8, timeout: 3 };

export class AkBoardsView extends LitElement {
  static properties = {
    model: { attribute: false },
    _addingChip: { state: true },
  };

  static styles = [
    baseStyles,
    css`
      section + section { margin-top: 28px; }
      .section-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
      .section-head h2 { flex: 1; font-size: 18px; font-weight: 400; }
      .chips-grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr)); }
      .pins { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; margin-top: 16px; }
      .pin {
        display: grid; grid-template-columns: 28px minmax(0, 1fr); align-items: center; gap: 8px; text-align: left;
        border: 0; border-top: 1px solid var(--ak-border); background: none; padding: 6px 0; min-height: 34px; cursor: default;
      }
      .pin .n {
        width: 24px; height: 24px; border-radius: 6px; display: grid; place-items: center; font-size: 12px; font-weight: 500;
        border: 1px solid var(--ak-border); color: var(--ak-muted);
      }
      .pin .who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .pin .who.free { color: var(--ak-muted); }
      .pin.out, .pin.in, .pin.conflict { cursor: pointer; }
      .pin.out .n { border-color: var(--ak-primary); color: var(--ak-primary); background: color-mix(in srgb, var(--ak-primary) 12%, transparent); }
      .pin.in .n { border-color: var(--ak-ok); color: var(--ak-ok); background: color-mix(in srgb, var(--ak-ok) 12%, transparent); }
      .pin.conflict .n { border-color: var(--ak-err); color: var(--ak-err); background: color-mix(in srgb, var(--ak-err) 12%, transparent); }
      .pin:not(:disabled):hover .who { color: var(--ak-primary); }
      .legend { display: flex; gap: 14px; font-size: 12px; color: var(--ak-muted); margin-top: 10px; flex-wrap: wrap; }
      .legend > span::before { content: ""; display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; border: 1px solid; }
      .legend .lo::before { border-color: var(--ak-primary); background: color-mix(in srgb, var(--ak-primary) 20%, transparent); }
      .legend .li::before { border-color: var(--ak-ok); background: color-mix(in srgb, var(--ak-ok) 20%, transparent); }
      .sub { border-top: 1px solid var(--ak-border); margin-top: 16px; padding-top: 16px; }
      .sub-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
      .sub-head h3 { flex: 1; }
      .kinds { display: grid; gap: 8px; grid-template-columns: repeat(3, 1fr); }
      .kinds button { padding: 14px 8px; border: 1px solid var(--ak-border); border-radius: 12px; background: var(--ak-card); cursor: pointer; }
      details.metric { border-top: 1px solid var(--ak-border); padding: 10px 0; }
      details.metric summary { cursor: pointer; display: flex; gap: 8px; align-items: center; list-style: none; }
      details.metric summary::-webkit-details-marker { display: none; }
      details.metric .fields { margin-top: 12px; }
      @media (max-width: 600px) { .pins { grid-template-columns: 1fr; } }
    `,
  ];

  constructor() {
    super();
    this._onModel = () => this.requestUpdate();
  }

  updated(changed) {
    if (changed.has("model")) {
      changed.get("model")?.removeEventListener("change", this._onModel);
      this.model?.addEventListener("change", this._onModel);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.model?.removeEventListener("change", this._onModel);
  }

  _update(section, path, value) {
    this.model.updateSection(section, (data) => setPath(data, path, value));
  }

  render() {
    if (!this.model) return nothing;
    const data = this.model.data;
    return html`
      ${this._chips(data)}
      ${this._gpio(data)}
      ${this._modbus(data)}
      ${this._onewireAndDisplay(data)}
      ${this._inverter(data)}
      ${this._chipChooser(data)}`;
  }

  _chips(data) {
    const usage = pinUsage(data);
    const chips = adaptersOf(data).filter((a) => a.type !== "gpio");
    return html`<section>
      <div class="section-head"><h2>Chip di espansione</h2>
        <button class="btn outline" @click=${() => { this._addingChip = true; }}>${icon("plus")} Aggiungi chip</button></div>
      ${chips.length ? html`<div class="chips-grid">${chips.map((chip) => this._chip(chip, data, usage))}</div>`
        : html`<div class="card empty">Nessun chip configurato.</div>`}
      <div class="legend"><span class="lo">Uscita</span><span class="li">Ingresso</span>
        <em style="margin-left:auto;font-style:normal">Un chip già salvato per ora non si può togliere dal pannello.</em></div>
    </section>`;
  }

  _chip(chip, data, usage) {
    const saved = this.model.isOriginal(chip.type, [chip.name]);
    const cfg = data[chip.type][chip.name];
    return html`<div class="card">
      <div class="card-head">${icon("chip")}<h2>${chip.name}</h2><span class="pill">${CHIP_TYPES[chip.type].label} · ${hex(cfg.address)}</span>
        ${saved ? nothing : html`<button class="btn icon-only" title="Togli" @click=${() => this.model.updateSection(chip.type, (s) => { delete s[chip.name]; })}>${icon("delete")}</button>`}
      </div>
      ${fieldGroup(chipFields(chip.type), cfg, (path, value) => this._update(chip.type, [chip.name, ...path], value))}
      <div class="pins">
        ${Array.from({ length: chip.pins }, (_, pin) => {
          const users = usage.get(`${chip.name}:${pin}`) ?? [];
          const roles = new Set(users.map((u) => u.role));
          const cls = users.length > 1 && !(roles.size === 1 && roles.has("in")) ? "conflict" : roles.has("out") ? "out" : roles.has("in") ? "in" : "";
          return html`<button class="pin ${cls}" ?disabled=${!users.length} title=${users.map((u) => `${u.name} · ${u.part}`).join("\n")}
            @click=${() => users[0] && this._openEntity(users[0].entityKey)}>
            <span class="n">${pin}</span>
            <span class="who ${users.length ? "" : "free"}">${users.length ? users.map((u) => u.name).join(", ") : "libero"}</span>
          </button>`;
        })}
      </div>
    </div>`;
  }

  _chipChooser(data) {
    if (!this._addingChip) return nothing;
    const add = (type) => {
      const name = nextChipName(data, type);
      const address = freeAddress(data, type);
      this.model.updateSection(type, (s) => { s[name] = { address, active_low: CHIP_TYPES[type].defaultActiveLow }; });
      this._addingChip = false;
    };
    return html`<ak-dialog open heading="Che chip vuoi aggiungere?" @close=${() => { this._addingChip = false; }}>
      <div class="kinds">${Object.entries(CHIP_TYPES).map(([type, t]) => html`<button @click=${() => add(type)}>
        <b>${t.label}</b><br /><span class="small muted">${t.pins} pin</span></button>`)}</div>
      <button slot="footer" class="btn outline" @click=${() => { this._addingChip = false; }}>Annulla</button>
    </ak-dialog>`;
  }

  _gpio(data) {
    const entries = Object.entries(data.gpio ?? {}).filter(([, v]) => v && typeof v === "object");
    const usage = pinUsage(data);
    return html`<section>
      <div class="section-head"><h2>GPIO del processore</h2>
        ${entries.length ? nothing : html`<button class="btn outline" @click=${() => this.model.updateSection("gpio", (s) => { s.native = { path: "/dev/gpiochip0", active_low: true }; })}>${icon("plus")} Attiva</button>`}</div>
      ${entries.length
        ? entries.map(([name, cfg]) => {
            const used = [...usage.entries()].filter(([k]) => k.startsWith(`${name}:`)).sort((a, b) => Number(a[0].split(":")[1]) - Number(b[0].split(":")[1]));
            return html`<div class="card">
              <div class="card-head">${icon("chip")}<h2>${name}</h2></div>
              ${fieldGroup(GPIO_FIELDS, cfg, (path, value) => this._update("gpio", [name, ...path], value))}
              ${used.length
                ? html`<div class="sub"><h3>Pin usati</h3>
                    <div class="pins">${used.map(([k, users]) => html`<button class="pin ${users.some((u) => u.role === "out") ? "out" : "in"}"
                      @click=${() => this._openEntity(users[0].entityKey)}><span class="n">${k.split(":")[1]}</span>
                      <span class="who">${users.map((u) => u.name).join(", ")}</span></button>`)}</div></div>`
                : nothing}
            </div>`;
          })
        : html`<div class="card empty">I GPIO del processore non sono usati.</div>`}
    </section>`;
  }

  _modbus(data) {
    const m = data.modbus ?? {};
    const ports = Object.keys(m.ports ?? {});
    const devices = Object.entries(m.devices ?? {});
    const sensors = listOf(data, "sensor").filter((s) => s?.type === "modbus");
    const known = [...knownPaths(MODBUS_GENERAL), "ports", "devices", "retry_delay"];
    return html`<section>
      <div class="section-head"><h2>Modbus</h2></div>
      <div class="card">
        <div class="card-head">${icon("serial")}<h2>Generale</h2></div>
        ${fieldGroup(MODBUS_GENERAL, m, (path, value) => this._update("modbus", path, value))}
        ${extraFields(m, known, (path, value) => this._update("modbus", path, value))}

        <div class="sub">
          <div class="sub-head"><h3>Porte seriali</h3>
            <button class="btn text" @click=${() => this.model.updateSection("modbus", (s) => {
              s.ports = { ...(s.ports ?? {}), [`modbus_${Object.keys(s.ports ?? {}).length + 1}`]: { ...PORT_DEFAULTS } };
            })}>${icon("plus")} Porta</button></div>
          ${ports.map((name) => {
            const inUse = devices.some(([, d]) => d?.port === name);
            return html`<div class="card" style="margin-bottom:12px">
              <div class="card-head"><h3 style="flex:1">${name}</h3>
                <button class="btn icon-only" title=${inUse ? "Usata da un dispositivo" : "Togli"} ?disabled=${inUse}
                  @click=${() => this.model.updateSection("modbus", (s) => { delete s.ports[name]; })}>${icon("delete")}</button></div>
              ${fieldGroup(MODBUS_PORT_FIELDS, m.ports[name], (path, value) => this._update("modbus", ["ports", name, ...path], value))}
            </div>`;
          })}
        </div>

        <div class="sub">
          <div class="sub-head"><h3>Dispositivi</h3>
            <button class="btn text" ?disabled=${!ports.length} @click=${() => this.model.updateSection("modbus", (s) => {
              const key = `dispositivo_${Object.keys(s.devices ?? {}).length + 1}`;
              s.devices = { ...(s.devices ?? {}), [key]: {
                name: "Nuovo dispositivo", port: ports[0], enabled: true, slave_id: 1,
                base_topic: key, availability_topic: `home/${key}/availability`, function_code: "input",
              } };
            })}>${icon("plus")} Dispositivo</button></div>
          ${devices.map(([key, dev]) => {
            const registers = sensors.filter((s) => s.device === key).length;
            return html`<div class="card" style="margin-bottom:12px">
              <div class="card-head"><h3 style="flex:1">${dev?.name || key}</h3>
                <span class="pill info">${registers} ${registers === 1 ? "registro" : "registri"}</span>
                <button class="btn icon-only" title=${registers ? "Ha dei registri in Ingressi e uscite" : "Togli"} ?disabled=${registers > 0}
                  @click=${() => this.model.updateSection("modbus", (s) => { delete s.devices[key]; })}>${icon("delete")}</button></div>
              ${fieldGroup(modbusDeviceFields(ports), dev, (path, value) => {
                if (path[0] === "name" && !this.model.isOriginal("modbus", ["devices", key])) {
                  return this.model.updateSection("modbus", (s) => {
                    const next = slug(value) || key;
                    const item = { ...s.devices[key], name: value, base_topic: next, availability_topic: `home/${next}/availability` };
                    const entries = Object.entries(s.devices).map(([k, v]) => (k === key ? [next, item] : [k, v]));
                    s.devices = Object.fromEntries(entries);
                  });
                }
                return this._update("modbus", ["devices", key, ...path], value);
              }, { isSaved: () => this.model.isOriginal("modbus", ["devices", key]) })}
              <p class="small muted" style="margin-top:10px">I registri da leggere si aggiungono in Ingressi e uscite, come sensori Modbus.</p>
            </div>`;
          })}
          ${devices.length ? nothing : html`<p class="muted">Nessun dispositivo.</p>`}
        </div>
      </div>
    </section>`;
  }

  _onewireAndDisplay(data) {
    const display = data.display ?? {};
    const hasDisplay = Object.keys(display).length > 0;
    const probes = listOf(data, "sensor").filter((s) => s?.type === "ds18b20").length;
    return html`<section>
      <div class="section-head"><h2>Sensori e display</h2></div>
      <div class="grid">
        <div class="card">
          <div class="card-head">${icon("sensor")}<h2>1-Wire e CPU</h2><span class="pill info">${probes} ${probes === 1 ? "sonda" : "sonde"}</span></div>
          ${ONEWIRE_GROUPS.map((g) => html`<div class="sub" style="margin-top:0;border:0;padding-top:0">
            <h3 style="margin-bottom:10px">${g.title}</h3>${fieldGroup(g.fields, data.onewire ?? {}, (path, value) => this._update("onewire", path, value))}</div>`)}
          <p class="small muted" style="margin-top:12px">Le sonde si aggiungono in Ingressi e uscite, come sensori 1-Wire.</p>
        </div>
        <div class="card">
          <div class="card-head">${icon("display")}<h2>Display OLED</h2>
            ${hasDisplay ? nothing : html`<button class="btn outline" @click=${() => this.model.setSection("display", { ...DISPLAY_DEFAULTS })}>${icon("plus")} Configura</button>`}</div>
          ${hasDisplay
            ? html`${fieldGroup(DISPLAY_GROUPS[0].fields, display, (path, value) => this._update("display", path, value))}
                ${extraFields(display, [...knownPaths(DISPLAY_GROUPS), "type", "lines"], (path, value) => this._update("display", path, value))}`
            : html`<p class="muted">Nessun display.</p>`}
        </div>
      </div>
    </section>`;
  }

  _inverter(data) {
    const inv = data.inverter ?? {};
    if (!Object.keys(inv).length) {
      return html`<section><div class="section-head"><h2>Inverter</h2></div>
        <div class="card empty">Nessun inverter configurato. Per aggiungerlo serve anche installare mpp-solar sul dispositivo.</div></section>`;
    }
    const metrics = Array.isArray(inv.metrics) ? inv.metrics : [];
    const derived = Array.isArray(inv.derived) ? inv.derived : [];
    const setList = (list, index, path, value) =>
      this.model.updateSection("inverter", (s) => setPath(s[list][index], path, value));
    const row = (list, m, i, extraField) => html`<details class="metric">
      <summary>${icon(m.enabled === false ? "error" : "ok")}<span style="flex:1">${m.name || m.topic}</span>
        <span class="small muted">${m.unit ?? ""}</span>${icon("chevron")}</summary>
      ${fieldGroup([...(extraField ? [extraField] : []), ...INVERTER_METRIC_FIELDS.filter((f) => !extraField || f.path[0] !== "field")],
        m, (path, value) => setList(list, i, path, value), { isSaved: () => this.model.isOriginal("inverter", [list, i]) })}
    </details>`;
    const simple = (key, title, fields) => (inv[key]
      ? html`<div class="sub"><h3 style="margin-bottom:10px">${title}</h3>
          ${fieldGroup(fields, inv[key], (path, value) => this._update("inverter", [key, ...path], value))}</div>`
      : nothing);
    return html`<section>
      <div class="section-head"><h2>Inverter</h2></div>
      <div class="card">
        <div class="card-head">${icon("solar")}<h2>Collegamento</h2></div>
        ${fieldGroup(INVERTER_GROUPS[0].fields, inv, (path, value) => this._update("inverter", path, value))}
        <div class="sub"><h3>Valori letti (${metrics.length})</h3>${metrics.map((m, i) => row("metrics", m, i))}</div>
        ${derived.length ? html`<div class="sub"><h3>Valori calcolati (${derived.length})</h3>
          ${derived.map((m, i) => row("derived", m, i, { path: ["calc"], label: "Calcolo", type: "text", readonly: true }))}</div>` : nothing}
        ${simple("mode", "Modalità di funzionamento", [
          { path: ["name"], label: "Nome", type: "text" }, { path: ["field"], label: "Campo mpp-solar", type: "text" },
          { path: ["topic"], label: "Topic", type: "text", advanced: true }])}
        ${simple("load_present", "Carico presente", [
          { path: ["enabled"], label: "Attivo", type: "bool" }, { path: ["name"], label: "Nome", type: "text" },
          { path: ["field"], label: "Campo mpp-solar", type: "text" }, { path: ["topic"], label: "Topic", type: "text", advanced: true }])}
      </div>
    </section>`;
  }

  _openEntity(key) {
    this.dispatchEvent(new CustomEvent("open-entity", { detail: { key }, bubbles: true, composed: true }));
  }
}

customElements.define("ak-boards-view", AkBoardsView);
