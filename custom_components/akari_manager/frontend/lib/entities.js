import { clone, slug, topicLabel } from "./format.js";

export const KINDS = {
  light: { label: "Luce", plural: "Luci", section: "lights", icon: "light", nameField: "_name" },
  switch: { label: "Switch", plural: "Switch", section: "switches", icon: "switch", nameField: "_name" },
  cover: { label: "Tapparella", plural: "Tapparelle", section: "covers", icon: "cover", nameField: "name" },
  input: { label: "Ingresso", plural: "Ingressi", section: "binary_sensors", icon: "input", nameField: "_name" },
  sensor: { label: "Sensore", plural: "Sensori", section: "sensors", icon: "sensor", nameField: "name" },
};

export const KIND_ORDER = ["light", "switch", "cover", "input", "sensor"];

export const SENSOR_TYPES = {
  ds18b20: "Temperatura 1-Wire (DS18B20)",
  modbus: "Registro Modbus",
  cpu_temp: "Temperatura CPU",
  ina3221: "Tensione e corrente (INA3221)",
};

export const OUTPUT_KINDS = ["light", "switch"];

const PIN_PARTS = {
  light: [["output", "out", "Uscita"], ["feedback", "in", "Ritorno stato"]],
  switch: [["output", "out", "Uscita"], ["feedback", "in", "Ritorno stato"]],
  cover: [["pin_up", "out", "Salita"], ["pin_down", "out", "Discesa"], ["sensor", "in", "Finecorsa"]],
  input: [["input", "in", "Ingresso"]],
  sensor: [],
};

export const listOf = (data, kind) => {
  const section = KINDS[kind].section;
  const list = data?.[section]?.[section];
  return Array.isArray(list) ? list : [];
};

const whitelist = (data, kind) => {
  const list = data?.[KINDS[kind].section]?.command_whitelist;
  return Array.isArray(list) ? list : [];
};

export const listEntities = (data) =>
  KIND_ORDER.flatMap((kind) =>
    listOf(data, kind).map((item, index) => ({
      key: `${kind}:${index}`,
      kind,
      index,
      item,
      restore: OUTPUT_KINDS.includes(kind) && whitelist(data, kind).includes(item?.topic),
    })),
  );

export const findEntity = (data, key) => listEntities(data).find((e) => e.key === key);

export const entityName = (entity) => {
  const { item, kind } = entity;
  const name = item?.[KINDS[kind].nameField];
  if (name) return name;
  if (kind === "sensor" && item?.type === "ina3221") {
    const address = Number.isInteger(item.i2c_address) ? `0x${item.i2c_address.toString(16)}` : "";
    return `INA3221 ${address}`.trim();
  }
  return item?.topic ? topicLabel(item.topic) : "Senza nome";
};

export const hasOwnName = (entity) => Boolean(entity.item?.[KINDS[entity.kind].nameField]);

export const pinParts = (kind) => PIN_PARTS[kind];

export const pinRefs = (entity) =>
  pinParts(entity.kind)
    .filter(([field]) => entity.item?.[field]?.adapter)
    .map(([field, role, label]) => ({ field, role, label, ref: entity.item[field] }));

export const ensureList = (data, kind) => {
  const section = KINDS[kind].section;
  data[section] = data[section] && typeof data[section] === "object" ? data[section] : {};
  if (!Array.isArray(data[section][section])) data[section][section] = [];
  return data[section][section];
};

const setWhitelist = (data, kind, topic, enabled) => {
  if (!OUTPUT_KINDS.includes(kind) || !topic) return;
  const section = KINDS[kind].section;
  const current = whitelist(data, kind);
  const has = current.includes(topic);
  if (enabled === has) return;
  ensureList(data, kind);
  data[section].command_whitelist = enabled ? [...current, topic] : current.filter((t) => t !== topic);
};

const renameInWhitelist = (data, kind, from, to) => {
  if (!OUTPUT_KINDS.includes(kind) || from === to) return;
  const section = KINDS[kind].section;
  const current = whitelist(data, kind);
  if (current.includes(from)) data[section].command_whitelist = current.map((t) => (t === from ? to : t));
};

export const removeEntity = (data, entity) => {
  const next = clone(data);
  const list = ensureList(next, entity.kind);
  setWhitelist(next, entity.kind, list[entity.index]?.topic, false);
  list.splice(entity.index, 1);
  return next;
};

export const saveEntity = (data, previous, draft) => {
  let next = clone(data);
  const item = clone(draft.item);
  if (previous && previous.kind !== draft.kind) {
    next = removeEntity(next, previous);
    previous = null;
  }
  const list = ensureList(next, draft.kind);
  if (previous) {
    renameInWhitelist(next, draft.kind, list[previous.index]?.topic, item.topic);
    list[previous.index] = item;
  } else {
    list.push(item);
  }
  setWhitelist(next, draft.kind, item.topic, Boolean(draft.restore));
  return next;
};

export const digitalTopics = (data, exceptKey) => {
  const topics = new Set();
  for (const entity of listEntities(data)) {
    if (entity.key === exceptKey || entity.kind === "sensor") continue;
    if (entity.item?.topic) topics.add(entity.item.topic);
    if (entity.item?.feedback?.topic) topics.add(entity.item.feedback.topic);
  }
  return topics;
};

export const uniqueTopic = (data, base, exceptKey, extra = []) => {
  const taken = digitalTopics(data, exceptKey);
  extra.forEach((t) => taken.add(t));
  const root = slug(base) || "entita";
  if (!taken.has(root)) return root;
  let n = 2;
  while (taken.has(`${root}_${n}`)) n += 1;
  return `${root}_${n}`;
};

export const newDraft = (data, kind) => {
  const templates = {
    light: { topic: "", output: { adapter: "", pin: 0 } },
    switch: { topic: "", output: { adapter: "", pin: 0 } },
    cover: { name: "", topic: "", pin_up: { adapter: "", pin: 0 }, pin_down: { adapter: "", pin: 0 } },
    input: { topic: "", input: { adapter: "", pin: 0 } },
    sensor: { name: "", topic: "", type: "ds18b20", device_id: "" },
  };
  const item = clone(templates[kind]);
  if (KINDS[kind].nameField === "_name") item._name = "";
  return { kind, item, restore: false };
};
