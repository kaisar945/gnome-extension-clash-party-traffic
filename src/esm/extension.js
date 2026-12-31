/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js'
import { TrafficIndicator } from '../shared/indicator.js'

export default class ClashPartyTrafficExtension extends Extension {
  enable() {
    this.indicator = new TrafficIndicator({
      uuid: this.uuid,
      settings: this.getSettings(),
      path: this.path
    })
    this.indicator.enable()
  }

  disable() {
    this.indicator?.disable()
    this.indicator = null
  }
}
