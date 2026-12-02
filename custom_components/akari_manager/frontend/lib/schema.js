import { CHIP_TYPES } from "./pins.js";

const seconds = { type: "number", unit: "s", step: "any" };
const opts = (pairs) => pairs.map(([value, label]) => ({ value, label: label ?? String(value) }));

export const SYSTEM_GROUPS = [
  {
    title: "Impianto",
    fields: [
      { path: ["instance", "name"], label: "Nome", type: "text", help: "Il nome del dispositivo in Home Assistant." },
      { path: ["instance", "location"], label: "Posizione", type: "text" },
      {
        path: ["instance", "id"], label: "Identificativo", type: "text", readonly: true,
        help: "Entra nei topic MQTT e negli entity_id: su un impianto in uso non si cambia.",
      },
      {
        path: ["instance", "topic_prefix"], defaultValue: false, label: "Identificativo nei topic MQTT", type: "bool", readonly: true,
        help: "Attivo: home/<identificativo>/<topic>. Cambiarlo rinomina tutti i topic e le entità.",
      },
    ],
  },
  {
    title: "Tempi",
    fields: [
      { path: ["timing", "delay_relay"], defaultValue: 0.15, label: "Durata impulso relè", ...seconds, help: "Quanto resta chiuso il relè per luci e switch a impulso." },
      { path: ["timing", "delay_relay_long"], defaultValue: 2, label: "Durata impulso tapparelle", ...seconds },
      { path: ["timing", "state_publish_interval"], defaultValue: 0.1, label: "Lettura ingressi ogni", ...seconds, help: "Più è basso, più il ritorno di stato è pronto e più lavora il processore." },
      { path: ["timing", "retry_delay_hardware"], defaultValue: 10, label: "Attesa tra tentativi hardware", ...seconds },
    ],
  },
  {
    title: "Affidabilità",
    fields: [
      { path: ["resilience", "max_hardware_retries"], defaultValue: 5, label: "Tentativi di avvio dell'hardware", type: "number", step: 1 },
      { path: ["resilience", "i2c_failure_threshold"], defaultValue: 3, label: "Errori I2C prima di segnare un chip offline", type: "number", step: 1 },
      {
        path: ["i2c", "bus"], label: "Bus I2C", type: "number", step: 1, optional: true, advanced: true,
        help: "Vuoto = automatico (Raspberry). Sulle Le Potato va indicato, di solito 1.",
      },
    ],
  },
  {
    title: "API e log",
    fields: [
      { path: ["api", "enabled"], defaultValue: false, label: "API attiva", type: "bool", help: "Serve ad Akari Manager: se la spegni il pannello non vede più il dispositivo." },
      { path: ["api", "port"], defaultValue: 8080, label: "Porta API", type: "number", step: 1 },
      { path: ["api", "host"], defaultValue: "0.0.0.0", label: "Indirizzo di ascolto", type: "text", advanced: true },
      {
        path: ["logging", "level"], defaultValue: "INFO", label: "Livello di log", type: "select",
        options: opts([["DEBUG", "Debug"], ["INFO", "Normale"], ["WARNING", "Solo avvisi"], ["ERROR", "Solo errori"]]),
      },
    ],
  },
];

export const MQTT_GROUPS = [
  {
    title: "Broker",
    fields: [
      { path: ["server"], label: "Indirizzo del broker", type: "text" },
      { path: ["port"], defaultValue: 1883, label: "Porta", type: "number", step: 1 },
      { path: ["client_id"], defaultValue: "akari", label: "ID client", type: "text", help: "Deve essere diverso per ogni dispositivo." },
      { path: ["qos"], defaultValue: 1, label: "QoS", type: "select", options: opts([[0, "0 · al massimo una volta"], [1, "1 · almeno una volta"], [2, "2 · esattamente una volta"]]) },
      { path: ["availability_topic"], label: "Topic di disponibilità", type: "text", advanced: true },
      { path: ["discovery_prefix"], defaultValue: "homeassistant", label: "Prefisso discovery", type: "text", advanced: true },
    ],
  },
];

export const ONEWIRE_GROUPS = [
  {
    title: "Sonde 1-Wire",
    fields: [
      { path: ["bus", "read_interval"], defaultValue: 10, label: "Lettura sonde ogni", ...seconds },
      { path: ["bus", "max_crc_retries"], defaultValue: 5, label: "Tentativi se la lettura è corrotta", type: "number", step: 1 },
    ],
  },
  {
    title: "Temperatura CPU",
    fields: [
      { path: ["cpu_temp", "read_interval"], defaultValue: 10, label: "Lettura ogni", ...seconds },
      {
        path: ["cpu_temp", "thermal_zone"], label: "Zona termica", type: "text", optional: true, advanced: true,
        help: "Vuoto = automatico. Numero, nome o percorso della zona termica.",
      },
    ],
  },
];

export const DISPLAY_GROUPS = [
  {
    title: "Display OLED",
    fields: [
      { path: ["enabled"], defaultValue: false, label: "Display attivo", type: "bool" },
      { path: ["i2c_address"], defaultValue: 0x3c, label: "Indirizzo I2C", type: "hex", options: [0x3c, 0x3d] },
      { path: ["width"], defaultValue: 128, label: "Larghezza", type: "select", options: opts([[128, "128 px"]]) },
      { path: ["height"], defaultValue: 32, label: "Altezza", type: "select", options: opts([[32, "32 px"], [64, "64 px"]]) },
      { path: ["rotation"], defaultValue: 0, label: "Rotazione", type: "select", options: opts([[0, "0°"], [1, "90°"], [2, "180°"], [3, "270°"]]) },
      { path: ["layout"], defaultValue: "system_info", label: "Contenuto", type: "select", options: opts([["system_info", "Stato del sistema"], ["power", "Tensioni INA3221"]]) },
      { path: ["screen_interval"], defaultValue: 4, label: "Cambio schermata ogni", ...seconds },
      { path: ["refresh_interval"], defaultValue: 2, label: "Aggiornamento ogni", ...seconds },
    ],
  },
];

export const MODBUS_GENERAL = [
  { path: ["enabled"], defaultValue: false, label: "Modbus attivo", type: "bool" },
  { path: ["read_interval"], defaultValue: 5, label: "Lettura ogni", ...seconds },
  { path: ["failure_threshold"], defaultValue: 3, label: "Letture fallite prima di segnare offline", type: "number", step: 1 },
  { path: ["offline_retry_cycles"], defaultValue: 3, label: "Riprova un dispositivo offline ogni", type: "number", step: 1, unit: "letture" },
  { path: ["adapter_availability_topic"], label: "Topic stato adattatore", type: "text", advanced: true },
];

export const MODBUS_PORT_FIELDS = [
  { path: ["path"], label: "Porta seriale", type: "text", help: "Di solito /dev/ttyMODBUS, il nome fisso creato dallo script di installazione." },
  { path: ["baudrate"], defaultValue: 9600, label: "Velocità", type: "select", options: opts([1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200].map((v) => [v, `${v} baud`])) },
  { path: ["parity"], defaultValue: "N", label: "Parità", type: "select", options: opts([["N", "Nessuna"], ["E", "Pari"], ["O", "Dispari"]]) },
  { path: ["stopbits"], defaultValue: 1, label: "Bit di stop", type: "select", options: opts([[1], [2]]) },
  { path: ["bytesize"], defaultValue: 8, label: "Bit di dati", type: "select", options: opts([[7], [8]]) },
  { path: ["timeout"], defaultValue: 3, label: "Timeout", ...seconds },
];

export const modbusDeviceFields = (ports) => [
  { path: ["name"], label: "Nome", type: "text" },
  { path: ["enabled"], defaultValue: true, label: "Attivo", type: "bool" },
  { path: ["port"], label: "Porta", type: "select", options: opts(ports.map((p) => [p, p])) },
  { path: ["slave_id"], label: "Indirizzo Modbus (slave id)", type: "number", step: 1 },
  {
    path: ["function_code"], defaultValue: "input", label: "Tipo di registri", type: "select", optional: true,
    options: opts([["input", "Input (funzione 04)"], ["holding", "Holding (funzione 03)"]]),
  },
  {
    path: ["address_fallback"], label: "Riprova all'indirizzo precedente", type: "bool", defaultValue: true,
    help: "Se un valore a 32 bit non risponde, riprova all'indirizzo meno uno e lo scrive nel log.",
  },
  { path: ["device_info", "manufacturer"], label: "Produttore", type: "text", optional: true },
  { path: ["device_info", "model"], label: "Modello", type: "text", optional: true },
  { path: ["base_topic"], label: "Topic base", type: "text", advanced: true, lockWhenSaved: true },
  { path: ["availability_topic"], label: "Topic di disponibilità", type: "text", advanced: true },
];

export const INVERTER_GROUPS = [
  {
    title: "Collegamento",
    fields: [
      { path: ["enabled"], label: "Inverter attivo", type: "bool" },
      { path: ["port"], label: "Porta", type: "text", help: "Di solito /dev/inverter, il nome fisso creato dallo script di installazione." },
      { path: ["protocol"], defaultValue: "PI30", label: "Protocollo", type: "text" },
      { path: ["commands"], defaultValue: ["QPIGS"], label: "Comandi", type: "list", help: "Separati da virgola, per esempio QPIGS, QMOD." },
      { path: ["read_interval"], defaultValue: 10, label: "Lettura ogni", ...seconds },
      { path: ["timeout"], defaultValue: 8, label: "Timeout per comando", ...seconds },
      { path: ["porttype"], label: "Tipo di porta", type: "text", optional: true, advanced: true },
      { path: ["command_path"], label: "Percorso di mpp-solar", type: "text", optional: true, advanced: true },
      { path: ["availability_topic"], label: "Topic di disponibilità", type: "text", advanced: true },
    ],
  },
];

export const INVERTER_METRIC_FIELDS = [
  { path: ["name"], label: "Nome", type: "text" },
  { path: ["field"], label: "Campo mpp-solar", type: "text" },
  { path: ["unit"], label: "Unità", type: "text", optional: true },
  { path: ["device_class"], label: "Classe HA", type: "text", optional: true },
  { path: ["precision"], label: "Decimali", type: "number", step: 1, optional: true },
  { path: ["enabled"], label: "Attiva", type: "bool", defaultValue: true },
  { path: ["topic"], label: "Topic", type: "text", advanced: true, lockWhenSaved: true },
  { path: ["icon"], label: "Icona", type: "text", optional: true, advanced: true },
];

export const SENSOR_DEVICE_CLASSES = opts([
  ["", "Nessuna"], ["temperature", "Temperatura"], ["humidity", "Umidità"], ["voltage", "Tensione"],
  ["current", "Corrente"], ["power", "Potenza"], ["energy", "Energia"], ["frequency", "Frequenza"],
  ["illuminance", "Luminosità"], ["precipitation", "Pioggia"], ["precipitation_intensity", "Intensità pioggia"],
  ["moisture", "Umidità del terreno"], ["pressure", "Pressione"],
]);

export const chipFields = (type) => [
  { path: ["address"], label: "Indirizzo I2C", type: "hex", options: CHIP_TYPES[type].addresses },
  {
    path: ["active_low"], label: "Uscite attive con livello basso", type: "bool", defaultValue: CHIP_TYPES[type].defaultActiveLow,
    help: "Vale per i relè su questo chip: acceso se la scheda relè scatta quando il pin va a 0 V. Gli ingressi si regolano uno per uno.",
  },
];

export const GPIO_FIELDS = [
  { path: ["path"], label: "Chip GPIO", type: "text", advanced: true },
  { path: ["active_low"], label: "Attivi con livello basso", type: "bool", defaultValue: true },
];

export const knownPaths = (groups) =>
  (Array.isArray(groups[0]?.fields) ? groups.flatMap((g) => g.fields) : groups).map((f) => f.path[0]);
