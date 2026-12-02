"""WebSocket API handlers for the Akari Manager panel."""
from __future__ import annotations

import logging

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .api_client import AkariAuthError, AkariConnectionError
from .const import CONFIG_SECTIONS, DOMAIN

_LOGGER = logging.getLogger(__name__)


def register_websocket_commands(hass: HomeAssistant) -> None:
    """Register all WebSocket commands."""
    websocket_api.async_register_command(hass, ws_devices)
    websocket_api.async_register_command(hass, ws_diagnostics)
    websocket_api.async_register_command(hass, ws_status)
    websocket_api.async_register_command(hass, ws_adapters)
    websocket_api.async_register_command(hass, ws_config_get)
    websocket_api.async_register_command(hass, ws_config_update)
    websocket_api.async_register_command(hass, ws_restart)


def _get_client(hass: HomeAssistant, entry_id: str):
    return hass.data.get(DOMAIN, {}).get(entry_id)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "akari_manager/devices",
    }
)
@websocket_api.async_response
async def ws_devices(hass, connection, msg):
    """Return list of ALL configured Akari entries (including offline)."""
    from homeassistant.config_entries import ConfigEntryState

    entries = []
    for entry in hass.config_entries.async_entries(DOMAIN):
        online = entry.state == ConfigEntryState.LOADED
        entries.append({
            "entry_id": entry.entry_id,
            "device_id": entry.data.get("device_id", ""),
            "name": entry.title,
            "online": online,
        })
    connection.send_result(msg["id"], {"devices": entries})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "akari_manager/diagnostics",
        vol.Required("entry_id"): str,
    }
)
@websocket_api.async_response
async def ws_diagnostics(hass, connection, msg):
    """Fetch hardware diagnostics from firmware."""
    client = _get_client(hass, msg["entry_id"])
    if not client:
        connection.send_error(msg["id"], "not_found", "Entry non trovata")
        return
    try:
        data = await client.get_diagnostics()
    except (AkariConnectionError, AkariAuthError) as err:
        connection.send_error(msg["id"], "connection_error", str(err))
        return
    connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "akari_manager/status",
        vol.Required("entry_id"): str,
    }
)
@websocket_api.async_response
async def ws_status(hass, connection, msg):
    """Fetch status + system info from firmware."""
    client = _get_client(hass, msg["entry_id"])
    if not client:
        connection.send_error(msg["id"], "not_found", "Entry non trovata")
        return
    try:
        status = await client.get_status()
        sys_info = await client.get_system_info()
    except (AkariConnectionError, AkariAuthError) as err:
        connection.send_error(msg["id"], "connection_error", str(err))
        return
    connection.send_result(msg["id"], {"status": status, "system_info": sys_info})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "akari_manager/adapters",
        vol.Required("entry_id"): str,
    }
)
@websocket_api.async_response
async def ws_adapters(hass, connection, msg):
    """Fetch resolved adapters (for editor dropdowns). Empty list if firmware is old."""
    client = _get_client(hass, msg["entry_id"])
    if not client:
        connection.send_error(msg["id"], "not_found", "Entry non trovata")
        return
    try:
        data = await client.get_adapters()
    except (AkariConnectionError, AkariAuthError):
        data = {"adapters": []}  # firmware vecchio senza /api/adapters: degrada
    connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "akari_manager/config_get",
        vol.Required("entry_id"): str,
        vol.Required("section"): vol.In(CONFIG_SECTIONS),
    }
)
@websocket_api.async_response
async def ws_config_get(hass, connection, msg):
    """Get a config section from firmware."""
    client = _get_client(hass, msg["entry_id"])
    if not client:
        connection.send_error(msg["id"], "not_found", "Entry non trovata")
        return
    try:
        data = await client.get_config_section(msg["section"])
    except (AkariConnectionError, AkariAuthError) as err:
        connection.send_error(msg["id"], "connection_error", str(err))
        return
    connection.send_result(msg["id"], data)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "akari_manager/config_update",
        vol.Required("entry_id"): str,
        vol.Required("section"): vol.In(CONFIG_SECTIONS),
        vol.Required("data"): dict,
    }
)
@websocket_api.async_response
async def ws_config_update(hass, connection, msg):
    """Update a config section on firmware."""
    client = _get_client(hass, msg["entry_id"])
    if not client:
        connection.send_error(msg["id"], "not_found", "Entry non trovata")
        return
    try:
        result = await client.update_config_section(
            msg["section"], msg["data"]
        )
    except (AkariConnectionError, AkariAuthError) as err:
        connection.send_error(msg["id"], "connection_error", str(err))
        return
    connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "akari_manager/restart",
        vol.Required("entry_id"): str,
    }
)
@websocket_api.async_response
async def ws_restart(hass, connection, msg):
    """Restart firmware service."""
    client = _get_client(hass, msg["entry_id"])
    if not client:
        connection.send_error(msg["id"], "not_found", "Entry non trovata")
        return
    try:
        result = await client.restart()
    except (AkariConnectionError, AkariAuthError) as err:
        connection.send_error(msg["id"], "connection_error", str(err))
        return
    connection.send_result(msg["id"], result)
