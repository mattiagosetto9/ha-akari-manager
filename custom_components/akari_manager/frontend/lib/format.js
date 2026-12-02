export const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const hex = (value) =>
  Number.isInteger(value) ? `0x${value.toString(16).padStart(2, "0")}` : value ?? "";

export const parseNumber = (raw) => {
  const text = String(raw).trim();
  if (text === "") return undefined;
  if (/^0x[0-9a-f]+$/i.test(text)) return parseInt(text, 16);
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
};

export const duration = (seconds) => {
  if (seconds == null) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d) return `${d} g ${h} h`;
  if (h) return `${h} h ${m} min`;
  return `${m} min`;
};

export const time = (date) =>
  date ? date.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

export const slug = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

export const topicLabel = (topic) => {
  const parts = String(topic ?? "").split("_");
  if (parts.length === 3) return `${parts[0][0].toUpperCase()}${parts[0].slice(1)} ${parts[1]} ${parts[2].toUpperCase()}`;
  const text = String(topic ?? "").replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const getPath = (obj, path) => path.reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);

export const setPath = (obj, path, value) => {
  let node = obj;
  for (const key of path.slice(0, -1)) {
    if (node[key] == null || typeof node[key] !== "object") node[key] = {};
    node = node[key];
  }
  const last = path[path.length - 1];
  if (value === undefined) delete node[last];
  else node[last] = value;
  return obj;
};
