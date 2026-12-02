import { entityName, KINDS, listEntities, pinParts, pinRefs } from "./entities.js";
import { hex } from "./format.js";

export const CHIP_TYPES = {
  mcp: { label: "MCP23017", pins: 16, defaultActiveLow: true, addresses: range(0x20, 0x27) },
  pca: { label: "PCA9555", pins: 16, defaultActiveLow: false, addresses: range(0x20, 0x27) },
  pcf: { label: "PCF8574", pins: 8, defaultActiveLow: true, addresses: [...range(0x20, 0x27), ...range(0x38, 0x3f)] },
};

function range(from, to) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export const adaptersOf = (data) => {
  const result = [];
  for (const type of ["mcp", "pca", "pcf"]) {
    for (const [name, cfg] of Object.entries(data?.[type] ?? {})) {
      if (!cfg || typeof cfg !== "object") continue;
      result.push({
        name, type, address: cfg.address, pins: CHIP_TYPES[type].pins,
        label: `${name} · ${hex(cfg.address)}`,
      });
    }
  }
  for (const [name, cfg] of Object.entries(data?.gpio ?? {})) {
    if (!cfg || typeof cfg !== "object") continue;
    result.push({ name, type: "gpio", address: null, pins: null, label: `${name} · GPIO` });
  }
  return result;
};

export const pinUsage = (data) => {
  const usage = new Map();
  for (const entity of listEntities(data)) {
    for (const ref of pinRefs(entity)) {
      const key = `${ref.ref.adapter}:${ref.ref.pin}`;
      if (!usage.has(key)) usage.set(key, []);
      usage.get(key).push({
        entityKey: entity.key, kind: entity.kind, name: entityName(entity), part: ref.label, role: ref.role,
        topic: ref.role === "in" ? (ref.field === "feedback" ? ref.ref.topic : entity.item?.topic) : null,
      });
    }
  }
  return usage;
};

const TOPIC_RE = /^[A-Za-z0-9_-]+$/;

export const validate = (data) => {
  const issues = [];
  const adapters = new Map(adaptersOf(data).map((a) => [a.name, a]));
  const topics = new Map();
  const add = (entity, text) => issues.push({ key: entity?.key, text });

  for (const entity of listEntities(data)) {
    const { item, kind } = entity;
    const name = entityName(entity);
    if (kind !== "sensor" || item?.type !== "ina3221") {
      if (!item?.topic) add(entity, `${name}: manca il topic`);
      else if (!TOPIC_RE.test(item.topic)) add(entity, `${name}: topic "${item.topic}" con caratteri non ammessi`);
    }
    if (KINDS[kind].nameField === "name" && !item?.name && item?.type !== "ina3221") add(entity, `${name}: manca il nome`);
    if (kind !== "sensor") {
      const own = [[item?.topic, kind === "input" ? `in:${item?.input?.adapter}:${item?.input?.pin}` : `out:${entity.key}`]];
      if (item?.feedback?.topic) own.push([item.feedback.topic, `in:${item.feedback.adapter}:${item.feedback.pin}`]);
      for (const [t, source] of own.filter(([t]) => t)) {
        const known = topics.get(t);
        if (known && !(known.source === source && source.startsWith("in:"))) add(entity, `${name}: topic "${t}" già usato da ${known.name}`);
        else if (!known) topics.set(t, { name, source });
      }
    }
    for (const [part, , label] of pinParts(kind)) {
      const ref = item?.[part];
      const optional = part === "feedback" || part === "sensor";
      if (!ref && !optional) add(entity, `${name}: manca ${label.toLowerCase()}`);
      else if (ref && !ref.adapter) add(entity, `${name} (${label}): scegli il chip`);
    }
    for (const ref of pinRefs(entity)) {
      const adapter = adapters.get(ref.ref.adapter);
      if (!adapter) add(entity, `${name} (${ref.label}): chip "${ref.ref.adapter}" non esiste`);
      else if (!Number.isInteger(ref.ref.pin) || ref.ref.pin < 0 || (adapter.pins && ref.ref.pin >= adapter.pins))
        add(entity, `${name} (${ref.label}): pin ${ref.ref.pin} non valido per ${adapter.name}`);
    }
    if (kind === "sensor" && item?.type === "modbus") {
      if (!item.device || !data?.modbus?.devices?.[item.device]) add(entity, `${name}: dispositivo Modbus non valido`);
      if (!Number.isInteger(item.address)) add(entity, `${name}: manca l'indirizzo del registro`);
    }
    if (kind === "sensor" && item?.type === "ds18b20" && !item.device_id) add(entity, `${name}: manca il codice della sonda`);
  }

  for (const [key, users] of pinUsage(data)) {
    if (users.length < 2) continue;
    const sharedInput = users.every((u) => u.role === "in" && u.topic && u.topic === users[0].topic);
    if (sharedInput) continue;
    const [adapter, pin] = key.split(":");
    const who = users.map((u) => `${u.name} (${u.part.toLowerCase()})`).join(", ");
    for (const u of users) issues.push({ key: u.entityKey, text: `${adapter} pin ${pin} usato più volte: ${who}` });
  }

  const byAddress = new Map();
  for (const a of adaptersOf(data)) {
    if (a.type === "gpio") continue;
    if (!Number.isInteger(a.address)) {
      issues.push({ key: `chip:${a.name}`, text: `${a.name}: manca l'indirizzo I2C` });
      continue;
    }
    if (byAddress.has(a.address)) issues.push({ key: `chip:${a.name}`, text: `${a.name} e ${byAddress.get(a.address)} hanno lo stesso indirizzo ${hex(a.address)}` });
    else byAddress.set(a.address, a.name);
  }

  const seen = new Set();
  return issues.filter((i) => {
    const id = `${i.key}|${i.text}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

export const nextChipName = (data, type) => {
  const taken = new Set(adaptersOf(data).map((a) => a.name));
  for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    if (!taken.has(`${type}_${letter}`)) return `${type}_${letter}`;
  }
  return `${type}_${taken.size + 1}`;
};

export const freeAddress = (data, type) => {
  const used = new Set(adaptersOf(data).map((a) => a.address));
  return CHIP_TYPES[type].addresses.find((a) => !used.has(a)) ?? CHIP_TYPES[type].addresses[0];
};
