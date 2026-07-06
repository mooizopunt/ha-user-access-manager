from __future__ import annotations

import json
import logging
from pathlib import Path

from homeassistant.components import frontend
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.helpers.storage import Store
from homeassistant.components.http import HomeAssistantView

from .const import DOMAIN, PANEL_ICON, PANEL_TITLE, PANEL_URL, STORAGE_KEY, STORAGE_VERSION

_LOGGER = logging.getLogger(__name__)

async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
    hass.data.setdefault(DOMAIN, {})["store"] = store

    frontend.async_register_built_in_panel(
        hass,
        component_name="custom",
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        frontend_url_path=PANEL_URL.strip("/"),
        require_admin=True,
        config={
            "_panel_custom": {
                "name": "user-access-manager-panel",
                "js_url": f"/local/user_access_manager/user-access-manager-panel.js",
                "embed_iframe": False,
            }
        },
    )

    www_src = Path(__file__).parent / "www" / "user-access-manager-panel.js"
    www_dst_dir = Path(hass.config.path("www/user_access_manager"))
    www_dst = www_dst_dir / "user-access-manager-panel.js"
    try:
        await hass.async_add_executor_job(www_dst_dir.mkdir, True, True)
        await hass.async_add_executor_job(www_dst.write_text, www_src.read_text(encoding="utf-8"), "utf-8")
    except Exception as exc:
        _LOGGER.warning("Could not copy frontend panel file: %s", exc)

    hass.http.register_view(UserAccessDataView(hass))
    hass.http.register_view(UserAccessProfileView(hass, store))
    hass.http.register_view(UserAccessDashboardView(hass, store))
    return True

async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    hass.data.get(DOMAIN, {}).pop("store", None)
    return True


def _area_name(area_reg, area_id):
    area = area_reg.async_get_area(area_id) if area_id else None
    return area.name if area else "Geen ruimte"


class UserAccessDataView(HomeAssistantView):
    url = "/api/user_access_manager/data"
    name = "api:user_access_manager:data"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def get(self, request):
        user = request.get("hass_user")
        if not user or not user.is_admin:
            return self.json({"error": "admin_required"}, status_code=403)

        area_reg = ar.async_get(self.hass)
        device_reg = dr.async_get(self.hass)
        entity_reg = er.async_get(self.hass)

        users = []
        auth_provider = self.hass.auth
        for ha_user in await auth_provider.async_get_users():
            users.append({"id": ha_user.id, "name": ha_user.name or ha_user.id, "is_admin": ha_user.is_admin})

        areas = [{"id": area.id, "name": area.name} for area in area_reg.async_list_areas()]
        devices = []
        for dev in device_reg.devices.values():
            devices.append({
                "id": dev.id,
                "name": dev.name_by_user or dev.name or dev.model or dev.id,
                "area_id": dev.area_id,
                "area_name": _area_name(area_reg, dev.area_id),
                "manufacturer": dev.manufacturer,
                "model": dev.model,
            })

        entities = []
        for ent in entity_reg.entities.values():
            domain = ent.entity_id.split(".", 1)[0]
            area_id = ent.area_id
            if not area_id and ent.device_id:
                dev = device_reg.async_get(ent.device_id)
                area_id = dev.area_id if dev else None
            entities.append({
                "id": ent.entity_id,
                "name": ent.name or ent.original_name or ent.entity_id,
                "domain": domain,
                "area_id": area_id,
                "area_name": _area_name(area_reg, area_id),
                "device_id": ent.device_id,
                "disabled": ent.disabled,
                "hidden": ent.hidden,
            })

        return self.json({"users": users, "areas": areas, "devices": devices, "entities": entities})


class UserAccessProfileView(HomeAssistantView):
    url = "/api/user_access_manager/profiles"
    name = "api:user_access_manager:profiles"
    requires_auth = True

    def __init__(self, hass: HomeAssistant, store: Store) -> None:
        self.hass = hass
        self.store = store

    async def get(self, request):
        user = request.get("hass_user")
        if not user or not user.is_admin:
            return self.json({"error": "admin_required"}, status_code=403)
        data = await self.store.async_load() or {"profiles": {}}
        return self.json(data)

    async def post(self, request):
        user = request.get("hass_user")
        if not user or not user.is_admin:
            return self.json({"error": "admin_required"}, status_code=403)
        body = await request.json()
        current = await self.store.async_load() or {"profiles": {}}
        profile_user_id = body.get("user_id")
        if not profile_user_id:
            return self.json({"error": "missing_user_id"}, status_code=400)
        current.setdefault("profiles", {})[profile_user_id] = {
            "areas": body.get("areas", []),
            "devices": body.get("devices", []),
            "entities": body.get("entities", []),
        }
        await self.store.async_save(current)
        return self.json({"ok": True})


class UserAccessDashboardView(HomeAssistantView):
    url = "/api/user_access_manager/dashboard"
    name = "api:user_access_manager:dashboard"
    requires_auth = True

    def __init__(self, hass: HomeAssistant, store: Store) -> None:
        self.hass = hass
        self.store = store

    async def post(self, request):
        user = request.get("hass_user")
        if not user or not user.is_admin:
            return self.json({"error": "admin_required"}, status_code=403)
        data = await self.store.async_load() or {"profiles": {}}
        dashboard = _build_dashboard(data.get("profiles", {}))
        out = Path(self.hass.config.path("user_access_dashboard.yaml"))
        await self.hass.async_add_executor_job(out.write_text, dashboard, "utf-8")
        return self.json({"ok": True, "path": str(out), "yaml": dashboard})


def _build_dashboard(profiles: dict) -> str:
    lines = ["title: User Access Manager", "views:"]
    for user_id, profile in profiles.items():
        entities = profile.get("entities", [])
        lines += [f"  - title: User {user_id[:8]}", "    path: user-" + user_id[:8], "    cards:"]
        if not entities:
            lines += ["      - type: markdown", "        content: 'Geen entiteiten geselecteerd.'"]
        for entity_id in entities:
            lines += ["      - type: tile", f"        entity: {entity_id}"]
    return "\n".join(lines) + "\n"
