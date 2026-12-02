from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed, ConfigEntryNotReady
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api_client import AkariApiClient, AkariAuthError, AkariConnectionError, AkariRequestError
from .const import CONF_API_KEY, CONF_API_URL, CONF_DEVICE_ID, DOMAIN
from .panel import async_register_panel
from .services import async_register_services, async_unregister_services

_LOGGER = logging.getLogger(__name__)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    _remove_legacy_entities_and_devices(hass, entry)
    await async_register_panel(hass)

    client = AkariApiClient(
        entry.data[CONF_API_URL], entry.data.get(CONF_API_KEY, ""), async_get_clientsession(hass)
    )
    try:
        await client.get_status()
    except AkariAuthError as err:
        raise ConfigEntryAuthFailed(f"Invalid API key for {entry.data[CONF_DEVICE_ID]}") from err
    except (AkariConnectionError, AkariRequestError) as err:
        raise ConfigEntryNotReady(f"Cannot connect to Akari at {client.api_url}: {err}") from err

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = client
    async_register_services(hass)
    return True


def _remove_legacy_entities_and_devices(hass: HomeAssistant, entry: ConfigEntry) -> None:
    entity_registry = er.async_get(hass)
    for entity_entry in er.async_entries_for_config_entry(entity_registry, entry.entry_id):
        _LOGGER.info("Removing legacy entity %s", entity_entry.entity_id)
        entity_registry.async_remove(entity_entry.entity_id)

    device_registry = dr.async_get(hass)
    for device_entry in dr.async_entries_for_config_entry(device_registry, entry.entry_id):
        _LOGGER.info("Removing legacy device %s (%s)", device_entry.name, device_entry.id)
        device_registry.async_remove_device(device_entry.id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    hass.data.get(DOMAIN, {}).pop(entry.entry_id, None)
    if not hass.data.get(DOMAIN):
        async_unregister_services(hass)
        hass.data.pop(DOMAIN, None)
    return True
