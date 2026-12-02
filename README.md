# Akari Manager — HACS Integration for Home Assistant

Custom component that integrates Akari firmware nodes into Home Assistant.

## Features

- **MQTT Discovery**: automatically finds Akari devices from retained `home/+/info` messages
- **Sidebar panel**: real-time diagnostics (MCP, PCA, PCF, GPIO, Modbus, DS18B20, INA3221) + schema-aware config editor
- **HA Services**: read/write config sections via `akari_manager.*` services

## Architectural principle

This integration does **not** create entities for lights, switches, covers, or sensors — those come from the MQTT Discovery published by the Akari firmware itself. Similarly, CPU temperature and hardware module status (MQTT, MCP, PCA, PCF, GPIO, Modbus, DS18B20) are published by the firmware via MQTT Discovery. Akari Manager only manages the diagnostic/administrative layer.

## Installation (HACS)

1. In HACS → Integrations → Custom repositories, add this repo.
2. Install "Akari Manager".
3. Restart Home Assistant.
4. Go to Settings → Devices & Services → Add Integration → Akari Manager.

## Manual installation

Copy `custom_components/akari_manager/` into `<config>/custom_components/` and restart HA.

## Configuration

### MQTT Discovery (recommended)

Make sure your Akari device is publishing on `home/<device_id>/info` (retained). The integration
will find it automatically within ~5 seconds and pre-fill the host and port.

### Manual

Enter the device IP, port (default 8080), and optional API key.

## Sidebar panel

The integration adds an **Akari Manager** panel in the HA sidebar with two tabs:

### Diagnostica

Hardware status overview with manual refresh button:
- **Sistema**: version, CPU temp, RAM, uptime, overlay status
- **MCP23017 / PCA9555 / PCF8574**: per-chip online status, I2C addresses
- **GPIO**: chip path and availability
- **Modbus**: adapter status, per-device connection state
- **Sensori**: DS18B20 count, CPU temp, INA3221 channels

### Configurazione

Schema-aware YAML editor over the **15** config sections (system, mqtt, mcp, pca, pcf, gpio, modbus, onewire, display, inverter, switches, lights, covers, sensors, binary_sensors). Edit and save directly to the device. Features:
- **Entity name** shown at the top of each entity — for switches/lights/binary_sensors the name is stored by the firmware as a YAML **comment** (`# Name`), not a data key.
- **Adapter dropdowns** populated from the device's resolved adapters (`GET /api/adapters`).
- **Add/remove optional fields** (e.g. `feedback`, `static` on switches/lights; `input` on binary_sensors).
- Non-destructive save on the firmware side (no comment loss, no key reordering).

> Requires firmware with name-as-comment support and `/api/adapters`; degrades gracefully on older firmware (adapters shown as free text, no name field).

## Services

### `akari_manager.get_config_section`

Reads a config section from the device and shows it as a persistent notification.

| Field | Type | Description |
|-------|------|-------------|
| `entry_id` | string | Config entry ID |
| `section` | select | Config section name |

### `akari_manager.update_config_section`

Writes new values to a config section on the device.

| Field | Type | Description |
|-------|------|-------------|
| `entry_id` | string | Config entry ID |
| `section` | select | Section name |
| `data` | dict | New values for the section |

### `akari_manager.get_devices`

Fetches the list of devices and their states from the Akari device.

| Field | Type | Description |
|-------|------|-------------|
| `entry_id` | string | Config entry ID |

## Device layout

Akari Manager creates no entities and no devices. Each Akari instance is a single HA device created by the firmware via MQTT Discovery; besides lights, switches, covers and sensors it includes the diagnostics:

```
Device: "Akari Zona Notte" (MQTT)
  Sensors:        RAM Utilizzata · RAM Totale · Uptime
  Binary sensors: Filesystem Overlay
  Buttons:        Riavvia Servizio
```

Upgrading from 2.5.x removes the old Akari Manager entities and devices; the firmware recreates the same entity ids under the MQTT device.
