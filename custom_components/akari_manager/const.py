DOMAIN = "akari_manager"

CONF_DEVICE_ID = "device_id"
CONF_API_URL = "api_url"
CONF_API_KEY = "api_key"

API_STATUS = "/api/status"
API_SYSTEM_INFO = "/api/system/info"
API_CONFIG_SECTION = "/api/config/{section}"
API_RESTART = "/api/system/restart"
API_DEVICES = "/api/devices"
API_DIAGNOSTICS = "/api/diagnostics"
API_ADAPTERS = "/api/adapters"

MQTT_DISCOVERY_TOPIC = "home/+/info"
MQTT_DISCOVERY_TIMEOUT = 5

CONFIG_SECTIONS = [
    "system", "mqtt",
    "mcp", "pca", "pcf", "gpio", "modbus", "onewire", "display", "inverter",
    "switches", "lights", "covers", "sensors", "binary_sensors",
]

PANEL_URL_PATH = "akari-manager"
PANEL_ELEMENT = "akari-manager-panel"
PANEL_MODULE = "akari-panel.js"

SERVICE_GET_CONFIG_SECTION = "get_config_section"
SERVICE_UPDATE_CONFIG_SECTION = "update_config_section"
SERVICE_GET_DEVICES = "get_devices"
SERVICES = (SERVICE_GET_CONFIG_SECTION, SERVICE_UPDATE_CONFIG_SECTION, SERVICE_GET_DEVICES)
