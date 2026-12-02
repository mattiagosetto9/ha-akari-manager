from __future__ import annotations

import asyncio
import json
from collections.abc import Mapping
from typing import Any
from urllib.parse import urlparse

import voluptuous as vol
from homeassistant.components import mqtt
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_HOST, CONF_PORT
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.selector import (
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

from .api_client import AkariApiClient, AkariAuthError, AkariError
from .const import (
    CONF_API_KEY,
    CONF_API_URL,
    CONF_DEVICE_ID,
    DOMAIN,
    MQTT_DISCOVERY_TIMEOUT,
    MQTT_DISCOVERY_TOPIC,
)

DEFAULT_PORT = 8080
METHOD_MQTT = "mqtt"
METHOD_MANUAL = "manual"

TEXT = TextSelector(TextSelectorConfig(type=TextSelectorType.TEXT))
PASSWORD = TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD))


def _api_url(host: str, port: int) -> str:
    return f"http://{host}:{port}"


async def _probe(hass: HomeAssistant, api_url: str, api_key: str) -> tuple[dict | None, str | None]:
    client = AkariApiClient(api_url, api_key, async_get_clientsession(hass))
    try:
        return await client.get_status(), None
    except AkariAuthError:
        return None, "invalid_auth"
    except AkariError:
        return None, "cannot_connect"


def _connection_schema(host: str | None, port: int, api_key: str) -> vol.Schema:
    host_key = vol.Required(CONF_HOST, default=host) if host is not None else vol.Required(CONF_HOST)
    return vol.Schema({
        host_key: TEXT,
        vol.Optional(CONF_PORT, default=port): int,
        vol.Optional(CONF_API_KEY, default=api_key): PASSWORD,
    })


class AkariManagerConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    def __init__(self) -> None:
        self._discovered: dict[str, dict] = {}
        self._pending: dict[str, Any] = {}

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            if user_input.get("method") == METHOD_MQTT:
                return await self.async_step_mqtt_discovery()
            return await self.async_step_manual()
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({
                vol.Required("method", default=METHOD_MQTT): SelectSelector(SelectSelectorConfig(
                    options=[METHOD_MQTT, METHOD_MANUAL], mode=SelectSelectorMode.LIST, translation_key="method",
                )),
            }),
        )

    async def async_step_mqtt_discovery(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            device_id = user_input["device_id"]
            info = self._discovered[device_id]
            self._pending = {CONF_DEVICE_ID: device_id, CONF_HOST: info["host"], CONF_PORT: info["port"]}
            return await self.async_step_confirm()

        configured = {entry.data.get(CONF_DEVICE_ID) for entry in self.hass.config_entries.async_entries(DOMAIN)}
        found = {k: v for k, v in (await self._listen_for_devices()).items() if k not in configured}
        if not found:
            return await self.async_step_manual(errors={"base": "mqtt_no_devices_found"})

        self._discovered = found
        options = [{"value": device_id, "label": f"{info['name']} ({info['host']}:{info['port']})"}
                   for device_id, info in found.items()]
        return self.async_show_form(
            step_id="mqtt_discovery",
            data_schema=vol.Schema({
                vol.Required("device_id"): SelectSelector(SelectSelectorConfig(options=options,
                                                                               mode=SelectSelectorMode.LIST)),
            }),
        )

    async def _listen_for_devices(self) -> dict[str, dict]:
        found: dict[str, dict] = {}

        @callback
        def on_message(msg: Any) -> None:
            try:
                payload = json.loads(msg.payload)
                device_id = msg.topic.split("/")[1]
                if payload.get("host"):
                    found[device_id] = {"host": payload["host"], "port": int(payload.get("port", DEFAULT_PORT)),
                                        "name": payload.get("name") or device_id}
            except (json.JSONDecodeError, IndexError, AttributeError, ValueError):
                pass

        unsubscribe = await mqtt.async_subscribe(self.hass, MQTT_DISCOVERY_TOPIC, on_message)
        try:
            await asyncio.sleep(MQTT_DISCOVERY_TIMEOUT)
        finally:
            unsubscribe()
        return found

    async def async_step_manual(self, user_input: dict[str, Any] | None = None,
                                errors: dict[str, str] | None = None) -> ConfigFlowResult:
        errors = errors or {}
        if user_input is not None:
            host = user_input[CONF_HOST].strip()
            port = int(user_input.get(CONF_PORT, DEFAULT_PORT))
            api_key = user_input.get(CONF_API_KEY, "").strip()
            api_url = _api_url(host, port)
            status, error = await _probe(self.hass, api_url, api_key)
            if error:
                errors["base"] = error
            else:
                device_id = status.get("id") or host
                await self.async_set_unique_id(device_id)
                self._abort_if_unique_id_configured()
                self._pending = {CONF_DEVICE_ID: device_id, CONF_HOST: host, CONF_PORT: port,
                                 CONF_API_KEY: api_key, CONF_API_URL: api_url}
                return await self.async_step_confirm()
        return self.async_show_form(step_id="manual", data_schema=_connection_schema(None, DEFAULT_PORT, ""),
                                    errors=errors)

    async def async_step_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        host = self._pending.get(CONF_HOST, "")
        port = self._pending.get(CONF_PORT, DEFAULT_PORT)
        api_key = self._pending.get(CONF_API_KEY, "")
        device_id = self._pending.get(CONF_DEVICE_ID, "")
        if user_input is not None:
            api_key = user_input.get(CONF_API_KEY, api_key).strip()
            api_url = _api_url(host, port)
            status, error = await _probe(self.hass, api_url, api_key)
            if error:
                errors["base"] = error
            else:
                resolved_id = status.get("id") or device_id
                await self.async_set_unique_id(resolved_id)
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=status.get("name") or resolved_id,
                    data={CONF_DEVICE_ID: resolved_id, CONF_API_URL: api_url, CONF_API_KEY: api_key},
                )
        return self.async_show_form(
            step_id="confirm",
            description_placeholders={"host": host, "port": str(port), "device_id": device_id},
            data_schema=vol.Schema({vol.Optional(CONF_API_KEY, default=api_key): PASSWORD}),
            errors=errors,
        )

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        entry = self._get_reauth_entry()
        if user_input is not None:
            api_key = user_input.get(CONF_API_KEY, "").strip()
            _, error = await _probe(self.hass, entry.data[CONF_API_URL], api_key)
            if error:
                errors["base"] = error
            else:
                return self.async_update_reload_and_abort(entry, data_updates={CONF_API_KEY: api_key})
        return self.async_show_form(
            step_id="reauth_confirm",
            description_placeholders={"name": entry.title},
            data_schema=vol.Schema({vol.Required(CONF_API_KEY): PASSWORD}),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> AkariOptionsFlow:
        return AkariOptionsFlow(config_entry)


class AkariOptionsFlow(OptionsFlow):
    def __init__(self, config_entry: ConfigEntry) -> None:
        self._entry = config_entry

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        current_key: str = self._entry.data.get(CONF_API_KEY, "")
        current_host, current_port = _host_and_port(self._entry.data.get(CONF_API_URL, ""))
        if user_input is not None:
            new_url = _api_url(user_input.get(CONF_HOST, current_host).strip(),
                               int(user_input.get(CONF_PORT, current_port)))
            new_key = user_input.get(CONF_API_KEY, current_key).strip()
            status, error = await _probe(self.hass, new_url, new_key)
            device_id = self._entry.data.get(CONF_DEVICE_ID)
            if error:
                errors["base"] = error
            elif status.get("id") and device_id and status["id"] != device_id:
                errors["base"] = "different_device"
            else:
                self.hass.config_entries.async_update_entry(
                    self._entry, data={**self._entry.data, CONF_API_URL: new_url, CONF_API_KEY: new_key},
                )
                self.hass.config_entries.async_schedule_reload(self._entry.entry_id)
                return self.async_create_entry(title="", data={})
        return self.async_show_form(step_id="init",
                                    data_schema=_connection_schema(current_host, current_port, current_key),
                                    errors=errors)


def _host_and_port(api_url: str) -> tuple[str, int]:
    parsed = urlparse(api_url)
    try:
        port = parsed.port or DEFAULT_PORT
    except ValueError:
        port = DEFAULT_PORT
    return parsed.hostname or "", port
