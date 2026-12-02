from __future__ import annotations

import asyncio
from typing import Any

import aiohttp

from .const import (
    API_ADAPTERS,
    API_CONFIG_SECTION,
    API_DEVICES,
    API_DIAGNOSTICS,
    API_RESTART,
    API_STATUS,
    API_SYSTEM_INFO,
)

REQUEST_TIMEOUT = 10


class AkariError(Exception):
    pass


class AkariConnectionError(AkariError):
    pass


class AkariAuthError(AkariError):
    pass


class AkariRequestError(AkariError):
    pass


class AkariApiClient:
    def __init__(self, api_url: str, api_key: str, session: aiohttp.ClientSession) -> None:
        self._api_url = api_url.rstrip("/")
        self._api_key = api_key
        self._session = session

    @property
    def api_url(self) -> str:
        return self._api_url

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self._api_key:
            headers["X-API-Key"] = self._api_key
        return headers

    async def _request(self, method: str, path: str, json: Any = None) -> Any:
        url = f"{self._api_url}{path}"
        try:
            async with asyncio.timeout(REQUEST_TIMEOUT):
                response = await self._session.request(method, url, headers=self._headers(), json=json)
                body = await response.json(content_type=None)
        except (TimeoutError, aiohttp.ClientError, ValueError) as err:
            raise AkariConnectionError(f"Akari non raggiungibile su {url}: {err}") from err

        if response.status in (401, 403):
            raise AkariAuthError("API key non valida")
        if not response.ok:
            message = body.get("error") if isinstance(body, dict) else None
            raise AkariRequestError(message or f"Risposta inattesa {response.status} da {url}")
        return body

    async def get_status(self) -> dict:
        return await self._request("GET", API_STATUS)

    async def get_system_info(self) -> dict:
        return await self._request("GET", API_SYSTEM_INFO)

    async def get_diagnostics(self) -> dict:
        return await self._request("GET", API_DIAGNOSTICS)

    async def get_adapters(self) -> dict:
        try:
            return await self._request("GET", API_ADAPTERS)
        except AkariRequestError:
            return {"adapters": []}

    async def get_overview(self) -> dict:
        status, system_info, diagnostics, adapters = await asyncio.gather(
            self.get_status(), self.get_system_info(), self.get_diagnostics(), self.get_adapters()
        )
        return {
            "status": status,
            "system_info": system_info,
            "diagnostics": diagnostics,
            "adapters": adapters.get("adapters", []),
        }

    async def get_config_section(self, section: str) -> dict:
        return await self._request("GET", API_CONFIG_SECTION.format(section=section))

    async def get_config_sections(self, sections: list[str]) -> dict[str, dict]:
        results = await asyncio.gather(*(self.get_config_section(s) for s in sections))
        return dict(zip(sections, results, strict=True))

    async def update_config_section(self, section: str, data: dict) -> dict:
        return await self._request("PUT", API_CONFIG_SECTION.format(section=section), json=data)

    async def restart(self) -> dict:
        return await self._request("POST", API_RESTART)

    async def get_devices(self) -> list:
        result = await self._request("GET", API_DEVICES)
        if isinstance(result, list):
            return result
        return result.get("devices", [])
