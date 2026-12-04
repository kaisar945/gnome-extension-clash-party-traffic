# Clash Party Traffic

A GNOME Shell 42 extension that shows live upload and download rates reported by a running Clash Party instance. Click the rates to select the panel region and position. The indicator hides when the core disconnects and reconnects automatically.

The extension reads the local Mihomo `/traffic` endpoint through Clash Party’s Unix socket using GJS and Gio. It requires no Python runtime or network controller port.

## Build and install

From this directory, run `gnome-extensions pack --force --extra-source=traffic.js --extra-source=LICENSE .`. Install the resulting ZIP with `gnome-extensions install --force <zip-file>`. Log out and back in, then enable Clash Party Traffic in the Extensions app.

Each push builds the extension and checks the ZIP with shexli. Open the [Package extension workflow](https://github.com/kaisar945/gnome-extension-clash-party-traffic/actions/workflows/package.yml), select the run for your commit, and download `clash-party-traffic` under **Artifacts**. Extract the downloaded archive to get the installable `.shell-extension.zip`.

## License

GNU General Public License, version 3. See [LICENSE](LICENSE).
