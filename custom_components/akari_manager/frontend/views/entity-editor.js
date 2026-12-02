import { LitElement, html, css, nothing } from "../vendor/lit.js";
import { baseStyles } from "../ui/styles.js";
import { field, icon, pinPicker, toggleRow } from "../ui/controls.js";
import "../ui/dialog.js";
import { clone, hex } from "../lib/format.js";
import {
  KINDS, OUTPUT_KINDS, SENSOR_TYPES, findEntity, listOf, newDraft, saveEntity, uniqueTopic,
} from "../lib/entities.js";
import { adaptersOf, pinUsage, validate } from "../lib/pins.js";
import { SENSOR_DEVICE_CLASSES } from "../lib/schema.js";

const SENSOR_KEYS = ["device_id", "device", "address", "register_type", "scale", "ha_device_class",
  "i2c_address", "channels", "bus_number", "read_interval", "shunt_resistance"];

const opts = (pairs) => pairs.map(([value, label]) => ({ value, label }));

export class AkEntityEditor extends LitElement {
  static properties = {
    data: { attribute: false },
    original: { attribute: false },
    entityKey: { type: String },
    newKind: { type: String },
    _draft: { state: true },
    _confirmDelete: { state: true },
  };

  static styles = [
    baseStyles,
    css`
      .stack > * + * { margin-top: 16px; }
      .section-title { font-size: 12px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ak-muted); margin: 20px 0 8px; }
      .kind-switch { display: inline-flex; border: 1px solid var(--ak-border); border-radius: 18px; overflow: hidden; }
      .kind-switch button { border: 0; background: none; height: 34px; padding: 0 16px; cursor: pointer; display: inline-flex; gap: 6px; align-items: center; }
      .kind-switch button.on { background: color-mix(in srgb, var(--ak-primary) 16%, transparent); color: var(--ak-primary); font-weight: 500; }
      .channels { display: grid; gap: 8px; }
      .channel { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; align-items: center; }
      .issues { margin-top: 16px; }
      .issues li { margin-left: 18px; }
    `,
  ];

  willUpdate(changed) {
    if (changed.has("entityKey") || changed.has("newKind")) {
      this._confirmDelete = false;
      if (this.entityKey) {
        const entity = findEntity(this.data, this.entityKey);
        this._entity = entity;
        this._draft = entity ? { kind: entity.kind, item: clone(entity.item), restore: entity.restore } : null;
      } else if (this.newKind) {
        this._entity = null;
        this._draft = newDraft(this.data, this.newKind);
      } else {
        this._entity = null;
        this._draft = null;
      }
    }
  }

  get _topicSaved() {
    const topic = this._entity?.item?.topic;
    if (!topic || !this._entity) return false;
    return listOf(this.original, this._entity.kind).some((i) => i?.topic === topic);
  }

  _set(mutate) {
    const draft = clone(this._draft);
    mutate(draft);
    this._draft = draft;
  }

  _setItem(key, value) {
    this._set((d) => {
      if (value === undefined || value === "") delete d.item[key];
      else d.item[key] = value;
    });
  }

  _setName(value) {
    const nameField = KINDS[this._draft.kind].nameField;
    this._set((d) => {
      d.item[nameField] = value;
      if (!this._entity && !d.topicTouched && d.item.type !== "ina3221") d.item.topic = uniqueTopic(this.data, value);
    });
  }

  _simulate() {
    const next = saveEntity(this.data, this._entity, this._draft);
    const kind = this._draft.kind;
    const index = this._entity && this._entity.kind === kind ? this._entity.index : listOf(next, kind).length - 1;
    const key = `${kind}:${index}`;
    return { next, key, issues: validate(next).filter((i) => i.key === key) };
  }

  render() {
    const draft = this._draft;
    if (!draft) return nothing;
    const { next, key, issues } = this._simulate();
    const adapters = adaptersOf(this.data);
    const usage = pinUsage(next);
    const ctx = { adapters, usage, key, next };
    const isNew = !this._entity;
    const title = isNew ? `Nuovo: ${KINDS[draft.kind].label.toLowerCase()}` : `Modifica ${KINDS[draft.kind].label.toLowerCase()}`;
    return html`<ak-dialog open wide heading=${title} @close=${this._close}>
      <div class="stack">
        ${this._nameAndKind(draft, isNew)}
        ${draft.kind === "light" || draft.kind === "switch" ? this._outputFields(draft, ctx) : nothing}
        ${draft.kind === "cover" ? this._coverFields(draft, ctx) : nothing}
        ${draft.kind === "input" ? this._inputFields(draft, ctx) : nothing}
        ${draft.kind === "sensor" ? this._sensorFields(draft) : nothing}
        ${this._advanced(draft)}
        ${issues.length
          ? html`<div class="notice err">${icon("alert")}<div><b>Da sistemare</b><ul class="issues">${issues.map((i) => html`<li>${i.text}</li>`)}</ul></div></div>`
          : nothing}
      </div>
      ${isNew
        ? nothing
        : html`<button slot="footer-start" class="btn danger" @click=${this._delete}>
            ${icon("delete")} ${this._confirmDelete ? "Conferma eliminazione" : "Elimina"}
          </button>`}
      <button slot="footer" class="btn outline" @click=${this._close}>Annulla</button>
      <button slot="footer" class="btn primary" @click=${() => this._apply(next)}>${icon("ok")} Fatto</button>
    </ak-dialog>`;
  }

  _nameAndKind(draft, isNew) {
    const nameField = KINDS[draft.kind].nameField;
    const output = OUTPUT_KINDS.includes(draft.kind);
    const changedKind = !isNew && output && this._entity.kind !== draft.kind;
    return html`
      <div class="fields">
        ${field({ label: "Nome", type: "text", wide: true, help: "Il nome che vedi in Home Assistant." },
          draft.item[nameField] ?? "", (v) => this._setName(v))}
      </div>
      ${output
        ? html`<div>
            <div class="kind-switch" role="radiogroup">
              ${OUTPUT_KINDS.map((k) => html`<button class=${draft.kind === k ? "on" : ""} role="radio" aria-checked=${draft.kind === k}
                @click=${() => this._set((d) => { d.kind = k; })}>${icon(KINDS[k].icon)} ${KINDS[k].label}</button>`)}
            </div>
            ${changedKind
              ? html`<div class="notice warn" style="margin-top:10px">${icon("alert")}
                  <span>Cambiando tipo, Home Assistant crea un'entità nuova; quella vecchia resta non disponibile e va eliminata a mano.</span></div>`
              : nothing}
          </div>`
        : nothing}`;
  }

  _outputFields(draft, { adapters, usage, key }) {
    const item = draft.item;
    const hasFeedback = Boolean(item.feedback);
    const pulse = !item.static;
    const restoreUseless = pulse && !hasFeedback;
    return html`
      <div class="section-title">Collegamento</div>
      <div class="fields">
        ${pinPicker({ label: "Uscita (relè)", ref: item.output, adapters, usage, selfKey: key, onChange: (v) => this._setItem("output", v) })}
        ${field({
          label: "Comportamento", type: "select",
          options: opts([[false, "A impulso (relè passo-passo)"], [true, "Fisso: resta acceso o spento"]]),
        }, Boolean(item.static), (v) => this._setItem("static", v ? true : undefined))}
      </div>
      <div class="section-title">Ritorno di stato</div>
      ${toggleRow("Ha il ritorno di stato", hasFeedback, (on) => this._set((d) => {
        if (on) d.item.feedback = { adapter: "", pin: 0, topic: uniqueTopic(this.data, `${d.item.topic || "uscita"}_stato`, null, [d.item.topic]) };
        else delete d.item.feedback;
      }), { help: "L'ingresso che dice se il carico è davvero acceso. Senza, Home Assistant non conosce lo stato reale." })}
      ${hasFeedback
        ? html`<div class="fields" style="margin-top:8px">
            ${pinPicker({ label: "Ingresso del ritorno", ref: item.feedback, adapters, usage, selfKey: key,
              onChange: (v) => this._setItem("feedback", v ? { ...v, topic: item.feedback.topic } : undefined) })}
          </div>`
        : nothing}
      <div class="section-title">Dopo un riavvio</div>
      ${toggleRow("Ripristina l'ultimo comando", draft.restore && !restoreUseless, (on) => this._set((d) => { d.restore = on; }), {
        disabled: restoreUseless,
        help: restoreUseless
          ? "Per un'uscita a impulso serve il ritorno di stato, altrimenti al riavvio invertirebbe il carico."
          : "Al riavvio di akari riapplica l'ultimo comando di Home Assistant (solo se lo stato è diverso).",
      })}`;
  }

  _coverFields(draft, { adapters, usage, key }) {
    const item = draft.item;
    const pick = (label, name, optional) =>
      pinPicker({ label, ref: item[name], adapters, usage, selfKey: key, optional, onChange: (v) => this._setItem(name, v) });
    return html`
      <div class="section-title">Collegamento</div>
      <div class="fields">
        ${pick("Relè salita", "pin_up")}
        ${pick("Relè discesa", "pin_down")}
        ${pick("Finecorsa chiusa (facoltativo)", "sensor", true)}
      </div>`;
  }

  _inputFields(draft, { adapters, usage, key }) {
    const item = draft.item;
    const shared = (usage.get(`${item.input?.adapter}:${item.input?.pin}`) ?? []).filter((u) => u.entityKey !== key && u.role === "in");
    return html`
      <div class="section-title">Collegamento</div>
      <div class="fields">
        ${pinPicker({ label: "Ingresso", ref: item.input, adapters, usage, selfKey: key, onChange: (v) => this._setItem("input", v) })}
      </div>
      <div style="margin-top:8px">
        ${toggleRow("Logica invertita", Boolean(item.inverted), (v) => this._setItem("inverted", v ? true : undefined), {
          help: "Normalmente l'ingresso è attivo quando il contatto chiude verso massa. Invertita: attivo con livello alto.",
        })}
      </div>
      ${shared.length
        ? html`<div class="notice info" style="margin-top:8px">${icon("info")}
            <span>Questo ingresso è anche ${shared.map((u) => `${u.part.toLowerCase()} di ${u.name}`).join(", ")}.</span></div>`
        : nothing}`;
  }

  _sensorFields(draft) {
    const item = draft.item;
    const type = item.type;
    const devices = Object.entries(this.data?.modbus?.devices ?? {}).map(([k, v]) => ({ value: k, label: v?.name || k }));
    const setType = (value) => this._set((d) => {
      for (const k of SENSOR_KEYS) delete d.item[k];
      d.item.type = value;
      if (value === "ina3221") {
        delete d.item.topic;
        Object.assign(d.item, { i2c_address: 0x40, read_interval: 10, shunt_resistance: 0.1, channels: [{ channel: 1, name: "Canale 1" }] });
      } else if (!d.item.topic) d.item.topic = uniqueTopic(this.data, d.item.name || value);
      if (value === "modbus") Object.assign(d.item, { device: devices[0]?.value ?? "", address: 0, register_type: "float32" });
      if (value === "ds18b20") d.item.device_id = "";
    });
    const f = (def, key) => field(def, item[key], (v) => this._setItem(key, v));
    return html`
      <div class="fields">
        ${field({ label: "Tipo di sensore", type: "select", options: Object.entries(SENSOR_TYPES).map(([value, label]) => ({ value, label })) },
          type, setType)}
      </div>
      <div class="fields" style="margin-top:14px">
        ${type === "ds18b20"
          ? f({ label: "Codice della sonda", type: "text", placeholder: "28-0000…", help: "Sul Raspberry: ls /sys/bus/w1/devices" }, "device_id")
          : nothing}
        ${type === "modbus"
          ? html`
              ${f({ label: "Dispositivo Modbus", type: "select", options: devices.length ? devices : [{ value: "", label: "Nessun dispositivo: aggiungilo in Schede" }] }, "device")}
              ${f({ label: "Indirizzo del registro", type: "number", step: 1 }, "address")}
              ${f({ label: "Formato", type: "select", options: opts([["float32", "Decimale 32 bit (2 registri)"], ["uint16", "Intero 16 bit (1 registro)"]]) }, "register_type")}
              ${(item.register_type ?? "float32") === "uint16" ? f({ label: "Moltiplicatore", type: "number", step: "any", help: "Per esempio 0.1 se il dispositivo manda i decimi." }, "scale") : nothing}
              ${f({ label: "Grandezza", type: "select", options: SENSOR_DEVICE_CLASSES, optional: true }, "ha_device_class")}`
          : nothing}
        ${type === "cpu_temp" ? html`<p class="muted field wide">Legge la temperatura del processore della scheda.</p>` : nothing}
        ${type === "ina3221" ? this._inaFields(item) : nothing}
      </div>`;
  }

  _inaFields(item) {
    const f = (def, key) => field(def, item[key], (v) => this._setItem(key, v));
    const channels = item.channels ?? [];
    const setChannel = (n, mutate) => this._set((d) => {
      const list = [...(d.item.channels ?? [])];
      const i = list.findIndex((c) => c.channel === n);
      const current = i >= 0 ? { ...list[i] } : null;
      const updated = mutate(current);
      if (updated && i >= 0) list[i] = updated;
      else if (updated) list.push(updated);
      else if (i >= 0) list.splice(i, 1);
      d.item.channels = list.sort((a, b) => a.channel - b.channel);
    });
    return html`
      ${f({ label: "Indirizzo I2C", type: "hex", options: [0x40, 0x41, 0x42, 0x43] }, "i2c_address")}
      ${f({ label: "Lettura ogni", type: "number", unit: "s", step: "any" }, "read_interval")}
      ${f({ label: "Resistenza di shunt", type: "number", unit: "Ω", step: "any" }, "shunt_resistance")}
      ${f({ label: "Bus I2C", type: "number", step: 1, optional: true, help: "Vuoto = 1." }, "bus_number")}
      <div class="field wide"><span class="label">Canali</span>
        <div class="channels">
          ${[1, 2, 3].map((n) => {
            const ch = channels.find((c) => c.channel === n);
            return html`<div class="channel">
              <span class="switch"><input type="checkbox" .checked=${Boolean(ch)} aria-label="Canale ${n}"
                @change=${(e) => setChannel(n, () => (e.target.checked ? { channel: n, name: `Canale ${n}` } : null))} />
                <span class="track"></span><span class="thumb"></span></span>
              <input type="text" .value=${ch?.name ?? `Canale ${n}`} ?disabled=${!ch}
                @change=${(e) => setChannel(n, (c) => ({ ...c, name: e.target.value }))} />
            </div>`;
          })}
        </div>
        <span class="help">Indirizzo attuale ${hex(item.i2c_address)}.</span>
      </div>`;
  }

  _advanced(draft) {
    if (draft.kind === "sensor" && draft.item.type === "ina3221") return nothing;
    const locked = this._topicSaved;
    const feedback = draft.item.feedback;
    return html`<details class="advanced" ?open=${!locked && !draft.item.topic}>
      <summary>Avanzate</summary>
      <div class="fields">
        ${field({
          label: "Topic MQTT", type: "text",
          help: locked
            ? "Già in uso: cambiarlo crea un'entità nuova in Home Assistant."
            : "Parte del topic home/<impianto>/<topic>. Lettere, numeri, _ e -.",
        }, draft.item.topic ?? "", (v) => this._set((d) => { d.item.topic = v; d.topicTouched = true; }), { locked })}
        ${feedback
          ? field({ label: "Topic del ritorno di stato", type: "text" }, feedback.topic ?? "",
              (v) => this._set((d) => { d.item.feedback = { ...d.item.feedback, topic: v }; }))
          : nothing}
      </div>
    </details>`;
  }

  _apply(next) {
    this.dispatchEvent(new CustomEvent("apply", { detail: { data: next } }));
  }

  _delete() {
    if (!this._confirmDelete) {
      this._confirmDelete = true;
      return;
    }
    this.dispatchEvent(new CustomEvent("remove", { detail: { entity: this._entity } }));
  }

  _close() {
    this.dispatchEvent(new CustomEvent("close"));
  }
}

customElements.define("ak-entity-editor", AkEntityEditor);
