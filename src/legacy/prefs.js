/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
/* global imports */
import { createPreferencesPage } from '../shared/preferences.js'

const ExtensionUtils = imports.misc.extensionUtils

// GNOME Shell 42 calls init() by name.
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-empty-function
function init() {}

// GNOME Shell 42 calls buildPrefsWidget() by name.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function buildPrefsWidget() {
  return createPreferencesPage({
    settings: ExtensionUtils.getSettings()
  })
}
