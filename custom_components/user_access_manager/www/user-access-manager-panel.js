class UserAccessManagerPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.data = null;
    this.profiles = { profiles: {} };
    this.selectedUser = null;
    this.search = "";
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.loaded) this.load();
  }

  async load() {
    this.loaded = true;
    const [data, profiles] = await Promise.all([
      this._hass.callApi("GET", "user_access_manager/data"),
      this._hass.callApi("GET", "user_access_manager/profiles"),
    ]);
    this.data = data;
    this.profiles = profiles || { profiles: {} };
    this.selectedUser = data.users?.[0]?.id || null;
    this.render();
  }

  currentProfile() {
    if (!this.selectedUser) return { areas: [], devices: [], entities: [] };
    return this.profiles.profiles[this.selectedUser] || { areas: [], devices: [], entities: [] };
  }

  toggle(type, id) {
    const p = this.currentProfile();
    const arr = new Set(p[type] || []);
    arr.has(id) ? arr.delete(id) : arr.add(id);
    p[type] = [...arr];
    this.profiles.profiles[this.selectedUser] = p;
    this.render();
  }

  selectDomain(domain) {
    const p = this.currentProfile();
    const existing = new Set(p.entities || []);
    this.data.entities.filter(e => e.domain === domain && !e.disabled && !e.hidden).forEach(e => existing.add(e.id));
    p.entities = [...existing];
    this.profiles.profiles[this.selectedUser] = p;
    this.render();
  }

  selectAllVisibleEntities() {
    const p = this.currentProfile();
    const existing = new Set(p.entities || []);
    this.filteredEntities().forEach(e => existing.add(e.id));
    p.entities = [...existing];
    this.profiles.profiles[this.selectedUser] = p;
    this.render();
  }

  clearProfile() {
    this.profiles.profiles[this.selectedUser] = { areas: [], devices: [], entities: [] };
    this.render();
  }

  async save() {
    const p = this.currentProfile();
    await this._hass.callApi("POST", "user_access_manager/profiles", { user_id: this.selectedUser, ...p });
    alert("Opgeslagen");
  }

  async generateDashboard() {
    const res = await this._hass.callApi("POST", "user_access_manager/dashboard", {});
    alert("Dashboard YAML gemaakt: " + res.path);
  }

  filteredEntities() {
    const q = this.search.toLowerCase();
    return this.data.entities.filter(e => !q || e.id.toLowerCase().includes(q) || (e.name || "").toLowerCase().includes(q) || (e.area_name || "").toLowerCase().includes(q));
  }

  render() {
    if (!this.data) {
      this.shadowRoot.innerHTML = `<ha-card><div class="pad">Laden...</div></ha-card>`;
      return;
    }
    const p = this.currentProfile();
    const checked = (type, id) => (p[type] || []).includes(id) ? "checked" : "";
    const entities = this.filteredEntities().slice(0, 500);
    this.shadowRoot.innerHTML = `
      <style>
        .wrap{padding:16px;max-width:1200px;margin:0 auto;font-family:var(--primary-font-family)}
        .grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px}.pad{padding:16px}
        ha-card{display:block}.row{display:flex;gap:8px;align-items:center;margin:6px 0}.name{flex:1}.muted{color:var(--secondary-text-color);font-size:12px}
        input,select{padding:8px;border:1px solid var(--divider-color);border-radius:6px;background:var(--card-background-color);color:var(--primary-text-color)}
        button{padding:8px 10px;border-radius:6px;border:1px solid var(--divider-color);background:var(--primary-color);color:var(--text-primary-color);cursor:pointer}
        .ghost{background:var(--card-background-color);color:var(--primary-text-color)}
        .toolbar{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
        @media(max-width:900px){.grid{grid-template-columns:1fr}}
      </style>
      <div class="wrap">
        <h1>User Access Manager</h1>
        <p class="muted">Beheert dashboard-zichtbaarheid per gebruiker. Dit is geen echte HA RBAC-beveiliging.</p>
        <div class="toolbar">
          <select id="user">${this.data.users.map(u => `<option value="${u.id}" ${u.id===this.selectedUser?'selected':''}>${u.name}${u.is_admin?' (admin)':''}</option>`).join("")}</select>
          <input id="search" placeholder="Zoeken..." value="${this.search}">
          <button id="save">Opslaan</button>
          <button id="dash">Dashboard YAML genereren</button>
          <button class="ghost" id="clear">Leegmaken</button>
        </div>
        <div class="toolbar">
          <button class="ghost" id="allvisible">Alle zichtbare entiteiten</button>
          <button class="ghost" id="lights">Alleen verlichting</button>
          <button class="ghost" id="climate">Alleen klimaat</button>
          <button class="ghost" id="media">Alleen media</button>
          <button class="ghost" id="switches">Alleen schakelaars</button>
        </div>
        <div class="grid">
          <ha-card><div class="pad"><h2>Ruimtes</h2>${this.data.areas.map(a => `<label class="row"><input type="checkbox" data-type="areas" data-id="${a.id}" ${checked('areas',a.id)}><span class="name">${a.name}</span></label>`).join("")}</div></ha-card>
          <ha-card><div class="pad"><h2>Apparaten</h2>${this.data.devices.slice(0,500).map(d => `<label class="row"><input type="checkbox" data-type="devices" data-id="${d.id}" ${checked('devices',d.id)}><span class="name">${d.name}<br><span class="muted">${d.area_name || ''}</span></span></label>`).join("")}</div></ha-card>
          <ha-card><div class="pad"><h2>Entiteiten (${entities.length})</h2>${entities.map(e => `<label class="row"><input type="checkbox" data-type="entities" data-id="${e.id}" ${checked('entities',e.id)}><span class="name">${e.name || e.id}<br><span class="muted">${e.id} · ${e.area_name || ''}</span></span></label>`).join("")}</div></ha-card>
        </div>
      </div>`;
    this.shadowRoot.querySelector("#user").addEventListener("change", ev => { this.selectedUser = ev.target.value; this.render(); });
    this.shadowRoot.querySelector("#search").addEventListener("input", ev => { this.search = ev.target.value; this.render(); });
    this.shadowRoot.querySelector("#save").addEventListener("click", () => this.save());
    this.shadowRoot.querySelector("#dash").addEventListener("click", () => this.generateDashboard());
    this.shadowRoot.querySelector("#clear").addEventListener("click", () => this.clearProfile());
    this.shadowRoot.querySelector("#allvisible").addEventListener("click", () => this.selectAllVisibleEntities());
    this.shadowRoot.querySelector("#lights").addEventListener("click", () => this.selectDomain("light"));
    this.shadowRoot.querySelector("#climate").addEventListener("click", () => this.selectDomain("climate"));
    this.shadowRoot.querySelector("#media").addEventListener("click", () => this.selectDomain("media_player"));
    this.shadowRoot.querySelector("#switches").addEventListener("click", () => this.selectDomain("switch"));
    this.shadowRoot.querySelectorAll("input[type=checkbox][data-type]").forEach(el => el.addEventListener("change", ev => this.toggle(ev.target.dataset.type, ev.target.dataset.id)));
  }
}
customElements.define("user-access-manager-panel", UserAccessManagerPanel);
