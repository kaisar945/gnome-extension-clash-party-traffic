/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
/* global imports */
const { Gio, GLib } = imports.gi
const ByteArray = imports.byteArray
const priority = GLib.PRIORITY_DEFAULT

function operation(object, method, finish, ...args) {
  return new Promise((resolve, reject) => {
    object[method](...args, (source, result) => {
      try {
        resolve(source[finish](result))
      } catch (error) {
        reject(error)
      }
    })
  })
}

async function socketPaths(directory, cancel) {
  const uid = new Gio.Credentials().get_unix_user()
  const pattern = new RegExp(`^mihomo-party-${uid}-[0-9]+\\.sock$`)
  const entries = await operation(
    Gio.File.new_for_path(directory),
    'enumerate_children_async',
    'enumerate_children_finish',
    'standard::name,unix::mode,unix::uid,time::modified',
    Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS,
    priority,
    cancel
  )
  const sockets = []
  try {
    while (true) {
      const batch = await operation(
        entries,
        'next_files_async',
        'next_files_finish',
        64,
        priority,
        cancel
      )
      if (!batch.length) break
      for (const info of batch) {
        if (
          pattern.test(info.get_name()) &&
          (info.get_attribute_uint32('unix::mode') & 0o170000) === 0o140000 &&
          [0, uid].includes(info.get_attribute_uint32('unix::uid'))
        )
          sockets.push(info)
      }
    }
  } finally {
    await operation(entries, 'close_async', 'close_finish', priority, null)
  }
  sockets.sort(
    (a, b) => b.get_attribute_uint64('time::modified') - a.get_attribute_uint64('time::modified')
  )
  return sockets.map((info) => GLib.build_filenamev([directory, info.get_name()]))
}

async function stream(path, cancel, update) {
  const socket = await operation(
    new Gio.SocketClient({ timeout: 5 }),
    'connect_async',
    'connect_finish',
    Gio.UnixSocketAddress.new(path),
    cancel
  )
  try {
    // HTTP/1.0 streams the JSON body until EOF without chunk framing.
    const request = ByteArray.fromString(
      'GET /traffic HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\n\r\n'
    )
    await operation(
      socket.get_output_stream(),
      'write_all_async',
      'write_all_finish',
      request,
      priority,
      cancel
    )
    const input = new Gio.DataInputStream({ base_stream: socket.get_input_stream() })
    const line = async () =>
      (await operation(input, 'read_line_async', 'read_line_finish_utf8', priority, cancel))[0]
    if (!/^HTTP\/1\.[01] 200\b/.test(await line())) return
    let header
    do {
      header = await line()
      if (header === null) return
    } while (header.trim())
    while (!cancel.is_cancelled()) {
      const body = await line()
      if (body === null || cancel.is_cancelled()) return
      const { up, down } = JSON.parse(body)
      if (![up, down].every((rate) => Number.isFinite(rate) && rate >= 0)) return
      update([up, down])
    }
  } finally {
    await operation(socket, 'close_async', 'close_finish', priority, null)
  }
}

// Exported for GNOME Shell's legacy module loader.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
var TrafficMonitor = class TrafficMonitor {
  constructor(update, directory = '/tmp') {
    this.update = update
    this.directory = directory
    this.cancel = new Gio.Cancellable()
    this.retry = 0
  }

  async start() {
    try {
      for (const path of await socketPaths(this.directory, this.cancel)) {
        if (this.cancel.is_cancelled()) return
        try {
          await stream(path, this.cancel, this.update)
        } catch {
          // Stale sockets and core restarts are expected. Try the next instance.
        }
        if (!this.cancel.is_cancelled()) this.update(null)
      }
    } catch (error) {
      if (!this.cancel.is_cancelled()) console.warn(`Clash Party Traffic: ${error.message}`)
    }
    if (this.cancel.is_cancelled()) return
    this.retry = GLib.timeout_add_seconds(priority, 2, () => {
      this.retry = 0
      this.start()
      return GLib.SOURCE_REMOVE
    })
  }

  stop() {
    this.cancel.cancel()
    if (this.retry) GLib.source_remove(this.retry)
    this.retry = 0
  }
}
