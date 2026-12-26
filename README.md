# Clash Party Traffic

A GNOME Shell extension for GNOME Shell 45 through 50 that shows live upload and download rates reported by a running Clash Party instance. Click the rates to select the panel region and position. The indicator hides when the core disconnects and reconnects automatically.

The extension reads the local Mihomo `/traffic` endpoint through Clash Party’s Unix sockets using GJS and Gio. It supports both direct cores under `/tmp` and the systemd helper sockets under `/run/clash-party/core-<uid>`. It requires no Python runtime or network controller port.

## Build and install

From this directory, run `gnome-extensions pack --force --extra-source=traffic.js --extra-source=LICENSE .`. Install the resulting ZIP with `gnome-extensions install --force <zip-file>`. Log out and back in, then enable Clash Party Traffic in the Extensions app.

Each push builds the extension and checks the ZIP with shexli. Open the [Package extension workflow](https://github.com/kaisar945/gnome-extension-clash-party-traffic/actions/workflows/package.yml), select the run for your commit, and download `clash-party-traffic` under **Artifacts**. Extract the downloaded archive to get the installable `.shell-extension.zip`.

## Releases

Update `version-name` in `metadata.json` (for example, `1.0.1`) and push to `main`. After the package passes its checks, GitHub Actions publishes the ZIP on the [Releases page](https://github.com/kaisar945/gnome-extension-clash-party-traffic/releases) with a matching `v1.0.1` tag. Use a new major.minor.patch version for each release.

## License

GNU General Public License, version 3. See [LICENSE](LICENSE).
