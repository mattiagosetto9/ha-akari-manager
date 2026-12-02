from __future__ import annotations

import hashlib
import os

from homeassistant.components import panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant

from .const import DOMAIN, PANEL_ELEMENT, PANEL_MODULE, PANEL_URL_PATH
from .websocket_api import async_register_websocket_commands

FRONTEND_DIR = os.path.join(os.path.dirname(__file__), "frontend")
_REGISTERED = f"{DOMAIN}_panel_registered"


def _frontend_version() -> str:
    digest = hashlib.sha256()
    for root, dirs, files in os.walk(FRONTEND_DIR):
        dirs.sort()
        for name in sorted(files):
            path = os.path.join(root, name)
            digest.update(os.path.relpath(path, FRONTEND_DIR).encode())
            with open(path, "rb") as f:
                digest.update(f.read())
    return digest.hexdigest()[:12]


async def async_register_panel(hass: HomeAssistant) -> None:
    if hass.data.get(_REGISTERED):
        return
    hass.data[_REGISTERED] = True

    async_register_websocket_commands(hass)

    version = await hass.async_add_executor_job(_frontend_version)
    base_url = f"/{DOMAIN}_static/{version}"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(base_url, FRONTEND_DIR, cache_headers=True)]
    )
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_ELEMENT,
        frontend_url_path=PANEL_URL_PATH,
        sidebar_title="Akari Manager",
        sidebar_icon="mdi:chip",
        module_url=f"{base_url}/{PANEL_MODULE}",
        require_admin=True,
    )
