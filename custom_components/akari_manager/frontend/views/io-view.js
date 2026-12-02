import { LitElement, html, css, nothing } from "../vendor/lit.js";
import { baseStyles } from "../ui/styles.js";
import { icon } from "../ui/controls.js";
import "../ui/dialog.js";
import "./entity-editor.js";
import { hex } from "../lib/format.js";
import {
  KINDS, KIND_ORDER, SENSOR_TYPES, entityName, hasOwnName, listEntities, listOf, removeEntity,
} from "../lib/entities.js";
import { pinUsage, validate } from "../lib/pins.js";

const ref = (r) => (r?.adapter ? `${r.adapter} · ${r.pin}` : "—");

export class AkIoView extends LitElement {
  static properties = {
    model: { attribute: false },
    openKey: { attribute: false },
    _filter: { state: true },
    _query: { state: true },
    _editKey: { state: true },
    _newKind: { state: true },
    _choosing: { state: true },
    _collapsed: { state: true },
  };

  static styles = [
    baseStyles,
    css`
      .toolbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
      .search { position: relative; flex: 1 1 220px; }
      .search .icon { position: absolute; left: 10px; top: 10px; color: var(--ak-muted); }
      .search input { padding-left: 38px; }
      .chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; }
      .chip { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--ak-border); background: var(--ak-card); cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
      .chip .n { color: var(--ak-muted); font-size: 12px; }
      .chip.on { border-color: var(--ak-primary); background: color-mix(in srgb, var(--ak-primary) 12%, var(--ak-card)); color: var(--ak-primary); }
      .group { padding: 0; overflow: hidden; }
      .group h2 { padding: 0; }
      .group h2 button { width: 100%; padding: 14px 16px 12px; display: flex; align-items: center; gap: 8px; border: 0; background: none; cursor: pointer; font: inherit; text-align: left; }
      .group h2 .fold { margin-left: auto; color: var(--ak-muted); transition: transform 0.15s; transform: rotate(90deg); }
      .group.closed h2 .fold { transform: none; }
      .group h2 .n { font-weight: 400; color: var(--ak-muted); }
      .item {
        display: grid; grid-template-columns: 20px minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) auto 20px;
        gap: 12px; align-items: center; width: 100%; text-align: left; padding: 10px 16px;
        border: 0; border-top: 1px solid var(--ak-border); background: none; cursor: pointer;
      }
      .item:hover { background: color-mix(in srgb, var(--ak-primary) 5%, transparent); }
      .item .main { min-width: 0; }
      .item .title { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; gap: 6px; align-items: center; }
      .item .title.unnamed { color: var(--ak-muted); font-weight: 400; font-style: italic; }
      .item .topic, .item .col { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .item .col .k { display: block; font-size: 11px; color: var(--ak-muted); }
      .item .tags { display: flex; gap: 4px; justify-content: flex-end; flex-wrap: wrap; }
      .item .go { color: var(--ak-muted); }
      .item .issue { color: var(--ak-err); }
      .changed { width: 8px; height: 8px; border-radius: 50%; background: var(--ak-warn); flex: 0 0 8px; }
      .issues-card ul { margin: 8px 0 0; padding-left: 0; list-style: none; }
      .issues-card li button { border: 0; background: none; color: var(--ak-err); cursor: pointer; padding: 4px 0; text-align: left; }
      .kinds { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); }
      .kinds button { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px 8px; border: 1px solid var(--ak-border); border-radius: 12px; background: var(--ak-card); cursor: pointer; }
      .kinds button .icon { width: 28px; height: 28px; flex-basis: 28px; color: var(--ak-primary); }
      @media (max-width: 760px) {
        .item { grid-template-columns: 20px minmax(0, 1fr) auto 20px; }
        .item .col { display: none; }
        .item .main .details { display: block; }
      }
      .item .main .details { display: none; font-size: 12px; color: var(--ak-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    `,
  ];

  constructor() {
    super();
    this._filter = "all";
    this._query = "";
    this._collapsed = new Set();
    this._onModel = () => this.requestUpdate();
  }

  updated(changed) {
    if (changed.has("model")) {
      changed.get("model")?.removeEventListener("change", this._onModel);
      this.model?.addEventListener("change", this._onModel);
    }
    if (changed.has("openKey") && this.openKey) {
      this._open(this.openKey);
      this.dispatchEvent(new CustomEvent("opened"));
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.model?.removeEventListener("change", this._onModel);
  }

  render() {
    if (!this.model) return nothing;
    const data = this.model.data;
    const entities = listEntities(data);
    const issues = validate(data);
    const issueKeys = new Set(issues.map((i) => i.key));
    const originals = new Set(KIND_ORDER.flatMap((k) => listOf(this.model.original, k).map((i) => `${k}|${JSON.stringify(i)}`)));
    const q = this._query.trim().toLowerCase();
    const visible = entities.filter((e) =>
      (this._filter === "all" || e.kind === this._filter) &&
      (!q || [entityName(e), e.item?.topic, e.item?.output?.adapter, e.item?.input?.adapter].join(" ").toLowerCase().includes(q)));
    this._usage = pinUsage(data);
    const counts = Object.fromEntries(KIND_ORDER.map((k) => [k, entities.filter((e) => e.kind === k).length]));

    return html`
      <div class="toolbar">
        <div class="search">${icon("search")}<input type="text" placeholder="Cerca per nome, topic o chip" .value=${this._query}
          @input=${(e) => { this._query = e.target.value; }} /></div>
        <button class="btn primary" @click=${() => { this._choosing = true; }}>${icon("plus")} Aggiungi</button>
      </div>
      <div class="chips" role="tablist">
        <button class="chip ${this._filter === "all" ? "on" : ""}" @click=${() => { this._filter = "all"; }}>Tutti <span class="n">${entities.length}</span></button>
        ${KIND_ORDER.filter((k) => counts[k]).map((k) => html`<button class="chip ${this._filter === k ? "on" : ""}"
          @click=${() => { this._filter = k; }}>${KINDS[k].plural} <span class="n">${counts[k]}</span></button>`)}
      </div>
      ${issues.length ? this._issues(issues, entities) : nothing}
      ${KIND_ORDER.map((kind) => {
        const rows = visible.filter((e) => e.kind === kind);
        if (!rows.length) return nothing;
        const closed = this._collapsed.has(kind) && !q;
        return html`<div class="card group ${closed ? "closed" : ""}">
          <h2><button aria-expanded=${!closed} @click=${() => this._toggle(kind)}>${icon(KINDS[kind].icon)} ${KINDS[kind].plural}
            <span class="n">${rows.length}</span><span class="fold">${icon("chevron")}</span></button></h2>
          ${closed ? nothing : rows.map((e) => this._row(e, issueKeys.has(e.key), !originals.has(`${e.kind}|${JSON.stringify(e.item)}`)))}
        </div>`;
      })}
      ${visible.length ? nothing : html`<div class="card empty">Nessuna voce${q ? ` per "${this._query}"` : ""}.</div>`}
      ${this._chooser()}
      <ak-entity-editor
        .data=${data}
        .original=${this.model.original}
        .entityKey=${this._editKey ?? ""}
        .newKind=${this._newKind ?? ""}
        @apply=${(e) => { this.model.replace(e.detail.data); this._closeEditor(); }}
        @remove=${(e) => { this.model.replace(removeEntity(this.model.data, e.detail.entity)); this._closeEditor(); }}
        @close=${this._closeEditor}
      ></ak-entity-editor>`;
  }

  _issues(issues, entities) {
    const names = new Map(entities.map((e) => [e.key, e]));
    return html`<div class="card issues-card" style="margin-bottom:16px">
      <div class="notice err">${icon("alert")}<div><b>${issues.length === 1 ? "1 problema" : `${issues.length} problemi`} da sistemare prima di salvare</b>
        <ul>${issues.map((i) => html`<li><button @click=${() => names.has(i.key) && this._open(i.key)}>${i.text}</button></li>`)}</ul></div></div>
    </div>`;
  }

  _row(entity, hasIssue, changed) {
    const { item, kind } = entity;
    const named = hasOwnName(entity);
    const tags = [];
    let cols;
    let details;
    if (kind === "light" || kind === "switch") {
      if (item.static) tags.push(html`<span class="pill">Fisso</span>`);
      if (entity.restore) tags.push(html`<span class="pill info">Ripristino</span>`);
      cols = [["Uscita", ref(item.output)], ["Ritorno stato", ref(item.feedback)]];
      details = `${ref(item.output)}${item.feedback ? `  →  ${ref(item.feedback)}` : ""}`;
    } else if (kind === "cover") {
      cols = [["Salita / discesa", `${ref(item.pin_up)} / ${item.pin_down?.pin ?? "—"}`], ["Finecorsa", ref(item.sensor)]];
      details = `${ref(item.pin_up)} / ${ref(item.pin_down)}`;
    } else if (kind === "input") {
      if (item.inverted) tags.push(html`<span class="pill">Invertito</span>`);
      const shared = (this._usage.get(`${item.input?.adapter}:${item.input?.pin}`) ?? []).filter((u) => u.entityKey !== entity.key);
      cols = [["Ingresso", ref(item.input)], shared.length ? ["Anche ritorno di", shared.map((u) => u.name).join(", ")] : ["", ""]];
      details = ref(item.input);
    } else {
      const type = SENSOR_TYPES[item.type] ?? item.type;
      const extra = item.type === "modbus" ? `${item.device} · reg. ${item.address}`
        : item.type === "ds18b20" ? item.device_id
        : item.type === "ina3221" ? `${hex(item.i2c_address)} · ${(item.channels ?? []).length} canali` : "";
      cols = [["Tipo", type], ["", extra]];
      details = [type, extra].filter(Boolean).join(" · ");
    }
    return html`<button class="item" @click=${() => this._open(entity.key)}>
      ${icon(hasIssue ? "alert" : KINDS[kind].icon)}
      <span class="main">
        <span class="title ${named ? "" : "unnamed"}">${changed ? html`<span class="changed" title="Modificato, non salvato"></span>` : nothing}${entityName(entity)}</span>
        <span class="topic small muted mono">${item.topic ?? ""}</span>
        <span class="details">${details}</span>
      </span>
      ${cols.map(([k, v]) => html`<span class="col">${k ? html`<span class="k">${k}</span>` : nothing}${v}</span>`)}
      <span class="tags">${tags}</span>
      <span class="go">${icon("chevron")}</span>
    </button>`;
  }

  _chooser() {
    if (!this._choosing) return nothing;
    return html`<ak-dialog open heading="Cosa vuoi aggiungere?" @close=${() => { this._choosing = false; }}>
      <div class="kinds">
        ${KIND_ORDER.map((k) => html`<button @click=${() => { this._choosing = false; this._editKey = null; this._newKind = k; }}>
          ${icon(KINDS[k].icon)}<span>${KINDS[k].label}</span></button>`)}
      </div>
      <button slot="footer" class="btn outline" @click=${() => { this._choosing = false; }}>Annulla</button>
    </ak-dialog>`;
  }

  _toggle(kind) {
    const next = new Set(this._collapsed);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    this._collapsed = next;
  }

  _open(key) {
    this._newKind = null;
    this._editKey = key;
  }

  _closeEditor() {
    this._editKey = null;
    this._newKind = null;
  }
}

customElements.define("ak-io-view", AkIoView);
