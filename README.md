# Akari Manager — HACS Integration for Home Assistant

Custom component that integrates Akari firmware nodes into Home Assistant.

## Features

- **MQTT Discovery**: automatically finds Akari devices from retained `home/+/info` messages
- **Sidebar panel**: device status and a guided configuration editor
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

Admin-only panel, in Italian, following the Home Assistant theme (light and dark):

- **Stato**: firmware version, uptime, CPU temperature, memory, SD protection, I/O expander chips, Modbus devices, sensors; manual refresh and a separate, confirmed restart.
- **Ingressi e uscite**: one searchable list of lights, switches, covers, inputs and sensors across the five firmware sections. Each item opens an editor with chip/pin pickers that show which pins are already used, pulse or latching behaviour, state feedback, "restore last command after restart", and type-specific sensor fields (1-Wire, Modbus, CPU, INA3221).
- **Schede**: expander chips with a pin map, CPU GPIO, Modbus ports and devices, 1-Wire and CPU temperature, OLED display, inverter.
- **Sistema**: instance, timing, reliability, API, log and MQTT settings with units and firmware defaults.

Changes are kept in the browser until **Salva**, which writes only the changed sections after validation (missing chips, pin conflicts, duplicate topics, duplicate chip addresses). The firmware applies them after a restart.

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
