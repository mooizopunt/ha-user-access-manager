# Home Assistant User Access Manager

Custom integration voor Home Assistant om per gebruiker eenvoudig te kiezen welke ruimtes, apparaten en entiteiten zichtbaar zijn in een gegenereerd dashboard.

> Let op: dit is dashboard-/UI-afscherming. Home Assistant heeft op dit moment geen echte RBAC waarbij entiteitstoegang technisch wordt afgedwongen per gebruiker.

## Functies

- Gebruikers automatisch ophalen uit Home Assistant
- Ruimtes automatisch ophalen
- Apparaten automatisch ophalen
- Entiteiten automatisch ophalen
- Zoekfunctie
- Alles selecteren voor zichtbare entiteiten
- Snelknoppen voor:
  - verlichting
  - klimaat
  - media players
  - schakelaars
- Opslaan per gebruiker
- Dashboard YAML genereren naar `/config/user_access_dashboard.yaml`

## Installatie handmatig

Kopieer de map:

```text
custom_components/user_access_manager
```

naar:

```text
/homeassistant/config/custom_components/user_access_manager
```

Herstart Home Assistant.

Ga daarna naar:

```text
Instellingen → Apparaten & diensten → Integratie toevoegen → User Access Manager
```

Na toevoegen verschijnt links in de zijbalk:

```text
User Access
```

## Installatie via HACS custom repository

1. Zet deze repository op GitHub, bijvoorbeeld:
   `https://github.com/mooizopunt/ha-user-access-manager`
2. Open HACS.
3. Ga naar Integrations.
4. Kies rechtsboven de drie puntjes.
5. Kies Custom repositories.
6. Voeg je GitHub URL toe.
7. Category: Integration.
8. Zoek daarna op `User Access Manager`.

## Dashboard gebruiken

Klik in het paneel op **Dashboard YAML genereren**.

Daarna wordt dit bestand gemaakt:

```text
/homeassistant/config/user_access_dashboard.yaml
```

Voeg in `configuration.yaml` bijvoorbeeld toe:

```yaml
lovelace:
  mode: yaml
  dashboards:
    user-access:
      mode: yaml
      title: User Access
      icon: mdi:account-lock-outline
      show_in_sidebar: true
      filename: user_access_dashboard.yaml
```

Herstart Home Assistant of herlaad Lovelace.

## Status

Eerste GitHub/HACS-startversie. Verwacht nog geen perfecte productie-integratie. Gebruik bij voorkeur eerst op een testinstallatie.
