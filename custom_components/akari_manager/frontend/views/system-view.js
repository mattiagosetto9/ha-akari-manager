import { LitElement, html, nothing } from "../vendor/lit.js";
import { baseStyles } from "../ui/styles.js";
import { extraFields, fieldGroup, icon } from "../ui/controls.js";
import { setPath } from "../lib/format.js";
import { MQTT_GROUPS, SYSTEM_GROUPS, knownPaths } from "../lib/schema.js";

const GROUP_ICONS = ["info", "timer", "shield", "cog"];

export class AkSystemView extends LitElement {
  static properties = { model: { attribute: false } };

  static styles = [baseStyles];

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

  _card(section, group, iconName) {
    const data = this.model.section(section);
    return html`<div class="card">
      <div class="card-head">${icon(iconName)}<h2>${group.title}</h2></div>
      ${fieldGroup(group.fields, data, (path, value) => this.model.updateSection(section, (s) => setPath(s, path, value)))}
    </div>`;
  }

  render() {
    if (!this.model) return nothing;
    const system = this.model.section("system");
    const mqtt = this.model.section("mqtt");
    const update = (section) => (path, value) => this.model.updateSection(section, (s) => setPath(s, path, value));
    return html`
      <div class="grid">
        ${SYSTEM_GROUPS.map((g, i) => this._card("system", g, GROUP_ICONS[i]))}
        ${MQTT_GROUPS.map((g) => this._card("mqtt", g, "network"))}
      </div>
      ${extraFields(system, [...knownPaths(SYSTEM_GROUPS), "instance", "timing", "resilience", "api", "logging", "i2c"], update("system"))}
      ${extraFields(mqtt, knownPaths(MQTT_GROUPS), update("mqtt"))}
    `;
  }
}

customElements.define("ak-system-view", AkSystemView);
