import { html, nothing, svg } from "../vendor/lit.js";
import { ICONS } from "../lib/icons.js";
import { getPath, hex, parseNumber } from "../lib/format.js";

export const icon = (name) =>
  html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${svg`<path d=${ICONS[name]}></path>`}</svg>`;

const currentValue = (field, value) => (value === undefined ? field.defaultValue : value);

const textInput = (field, value, onChange, locked) => {
  const display = field.type === "list" ? (Array.isArray(value) ? value.join(", ") : "") : value ?? "";
  const parse = (raw) => {
    if (field.type === "list") return raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (field.type === "number") return parseNumber(raw);
    return raw === "" && field.optional ? undefined : raw;
  };
  return html`<div class="control ${field.unit ? "has-unit" : ""}">
    <input
      type="text"
      inputmode=${field.type === "number" ? "decimal" : "text"}
      .value=${String(display)}
      ?readonly=${locked}
      placeholder=${field.placeholder ?? (field.optional ? "automatico" : "")}
      @change=${(e) => onChange(parse(e.target.value))}
    />
    ${field.unit ? html`<span class="unit">${field.unit}</span>` : nothing}
  </div>`;
};

const selectInput = (field, value, onChange, locked) => {
  const options = field.type === "hex" ? field.options.map((v) => ({ value: v, label: hex(v) })) : field.options;
  const known = options.some((o) => o.value === value);
  return html`<select ?disabled=${locked} @change=${(e) => {
    const option = options[e.target.selectedIndex - (known || value === undefined ? 0 : 1)];
    onChange(option ? option.value : value);
  }}>
    ${!known && value !== undefined ? html`<option selected>${field.type === "hex" ? hex(value) : String(value)}</option>` : nothing}
    ${options.map((o) => html`<option ?selected=${o.value === value}>${o.label}</option>`)}
  </select>`;
};

export const toggleRow = (label, checked, onChange, { help, disabled } = {}) => html`
  <label class="toggle-row">
    <span class="text"><span class="label">${label}</span>${help ? html`<br /><span class="small muted">${help}</span>` : nothing}</span>
    <span class="switch">
      <input type="checkbox" role="switch" .checked=${Boolean(checked)} ?disabled=${disabled}
        @change=${(e) => onChange(e.target.checked)} />
      <span class="track"></span><span class="thumb"></span>
    </span>
  </label>`;

export const field = (def, value, onChange, { locked = false, error } = {}) => {
  const v = currentValue(def, value);
  const readonly = locked || def.readonly;
  if (def.type === "bool") {
    return html`<div class="field ${def.wide ? "wide" : ""}">${toggleRow(def.label, v, onChange, { help: def.help, disabled: readonly })}</div>`;
  }
  const control = def.type === "select" || def.type === "hex" ? selectInput(def, v, onChange, readonly) : textInput(def, v, onChange, readonly);
  return html`<label class="field ${def.wide ? "wide" : ""}">
    <span class="label">${def.label}</span>
    ${control}
    ${error ? html`<span class="error">${error}</span>` : def.help ? html`<span class="help">${def.help}</span>` : nothing}
  </label>`;
};

export const fieldGroup = (defs, data, onChange, { isSaved = () => false } = {}) => {
  const render = (def) =>
    field(def, getPath(data, def.path), (value) => onChange(def.path, value), {
      locked: def.lockWhenSaved && isSaved(def.path),
    });
  const basic = defs.filter((d) => !d.advanced);
  const advanced = defs.filter((d) => d.advanced);
  return html`
    <div class="fields">${basic.map(render)}</div>
    ${advanced.length
      ? html`<details class="advanced"><summary>Avanzate</summary><div class="fields">${advanced.map(render)}</div></details>`
      : nothing}`;
};

export const extraFields = (data, knownKeys, onChange) => {
  const keys = Object.keys(data ?? {}).filter((k) => !knownKeys.includes(k));
  if (!keys.length) return nothing;
  const leaf = (path, value) => {
    if (value !== null && typeof value === "object") {
      return Object.entries(value).map(([k, v]) => leaf([...path, k], v));
    }
    const def = {
      path, label: path.join(" › "),
      type: typeof value === "boolean" ? "bool" : typeof value === "number" ? "number" : "text",
    };
    return field(def, value, (v) => onChange(path, v));
  };
  return html`<details class="advanced"><summary>Altri campi del file (${keys.length})</summary>
    <div class="fields">${keys.map((k) => leaf([k], data[k]))}</div></details>`;
};

export const pinPicker = ({ label, ref, adapters, usage, selfKey, onChange, optional, error }) => {
  const adapter = adapters.find((a) => a.name === ref?.adapter);
  const pins = adapter?.pins ?? null;
  const occupant = (pin) => (usage.get(`${ref?.adapter}:${pin}`) ?? []).filter((u) => u.entityKey !== selfKey);
  const setAdapter = (name) => {
    if (!name) return onChange(undefined);
    const next = adapters.find((a) => a.name === name);
    const pin = Number.isInteger(ref?.pin) && (!next?.pins || ref.pin < next.pins) ? ref.pin : 0;
    onChange({ ...(ref ?? {}), adapter: name, pin });
  };
  return html`<div class="field pin-picker ${error ? "has-error" : ""}">
    <span class="label">${label}</span>
    <div class="pin-row">
      <select @change=${(e) => setAdapter(e.target.value)}>
        ${optional || !ref?.adapter ? html`<option value="" ?selected=${!ref?.adapter}>${optional ? "Nessuno" : "Scegli il chip"}</option>` : nothing}
        ${ref?.adapter && !adapter ? html`<option selected value=${ref.adapter}>${ref.adapter} (non esiste)</option>` : nothing}
        ${adapters.map((a) => html`<option value=${a.name} ?selected=${a.name === ref?.adapter}>${a.label}</option>`)}
      </select>
      ${ref?.adapter
        ? pins
          ? html`<select class="pin" @change=${(e) => onChange({ ...ref, pin: Number(e.target.value) })}>
              ${Array.from({ length: pins }, (_, pin) => {
                const used = occupant(pin);
                return html`<option value=${pin} ?selected=${pin === ref.pin}>
                  Pin ${pin}${used.length ? ` · ${used.map((u) => u.name).join(", ")}` : ""}
                </option>`;
              })}
            </select>`
          : html`<input class="pin" type="text" inputmode="numeric" .value=${String(ref.pin ?? "")}
              @change=${(e) => onChange({ ...ref, pin: parseNumber(e.target.value) })} />`
        : nothing}
    </div>
    ${error ? html`<span class="error">${error}</span>` : nothing}
  </div>`;
};
