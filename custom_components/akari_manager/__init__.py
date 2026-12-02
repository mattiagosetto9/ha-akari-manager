"""Akari Manager integration for Home Assistant."""
from __future__ import annotations

import json
import logging
import os
from typing import Any

import aiohttp

from homeassistant.components.persistent_notification import async_create as pn_create
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import ConfigEntryAuthFailed, ConfigEntryNotReady
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api_client import AkariApiClient, AkariAuthError, AkariConnectionError
from .const import (
    CONF_API_KEY,
    CONF_API_URL,
    CONF_DEVICE_ID,
    CONFIG_SECTIONS,
    DOMAIN,
    SERVICE_GET_CONFIG_SECTION,
    SERVICE_GET_DEVICES,
    SERVICE_UPDATE_CONFIG_SECTION,
)

_LOGGER = logging.getLogger(__name__)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Set up the Akari Manager component."""
    return True


async def _async_register_panel(hass: HomeAssistant) -> None:
    """Register sidebar panel and WS commands (once)."""
    if hass.data.get(f"{DOMAIN}_panel_registered"):
        return
    hass.data[f"{DOMAIN}_panel_registered"] = True

    _LOGGER.debug("Akari Manager: registering panel and WS commands")

    from .websocket_api import register_websocket_commands

    register_websocket_commands(hass)

    from homeassistant.components.http import StaticPathConfig

    panel_file = os.path.join(os.path.dirname(__file__), "frontend", "panel.js")
    panel_hash = str(int(os.path.getmtime(panel_file)))
    await hass.http.async_register_static_paths([
        StaticPathConfig("/akari_manager_panel.js", panel_file, cache_headers=False),
    ])

    from homeassistant.components import panel_custom

    try:
        await panel_custom.async_register_panel(
            hass,
            webcomponent_name="akari-manager-panel",
            frontend_url_path="akari-manager",
            sidebar_title="Akari Manager",
            sidebar_icon="mdi:chip",
            module_url=f"/akari_manager_panel.js?v={panel_hash}",
            require_admin=True,
        )
        _LOGGER.debug("Akari Manager: panel registered OK")
    except Exception:
        _LOGGER.exception("Akari Manager: panel registration failed")


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    _remove_legacy_entities_and_devices(hass, entry)

    await _async_register_panel(hass)

    api_url: str = entry.data[CONF_API_URL]
    api_key: str = entry.data.get(CONF_API_KEY, "")
    device_id: str = entry.data[CONF_DEVICE_ID]

    session = async_get_clientsession(hass)
    client = AkariApiClient(api_url, api_key, session)

    try:
        await client.get_status()
    except AkariAuthError as err:
        raise ConfigEntryAuthFailed(f"Invalid API key for {device_id}") from err
    except AkariConnectionError as err:
        raise ConfigEntryNotReady(f"Cannot connect to Akari at {api_url}: {err}") from err

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = client

    if not hass.services.has_service(DOMAIN, SERVICE_GET_CONFIG_SECTION):
        _register_services(hass)

    return True


def _remove_legacy_entities_and_devices(hass: HomeAssistant, entry: ConfigEntry) -> None:
    from homeassistant.helpers import device_registry as dr
    from homeassistant.helpers import entity_registry as er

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
        for service in (
            SERVICE_GET_CONFIG_SECTION,
            SERVICE_UPDATE_CONFIG_SECTION,
            SERVICE_GET_DEVICES,
        ):
            hass.services.async_remove(DOMAIN, service)
        hass.data.pop(DOMAIN, None)
    return True


def _register_services(hass: HomeAssistant) -> None:
    """Register akari_manager HA services."""

    def _get_client(entry_id: str) -> AkariApiClient:
        client = hass.data.get(DOMAIN, {}).get(entry_id)
        if client is None:
            raise ValueError(f"No active Akari entry with id '{entry_id}'")
        return client

    async def handle_get_config_section(call: ServiceCall) -> None:
        entry_id: str = call.data["entry_id"]
        section: str = call.data["section"]
        client = _get_client(entry_id)
        try:
            data = await client.get_config_section(section)
        except (AkariConnectionError, AkariAuthError) as err:
            _LOGGER.error("get_config_section failed: %s", err)
            pn_create(
                hass,
                f"Error reading config section '{section}':\n{err}",
                title="Akari Manager",
                notification_id=f"akari_{entry_id}_config_error",
            )
            return

        pn_create(
            hass,
            f"**Config section: {section}**\n```json\n{json.dumps(data, indent=2)}\n```",
            title="Akari Manager — Config",
            notification_id=f"akari_{entry_id}_config_{section}",
        )

    async def handle_update_config_section(call: ServiceCall) -> None:
        entry_id: str = call.data["entry_id"]
        section: str = call.data["section"]
        new_data: dict = call.data["data"]
        client = _get_client(entry_id)
        try:
            result = await client.update_config_section(section, new_data)
        except (AkariConnectionError, AkariAuthError) as err:
            _LOGGER.error("update_config_section failed: %s", err)
            pn_create(
                hass,
                f"Error updating config section '{section}':\n{err}",
                title="Akari Manager",
                notification_id=f"akari_{entry_id}_update_error",
            )
            return

        msg = f"Config section '{section}' updated successfully."
        if result.get("restart_required"):
            msg += "\n\n**Restart required** for changes to take effect. Use the Restart Service button."
        pn_create(
            hass,
            msg,
            title="Akari Manager — Config Updated",
            notification_id=f"akari_{entry_id}_updated_{section}",
        )

    async def handle_get_devices(call: ServiceCall) -> None:
        entry_id: str = call.data["entry_id"]
        client = _get_client(entry_id)
        try:
            devices = await client.get_devices()
        except (AkariConnectionError, AkariAuthError) as err:
            _LOGGER.error("get_devices failed: %s", err)
            pn_create(
                hass,
                f"Error fetching devices:\n{err}",
                title="Akari Manager",
                notification_id=f"akari_{entry_id}_devices_error",
            )
            return

        pn_create(
            hass,
            f"**Devices on {entry_id}**\n```json\n{json.dumps(devices, indent=2)}\n```",
            title="Akari Manager — Devices",
            notification_id=f"akari_{entry_id}_devices",
        )

    import voluptuous as vol
    from homeassistant.helpers import config_validation as cv
    from homeassistant.helpers.service import async_register_admin_service

    section_selector = vol.In(CONFIG_SECTIONS)

    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_CONFIG_SECTION,
        handle_get_config_section,
        schema=vol.Schema(
            {
                vol.Required("entry_id"): cv.string,
                vol.Required("section"): section_selector,
            }
        ),
    )

    async_register_admin_service(
        hass,
        DOMAIN,
        SERVICE_UPDATE_CONFIG_SECTION,
        handle_update_config_section,
        schema=vol.Schema(
            {
                vol.Required("entry_id"): cv.string,
                vol.Required("section"): section_selector,
                vol.Required("data"): dict,
            }
        ),
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_DEVICES,
        handle_get_devices,
        schema=vol.Schema(
            {
                vol.Required("entry_id"): cv.string,
            }
        ),
    )
