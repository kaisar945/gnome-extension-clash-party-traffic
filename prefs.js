import Adw from 'gi://Adw'
import Gio from 'gi://Gio'
import Gtk from 'gi://Gtk'

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js'

export default class TrafficPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    const settings = this.getSettings()
    const page = new Adw.PreferencesPage()
    const group = new Adw.PreferencesGroup()
    page.add(group)

    const region = new Gtk.ComboBoxText()
    region.append('left', '左侧')
    region.append('center', '中间')
    region.append('right', '右侧')
    settings.bind('region', region, 'active-id', Gio.SettingsBindFlags.DEFAULT)

    const regionRow = new Adw.ActionRow({ title: '顶栏区域' })
    regionRow.add_suffix(region)
    regionRow.activatable_widget = region
    group.add(regionRow)

    const position = Gtk.SpinButton.new_with_range(0, 100, 1)
    position.set_value(settings.get_int('position'))
    position.connect('value-changed', () => {
      settings.set_int('position', position.get_value_as_int())
    })

    const positionRow = new Adw.ActionRow({ title: '区域内顺序（0 为首位）' })
    positionRow.add_suffix(position)
    positionRow.activatable_widget = position
    group.add(positionRow)

    window.add(page)
  }
}
