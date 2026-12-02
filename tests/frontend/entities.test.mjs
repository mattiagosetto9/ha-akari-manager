import { test } from "node:test";
import assert from "node:assert/strict";

import { listEntities, saveEntity, removeEntity, newDraft, uniqueTopic, entityName } from "../../custom_components/akari_manager/frontend/lib/entities.js";
import { validate, pinUsage, adaptersOf, nextChipName, freeAddress } from "../../custom_components/akari_manager/frontend/lib/pins.js";
import { clone } from "../../custom_components/akari_manager/frontend/lib/format.js";

const base = () => ({
  mcp: { mcp_A: { address: 0x20, active_low: true }, mcp_B: { address: 0x21, active_low: true } },
  pca: {},
  pcf: {},
  gpio: { native: { path: "/dev/gpiochip0", active_low: true } },
  modbus: { enabled: true, devices: { meter: { name: "Meter", port: "main", slave_id: 1 } } },
  switches: {
    command_whitelist: ["output_9_A", "output_6_RPI"],
    switches: [
      { topic: "output_9_A", output: { adapter: "mcp_A", pin: 8 }, feedback: { adapter: "mcp_A", pin: 0, topic: "input_16_A" }, _name: "Riscaldamento" },
      { topic: "output_6_RPI", output: { adapter: "native", pin: 16 }, static: true, _name: null },
    ],
  },
  lights: {
    command_whitelist: [],
    lights: [{ topic: "output_1_A", output: { adapter: "mcp_B", pin: 8 }, feedback: { adapter: "mcp_B", pin: 0, topic: "input_8_A" }, _name: "Tavolo", extra: 1 }],
  },
  covers: { covers: [{ name: "Tapparella 1", topic: "tapparella_1", pin_up: { adapter: "mcp_B", pin: 10 }, pin_down: { adapter: "mcp_B", pin: 11 } }] },
  binary_sensors: { binary_sensors: [{ topic: "input_11_A", input: { adapter: "mcp_A", pin: 5 }, inverted: true, _name: "Crepuscolare" }] },
  sensors: { sensors: [
    { name: "Temperatura casa", topic: "temperatura_casa", type: "ds18b20", device_id: "28-0000" },
    { name: "Tensione", topic: "voltage", type: "modbus", device: "meter", address: 220, register_type: "float32" },
    { type: "ina3221", i2c_address: 0x40, channels: [{ channel: 1 }] },
  ] },
});

test("lists every entity with kind, restore flag and names", () => {
  const entities = listEntities(base());
  assert.deepEqual(entities.map((e) => e.key), ["light:0", "switch:0", "switch:1", "cover:0", "input:0", "sensor:0", "sensor:1", "sensor:2"]);
  assert.equal(entities.find((e) => e.key === "switch:0").restore, true);
  assert.equal(entities.find((e) => e.key === "light:0").restore, false);
  assert.equal(entityName(entities.find((e) => e.key === "switch:1")), "Output 6 RPI");
  assert.equal(entityName(entities.find((e) => e.key === "sensor:2")), "INA3221 0x40");
});

test("saving an unchanged entity is a no-op on the whole config", () => {
  const data = base();
  for (const entity of listEntities(data)) {
    const next = saveEntity(data, entity, { kind: entity.kind, item: clone(entity.item), restore: entity.restore });
    assert.deepEqual(next, data, entity.key);
  }
});

test("restore toggle edits the whitelist of the right section only", () => {
  const data = base();
  const light = listEntities(data).find((e) => e.key === "light:0");
  const on = saveEntity(data, light, { kind: "light", item: clone(light.item), restore: true });
  assert.deepEqual(on.lights.command_whitelist, ["output_1_A"]);
  assert.deepEqual(on.switches.command_whitelist, ["output_9_A", "output_6_RPI"]);
  const heat = listEntities(on).find((e) => e.key === "switch:0");
  const off = saveEntity(on, heat, { kind: "switch", item: clone(heat.item), restore: false });
  assert.deepEqual(off.switches.command_whitelist, ["output_6_RPI"]);
});

test("changing kind moves the item and its restore flag", () => {
  const data = base();
  const heat = listEntities(data).find((e) => e.key === "switch:0");
  const next = saveEntity(data, heat, { kind: "light", item: clone(heat.item), restore: true });
  assert.equal(next.switches.switches.length, 1);
  assert.equal(next.lights.lights.at(-1).topic, "output_9_A");
  assert.deepEqual(next.switches.command_whitelist, ["output_6_RPI"]);
  assert.deepEqual(next.lights.command_whitelist, ["output_9_A"]);
  assert.equal(next.lights.lights.at(-1)._name, "Riscaldamento");
});

test("removing an entity drops it from the whitelist", () => {
  const data = base();
  const heat = listEntities(data).find((e) => e.key === "switch:0");
  const next = removeEntity(data, heat);
  assert.deepEqual(next.switches.switches.map((s) => s.topic), ["output_6_RPI"]);
  assert.deepEqual(next.switches.command_whitelist, ["output_6_RPI"]);
  assert.deepEqual(data.switches.switches.length, 2);
});

test("new entities get a unique topic and land at the end", () => {
  const data = base();
  const draft = newDraft(data, "light");
  draft.item._name = "Tavolo";
  draft.item.topic = uniqueTopic(data, "output_1_A");
  assert.equal(draft.item.topic, "output_1_a");
  draft.item.topic = uniqueTopic(data, "Output 1 A ");
  draft.item.output = { adapter: "mcp_B", pin: 9 };
  const next = saveEntity(data, null, draft);
  assert.equal(next.lights.lights.length, 2);
  assert.equal(validate(next).length, 0);
});

test("validation finds pin conflicts, bad pins, unknown chips and duplicate topics", () => {
  const data = base();
  data.lights.lights.push({ topic: "output_9_A", output: { adapter: "mcp_A", pin: 8 }, _name: "Doppio" });
  data.binary_sensors.binary_sensors.push({ topic: "in_x", input: { adapter: "mcp_Z", pin: 1 } });
  data.covers.covers.push({ name: "T2", topic: "t2", pin_up: { adapter: "mcp_A", pin: 16 }, pin_down: { adapter: "mcp_A", pin: 15 } });
  const texts = validate(data).map((i) => i.text);
  assert.ok(texts.some((t) => t.includes('topic "output_9_A" già usato')));
  assert.ok(texts.some((t) => t.includes("mcp_A pin 8 usato più volte")));
  assert.ok(texts.some((t) => t.includes('chip "mcp_Z" non esiste')));
  assert.ok(texts.some((t) => t.includes("pin 16 non valido")));
});

test("an input read as feedback and as binary sensor with the same topic is allowed", () => {
  const data = base();
  data.binary_sensors.binary_sensors.push({ topic: "input_16_A", input: { adapter: "mcp_A", pin: 0 } });
  assert.deepEqual(validate(data), []);
  data.binary_sensors.binary_sensors.push({ topic: "other", input: { adapter: "mcp_A", pin: 0 } });
  assert.ok(validate(data).some((i) => i.text.includes("mcp_A pin 0 usato più volte")));
});

test("renaming the topic of a restored output keeps its whitelist position", () => {
  const data = base();
  const heat = listEntities(data).find((e) => e.key === "switch:0");
  const next = saveEntity(data, heat, { kind: "switch", item: { ...clone(heat.item), topic: "heating" }, restore: true });
  assert.deepEqual(next.switches.command_whitelist, ["heating", "output_6_RPI"]);
});

test("missing or empty chip references are reported before they reach the firmware", () => {
  const data = base();
  data.lights.lights.push({ topic: "nuova", output: { adapter: "", pin: 0 }, feedback: { adapter: "", pin: 0, topic: "nuova_stato" } });
  data.covers.covers.push({ name: "T3", topic: "t3", pin_up: { adapter: "mcp_A", pin: 12 } });
  const texts = validate(data).map((i) => i.text);
  assert.ok(texts.includes("Nuova (Uscita): scegli il chip"));
  assert.ok(texts.includes("Nuova (Ritorno stato): scegli il chip"));
  assert.ok(texts.includes("T3: manca discesa"));
});

test("chips on the same I2C address are reported, new chips get a free name and address", () => {
  const data = base();
  data.pca = { pca_A: { address: 0x21, active_low: false } };
  assert.ok(validate(data).some((i) => i.text.includes("stesso indirizzo 0x21")));
  assert.equal(nextChipName(data, "mcp"), "mcp_C");
  assert.equal(freeAddress(data, "pcf"), 0x22);
});

test("pin usage and adapters reflect the config", () => {
  const data = base();
  const usage = pinUsage(data);
  assert.deepEqual(usage.get("mcp_A:8").map((u) => u.part), ["Uscita"]);
  assert.deepEqual(usage.get("mcp_A:0").map((u) => u.part), ["Ritorno stato"]);
  assert.deepEqual(adaptersOf(data).map((a) => a.name), ["mcp_A", "mcp_B", "native"]);
});
