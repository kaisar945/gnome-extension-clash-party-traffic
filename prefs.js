/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
/* global imports */
const { Gtk, Gio } = imports.gi
const ExtensionUtils = imports.misc.extensionUtils

// GNOME Shell 42 calls these entry points by name.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function init() {
  // Settings are opened when the preferences widget is created.
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function buildPrefsWidget() {
  const settings = ExtensionUtils.getSettings()
  const grid = new Gtk.Grid({
    column_spacing: 18,
    row_spacing: 12,
    margin_top: 18,
    margin_bottom: 18,
    margin_start: 18,
    margin_end: 18
  })
  const region = new Gtk.ComboBoxText()
  region.append('left', '左侧')
  region.append('center', '中间')
  region.append('right', '右侧')
  settings.bind('region', region, 'active-id', Gio.SettingsBindFlags.DEFAULT)
  const position = Gtk.SpinButton.new_with_range(0, 100, 1)
  position.set_value(settings.get_int('position'))
  position.connect('value-changed', () => settings.set_int('position', position.get_value_as_int()))
  grid.attach(new Gtk.Label({ label: '顶栏区域', xalign: 0 }), 0, 0, 1, 1)
  grid.attach(region, 1, 0, 1, 1)
  grid.attach(new Gtk.Label({ label: '区域内顺序（0 为首位）', xalign: 0 }), 0, 1, 1, 1)
  grid.attach(position, 1, 1, 1, 1)
  return grid
}
