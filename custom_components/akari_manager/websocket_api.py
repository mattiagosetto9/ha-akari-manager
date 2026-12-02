from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, callback

from .api_client import AkariApiClient, AkariAuthError, AkariConnectionError, AkariRequestError
from .const import CONFIG_SECTIONS, DOMAIN

Handler = Callable[[AkariApiClient, dict[str, Any]], Awaitable[Any]]


def _device_command(command: str, schema: dict | None = None, admin: bool = False):
    def decorator(handler: Handler):
        async def run(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
            client: AkariApiClient | None = hass.data.get(DOMAIN, {}).get(msg["entry_id"])
            if client is None:
                connection.send_error(msg["id"], "not_found", "Dispositivo non attivo")
                return
            try:
                result = await handler(client, msg)
            except AkariAuthError:
                connection.send_error(msg["id"], "unauthorized", "API key non valida")
            except AkariRequestError as err:
                connection.send_error(msg["id"], "request_error", str(err))
            except AkariConnectionError:
                connection.send_error(msg["id"], "connection_error", "Dispositivo non raggiungibile")
            else:
                connection.send_result(msg["id"], result)

        wrapped = websocket_api.async_response(run)
        if admin:
            wrapped = websocket_api.require_admin(wrapped)
        return websocket_api.websocket_command(
            {vol.Required("type"): command, vol.Required("entry_id"): str, **(schema or {})}
        )(wrapped)

    return decorator


@websocket_api.websocket_command({vol.Required("type"): "akari_manager/devices"})
@callback
def ws_devices(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    devices = [
        {
            "entry_id": entry.entry_id,
            "device_id": entry.data.get("device_id", ""),
            "name": entry.title,
            "online": entry.state == ConfigEntryState.LOADED,
        }
        for entry in hass.config_entries.async_entries(DOMAIN)
    ]
    connection.send_result(msg["id"], {"devices": devices})


@_device_command("akari_manager/overview")
async def ws_overview(client: AkariApiClient, msg: dict) -> dict:
    return await client.get_overview()


@_device_command(
    "akari_manager/config",
    {vol.Optional("sections"): [vol.In(CONFIG_SECTIONS)]},
)
async def ws_config(client: AkariApiClient, msg: dict) -> dict:
    return await client.get_config_sections(msg.get("sections") or CONFIG_SECTIONS)


@_device_command(
    "akari_manager/config_save",
    {vol.Required("sections"): {vol.In(CONFIG_SECTIONS): dict}},
    admin=True,
)
async def ws_config_save(client: AkariApiClient, msg: dict) -> dict:
    saved: list[str] = []
    for section, data in msg["sections"].items():
        try:
            await client.update_config_section(section, data)
        except AkariRequestError as err:
            done = f" (salvate: {', '.join(saved)})" if saved else ""
            raise AkariRequestError(f"{section}: {err}{done}") from err
        saved.append(section)
    return {"saved": saved, "restart_required": bool(saved)}


@_device_command("akari_manager/restart", admin=True)
async def ws_restart(client: AkariApiClient, msg: dict) -> dict:
    return await client.restart()


@callback
def async_register_websocket_commands(hass: HomeAssistant) -> None:
    for command in (ws_devices, ws_overview, ws_config, ws_config_save, ws_restart):
        websocket_api.async_register_command(hass, command)
