/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js'
import { createPreferencesPage } from '../shared/preferences.js'

export default class TrafficPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    window.add(
      createPreferencesPage({
        settings: this.getSettings()
      })
    )
  }
}
