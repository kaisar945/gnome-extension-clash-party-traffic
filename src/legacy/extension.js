/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
/* global imports */
import { TrafficIndicator } from '../shared/indicator.js'

const ExtensionUtils = imports.misc.extensionUtils
const extension = ExtensionUtils.getCurrentExtension()

// GNOME Shell 42 calls init() by name.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function init() {
  let indicator = null

  return {
    enable() {
      indicator = new TrafficIndicator({
        uuid: extension.uuid,
        settings: ExtensionUtils.getSettings(),
        path: extension.path
      })
      indicator.enable()
    },

    disable() {
      indicator?.disable()
      indicator = null
    }
  }
}
