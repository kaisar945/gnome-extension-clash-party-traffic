/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
import Clutter from 'gi://Clutter'
import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import St from 'gi://St'
import * as Main from 'resource:///org/gnome/shell/ui/main.js'
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js'
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js'
import { createTrafficMonitor } from './traffic.js'

function formatRate(bytes) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let unit = 0
  while (bytes >= 1024 && unit < units.length - 1) {
    bytes /= 1024
    unit++
  }
  return `${bytes.toFixed(2)} ${units[unit]}/s`
}

function iconFromExtension(path, name) {
  return Gio.FileIcon.new(Gio.File.new_for_path(GLib.build_filenamev([path, 'icons', name])))
}

export class TrafficIndicator {
  constructor({ uuid, settings, path }) {
    this.uuid = uuid
    this.settings = settings
    this.path = path
  }

  enable() {
    this.placeIndicator()
    this.settingsChanged = this.settings.connect('changed', () => {
      this.syncControls()
      this.moveIndicator()
    })
    this.monitor = createTrafficMonitor({
      update: (rates) => {
        if (rates) {
          this.uploadLabel.text = formatRate(rates[0])
          this.downloadLabel.text = formatRate(rates[1])
          this.button.show()
        } else {
          this.button.hide()
        }
      }
    })
    this.monitor.start()
    // Other panel clients can reorder existing children without adding or removing one.
    this.positionCheck = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
      this.moveIndicator()
      return GLib.SOURCE_CONTINUE
    })
  }

  disable() {
    if (this.menuReopenId) {
      GLib.source_remove(this.menuReopenId)
      this.menuReopenId = 0
    }
    if (this.positionCheck) {
      GLib.source_remove(this.positionCheck)
      this.positionCheck = 0
    }
    if (this.settingsChanged) {
      this.settings?.disconnect(this.settingsChanged)
      this.settingsChanged = 0
    }
    this.settings = null
    this.monitor?.stop()
    this.monitor = null
    this.uploadIcon?.destroy()
    this.uploadLabel?.destroy()
    this.downloadIcon?.destroy()
    this.downloadLabel?.destroy()
    this.display?.destroy()
    this.positionLabel?.destroy()
    this.button?.destroy()
    this.regionButtons?.clear()
    this.minus = null
    this.plus = null
    this.positionLabel = null
    this.button = null
    this.display = null
    this.uploadIcon = null
    this.uploadLabel = null
    this.downloadIcon = null
    this.downloadLabel = null
    this.regionButtons = null
    this.uuid = null
    this.path = null
  }

  placeIndicator() {
    this.button = new PanelMenu.Button(0.5, 'Clash Party Traffic')
    this.display = new St.BoxLayout({
      style_class: 'panel-status-indicators-box',
      y_align: Clutter.ActorAlign.CENTER
    })
    this.uploadIcon = new St.Icon({
      gicon: iconFromExtension(this.path, 'traffic-upload-symbolic.svg'),
      fallback_icon_name: 'network-transmit-symbolic',
      style_class: 'system-status-icon',
      accessible_name: 'Upload'
    })
    this.uploadLabel = new St.Label({ y_align: Clutter.ActorAlign.CENTER })
    this.downloadIcon = new St.Icon({
      gicon: iconFromExtension(this.path, 'traffic-download-symbolic.svg'),
      fallback_icon_name: 'network-receive-symbolic',
      style_class: 'system-status-icon',
      accessible_name: 'Download'
    })
    this.downloadLabel = new St.Label({ y_align: Clutter.ActorAlign.CENTER })
    this.display.add_child(this.uploadIcon)
    this.display.add_child(this.uploadLabel)
    this.display.add_child(this.downloadIcon)
    this.display.add_child(this.downloadLabel)
    this.button.add_child(this.display)
    this.regionButtons = new Map()
    const regions = this.addRow('Panel Region')
    for (const [region, name] of [
      ['left', 'Left'],
      ['center', 'Center'],
      ['right', 'Right']
    ]) {
      const button = this.addButton(regions, `format-justify-${region}`, name, () =>
        this.settings.set_string('region', region)
      )
      this.regionButtons.set(region, button)
    }
    const order = this.addRow('Position in Region')
    this.minus = this.addButton(order, 'list-remove', 'Decrease Position', () =>
      this.stepPosition(-1)
    )
    this.positionLabel = new St.Label({ y_align: Clutter.ActorAlign.CENTER })
    order.add_child(this.positionLabel)
    this.plus = this.addButton(order, 'list-add', 'Increase Position', () => this.stepPosition(1))
    this.syncControls()
    Main.panel.addToStatusArea(
      this.uuid,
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
      if (actor.get_parent() !== box) box.insert_child_at_index(actor, index)
    }
    if (wasOpen) this.reopenMenuAfterMove(menu)
  }

  reopenMenuAfterMove(menu) {
    if (this.menuReopenId) {
      GLib.source_remove(this.menuReopenId)
      this.menuReopenId = 0
    }

    menu.close(false)
    this.button.container.get_parent()?.queue_relayout()
    this.menuReopenId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
      this.menuReopenId = 0
      if (!this.button || !this.button.mapped) return GLib.SOURCE_REMOVE
      this.button.container.get_parent()?.queue_relayout()
      menu.open(false)
      menu.actor.queue_relayout()
      return GLib.SOURCE_REMOVE
    })
  }
}
