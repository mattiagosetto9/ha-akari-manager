from __future__ import annotations

import json
import logging
from collections.abc import Awaitable, Callable

import voluptuous as vol
from homeassistant.components.persistent_notification import async_create as pn_create
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.service import async_register_admin_service

from .api_client import AkariApiClient, AkariError
from .const import (
    CONFIG_SECTIONS,
    DOMAIN,
    SERVICE_GET_CONFIG_SECTION,
    SERVICE_GET_DEVICES,
    SERVICE_UPDATE_CONFIG_SECTION,
    SERVICES,
)

_LOGGER = logging.getLogger(__name__)

ENTRY_SCHEMA = {vol.Required("entry_id"): cv.string}
SECTION_SCHEMA = {**ENTRY_SCHEMA, vol.Required("section"): vol.In(CONFIG_SECTIONS)}


def _notify(hass: HomeAssistant, entry_id: str, key: str, title: str, message: str) -> None:
    pn_create(hass, message, title=title, notification_id=f"akari_{entry_id}_{key}")


def _service(hass: HomeAssistant, key: str, run: Callable[[AkariApiClient, ServiceCall], Awaitable[str]]):
    async def handler(call: ServiceCall) -> None:
        entry_id = call.data["entry_id"]
        client = hass.data.get(DOMAIN, {}).get(entry_id)
        if client is None:
            raise ValueError(f"Nessun dispositivo Akari attivo con id '{entry_id}'")
        try:
            message = await run(client, call)
        except AkariError as err:
            _LOGGER.error("%s failed: %s", key, err)
            _notify(hass, entry_id, f"{key}_error", "Akari Manager", f"Errore: {err}")
            return
        _notify(hass, entry_id, key, "Akari Manager", message)

    return handler


async def _get_config_section(client: AkariApiClient, call: ServiceCall) -> str:
    data = await client.get_config_section(call.data["section"])
    return f"**{call.data['section']}**\n```json\n{json.dumps(data, indent=2)}\n```"


async def _update_config_section(client: AkariApiClient, call: ServiceCall) -> str:
    await client.update_config_section(call.data["section"], call.data["data"])
    return f"Sezione '{call.data['section']}' salvata. Riavvia akari per applicarla."


async def _get_devices(client: AkariApiClient, call: ServiceCall) -> str:
    devices = await client.get_devices()
    return f"```json\n{json.dumps(devices, indent=2)}\n```"


@callback
def async_register_services(hass: HomeAssistant) -> None:
    if hass.services.has_service(DOMAIN, SERVICE_GET_CONFIG_SECTION):
        return
    hass.services.async_register(
        DOMAIN, SERVICE_GET_CONFIG_SECTION,
        _service(hass, SERVICE_GET_CONFIG_SECTION, _get_config_section),
        schema=vol.Schema(SECTION_SCHEMA),
    )
    async_register_admin_service(
        hass, DOMAIN, SERVICE_UPDATE_CONFIG_SECTION,
        _service(hass, SERVICE_UPDATE_CONFIG_SECTION, _update_config_section),
        schema=vol.Schema({**SECTION_SCHEMA, vol.Required("data"): dict}),
    )
    hass.services.async_register(
        DOMAIN, SERVICE_GET_DEVICES,
        _service(hass, SERVICE_GET_DEVICES, _get_devices),
        schema=vol.Schema(ENTRY_SCHEMA),
    )


@callback
def async_unregister_services(hass: HomeAssistant) -> None:
    for service in SERVICES:
        hass.services.async_remove(DOMAIN, service)
