/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
/* global imports */
const { Clutter, GLib, St } = imports.gi
const Main = imports.ui.main
const PanelMenu = imports.ui.panelMenu
const PopupMenu = imports.ui.popupMenu
const ExtensionUtils = imports.misc.extensionUtils
const extension = ExtensionUtils.getCurrentExtension()

function formatRate(bytes) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let unit = 0
  while (bytes >= 1024 && unit < units.length - 1) {
    bytes /= 1024
    unit++
  }
  return `${bytes.toFixed(2)} ${units[unit]}/s`
}

class TrafficIndicator {
  enable() {
    this.settings = ExtensionUtils.getSettings()
    this.placeIndicator()
    this.settingsChanged = this.settings.connect('changed', () => {
      this.syncControls()
      this.moveIndicator()
    })
    this.monitor = new extension.imports.traffic.TrafficMonitor((rates) => {
      if (rates) {
        this.label.text = `↑ ${formatRate(rates[0])}  ↓ ${formatRate(rates[1])}`
        this.button.show()
      } else {
        this.button.hide()
      }
    })
    this.monitor.start()
    // Other panel clients can reorder existing children without adding or removing one.
    this.positionCheck = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
      this.moveIndicator()
      return GLib.SOURCE_CONTINUE
    })
  }

  placeIndicator() {
    this.button = new PanelMenu.Button(0.5, 'Clash Party Traffic')
    this.label = new St.Label({ y_align: Clutter.ActorAlign.CENTER })
    this.button.add_child(this.label)
    this.regionButtons = new Map()
    const regions = this.addRow('顶栏区域')
    for (const [region, name] of [
      ['left', '靠左'],
      ['center', '居中'],
      ['right', '靠右']
    ]) {
      const button = this.addButton(regions, `format-justify-${region}`, name, () =>
        this.settings.set_string('region', region)
      )
      this.regionButtons.set(region, button)
    }
    const order = this.addRow('区域内顺序')
    this.minus = this.addButton(order, 'list-remove', '减少顺序', () => this.stepPosition(-1))
    this.positionLabel = new St.Label({ y_align: Clutter.ActorAlign.CENTER })
    order.add_child(this.positionLabel)
    this.plus = this.addButton(order, 'list-add', '增加顺序', () => this.stepPosition(1))
    this.syncControls()
    Main.panel.addToStatusArea(
      extension.uuid,
      this.button,
      this.settings.get_int('position'),
      this.settings.get_string('region')
    )
    this.button.hide()
  }

  addRow(title) {
    const row = new PopupMenu.PopupBaseMenuItem({ reactive: false, can_focus: false })
    row.add_child(new St.Label({ text: title, x_expand: true, y_align: Clutter.ActorAlign.CENTER }))
    this.button.menu.addMenuItem(row)
    return row
  }

  addButton(row, icon, title, activate) {
    const button = new St.Button({
      style_class: 'button',
      style: 'padding: 4px 7px;',
      accessible_name: title,
      can_focus: true,
      child: new St.Icon({ icon_name: `${icon}-symbolic`, icon_size: 16 })
    })
    button.connect('clicked', activate)
    row.add_child(button)
    return button
  }

  stepPosition(delta) {
    const current = this.settings.get_int('position')
    this.settings.set_int('position', Math.max(0, Math.min(100, current + delta)))
  }

  syncControls() {
    for (const [region, button] of this.regionButtons) {
      button.checked = region === this.settings.get_string('region')
    }
    const position = this.settings.get_int('position')
    this.positionLabel.text = String(position)
    this.minus.reactive = this.minus.can_focus = position > 0
    this.plus.reactive = this.plus.can_focus = position < 100
  }

  moveIndicator() {
    const boxes = {
      left: Main.panel._leftBox,
      center: Main.panel._centerBox,
      right: Main.panel._rightBox
    }
    const box = boxes[this.settings.get_string('region')]
    const actor = this.button.container
    const parent = actor.get_parent()
    const index = Math.min(
      this.settings.get_int('position'),
      box.get_n_children() - (parent === box ? 1 : 0)
    )
    const menu = this.button.menu
    const wasOpen = menu.isOpen
    if (parent === box) {
      if (box.get_child_at_index(index) === actor) return
      box.set_child_at_index(actor, index)
    } else {
      parent?.remove_child(actor)
      box.insert_child_at_index(actor, index)
    }
    if (wasOpen) {
      if (!menu.isOpen) menu.open(false)
      menu.actor.queue_relayout()
    }
  }

  disable() {
    GLib.source_remove(this.positionCheck)
    this.positionCheck = 0
    this.settings.disconnect(this.settingsChanged)
    this.settings = null
    this.monitor.stop()
    this.monitor = null
    this.label.destroy()
    this.positionLabel.destroy()
    this.button.destroy()
    this.regionButtons.clear()
    this.minus = null
    this.plus = null
    this.positionLabel = null
    this.button = null
    this.label = null
  }
}

// GNOME Shell 42 loads this entry point by name.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function init() {
  return new TrafficIndicator()
}
