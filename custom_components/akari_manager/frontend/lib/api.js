export class AkariApi {
  constructor(hass) {
    this.hass = hass;
  }

  call(type, params = {}) {
    return this.hass.callWS({ type, ...params });
  }

  devices() {
    return this.call("akari_manager/devices").then((r) => r.devices || []);
  }

  overview(entryId) {
    return this.call("akari_manager/overview", { entry_id: entryId });
  }

  config(entryId) {
    return this.call("akari_manager/config", { entry_id: entryId });
  }

  saveConfig(entryId, sections) {
    return this.call("akari_manager/config_save", { entry_id: entryId, sections });
  }

  restart(entryId) {
    return this.call("akari_manager/restart", { entry_id: entryId });
  }
}

export const errorText = (err) => err?.message || err?.code || String(err);
