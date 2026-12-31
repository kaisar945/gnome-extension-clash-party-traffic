# Clash Party Traffic

A GNOME Shell extension that shows live upload and download rates reported by a running Clash Party instance. Click the rates to select the panel region and position. The indicator hides when the core disconnects and reconnects automatically.

The extension reads the local Mihomo `/traffic` endpoint through Clash Party’s Unix sockets using GJS and Gio. It supports both direct cores under `/tmp` and the systemd helper sockets under `/run/clash-party/core-<uid>`. It requires no Python runtime or network controller port.

## Screenshots

Tested on GNOME Shell 45.2:

![Clash Party Traffic in the GNOME 45 top bar with the settings menu open](screenshots/gnome-45-desktop.png)

![Close-up of the Clash Party Traffic top bar indicator and settings menu](screenshots/gnome-45-panel-menu.png)

## Compatibility

One source tree builds two artifacts with different entrypoints:

| Artifact                                                             | Entrypoint              | Supported GNOME Shell  |
| -------------------------------------------------------------------- | ----------------------- | ---------------------- |
| `clash-party-traffic@kaisar945.github.io-legacy.shell-extension.zip` | Legacy (`imports.*`)    | 42, 43, 44             |
| `clash-party-traffic@kaisar945.github.io.shell-extension.zip`        | ESM (`resource:///...`) | 45, 46, 47, 48, 49, 50 |

Each artifact's `metadata.json` declares only its compatible `shell-version` values. The legacy artifact also includes `schemas/gschemas.compiled`; the ESM artifact omits it.

Shared logic lives in `src/shared/`. The thin entrypoints in `src/esm/` and `src/legacy/` are bundled by `scripts/build.py`, which writes both ZIPs to `dist/`.

## Build and install

Run `python3 scripts/build.py`. Install the ZIP matching your GNOME Shell version with `gnome-extensions install --force <zip-file>`, then log out and back in and enable Clash Party Traffic in the Extensions app.

Each push builds both ZIPs and checks them with shexli. Open the [Package extension workflow](https://github.com/kaisar945/gnome-extension-clash-party-traffic/actions/workflows/package.yml), select the run for your commit, and download `clash-party-traffic` under **Artifacts**. Extract the downloaded archive to get both installable `.shell-extension.zip` files.

## Releases

Update `version-name` in `metadata.json` (for example, `1.0.1`) and push to `main`. After the packages pass their checks, GitHub Actions publishes both ZIPs on the [Releases page](https://github.com/kaisar945/gnome-extension-clash-party-traffic/releases) with a matching `v1.0.1` tag. Upload the ESM ZIP to extensions.gnome.org; the legacy ZIP is for GNOME Shell 42–44. Use a new major.minor.patch version for each release.

## License

GNU General Public License, version 3. See [LICENSE](LICENSE).
