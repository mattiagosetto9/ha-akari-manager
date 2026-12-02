import { clone, same } from "./format.js";

export const SECTIONS = [
  "system", "mqtt", "mcp", "pca", "pcf", "gpio", "modbus", "onewire", "display", "inverter",
  "switches", "lights", "covers", "sensors", "binary_sensors",
];

export const SECTION_LABELS = {
  system: "Sistema", mqtt: "MQTT", mcp: "Chip MCP23017", pca: "Chip PCA9555", pcf: "Chip PCF8574",
  gpio: "GPIO", modbus: "Modbus", onewire: "1-Wire e CPU", display: "Display", inverter: "Inverter",
  switches: "Switch", lights: "Luci", covers: "Tapparelle", sensors: "Sensori", binary_sensors: "Ingressi",
};

export class DeviceModel extends EventTarget {
  constructor(sections) {
    super();
    this.original = clone(sections);
    this.data = clone(sections);
  }

  section(name) {
    return this.data[name] ?? {};
  }

  replace(data) {
    this.data = data;
    this._changed();
  }

  setSection(name, value) {
    this.data = { ...this.data, [name]: value };
    this._changed();
  }

  updateSection(name, mutate) {
    const value = clone(this.section(name));
    mutate(value);
    this.setSection(name, value);
  }

  isOriginal(name, path) {
    let node = this.original[name];
    for (const key of path) {
      if (node == null) return false;
      node = node[key];
    }
    return node !== undefined;
  }

  get dirty() {
    return SECTIONS.filter((s) => !same(this.data[s] ?? {}, this.original[s] ?? {}));
  }

  reset() {
    this.data = clone(this.original);
    this._changed();
  }

  commit(sections) {
    for (const s of sections) this.original[s] = clone(this.data[s]);
    this._changed();
  }

  _changed() {
    this.dispatchEvent(new Event("change"));
  }
}
