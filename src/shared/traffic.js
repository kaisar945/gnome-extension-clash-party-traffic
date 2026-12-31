/* eslint-disable @typescript-eslint/explicit-function-return-type -- GNOME Shell loads plain JavaScript directly. */
import Gio from 'gi://Gio'
import GLib from 'gi://GLib'

export function createTrafficMonitor({ update, legacyDirectory = '/tmp' }) {
  const priority = GLib.PRIORITY_DEFAULT
  let cancel = null
  let retry = 0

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

  function isSkippableDirectoryError(error) {
    return [
      Gio.IOErrorEnum.NOT_FOUND,
      Gio.IOErrorEnum.NOT_DIRECTORY,
      Gio.IOErrorEnum.PERMISSION_DENIED
    ].some((code) => error?.matches?.(Gio.IOErrorEnum, code))
  }

  async function directorySocketPaths(directory, pattern, uid, activeCancel) {
    const entries = await operation(
      Gio.File.new_for_path(directory),
      'enumerate_children_async',
      'enumerate_children_finish',
      'standard::name,unix::mode,unix::uid,time::modified',
      Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS,
      priority,
      activeCancel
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
          activeCancel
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
    return sockets.map((info) => ({
      path: GLib.build_filenamev([directory, info.get_name()]),
      modified: info.get_attribute_uint64('time::modified')
    }))
  }

  async function discoverSocketPaths(activeCancel) {
    const uid = new Gio.Credentials().get_unix_user()
    const sources = [
      {
        directory: legacyDirectory,
        pattern: new RegExp(`^mihomo-party-${uid}-[0-9]+\\.sock$`)
      },
      {
        directory: GLib.build_filenamev(['/run/clash-party', `core-${uid}`]),
        pattern: /^mihomo-[0-9a-f]{32}\.sock$/
      }
    ]
    const sockets = []
    for (const { directory, pattern } of sources) {
      try {
        sockets.push(...(await directorySocketPaths(directory, pattern, uid, activeCancel)))
      } catch (error) {
        if (!activeCancel.is_cancelled() && !isSkippableDirectoryError(error)) {
          console.warn(`Clash Party Traffic: ${error.message}`)
        }
      }
    }
    sockets.sort((a, b) => b.modified - a.modified)
    return sockets.map((socket) => socket.path)
  }

  async function stream(path, activeCancel) {
    const socket = await operation(
      new Gio.SocketClient({ timeout: 5 }),
      'connect_async',
      'connect_finish',
      Gio.UnixSocketAddress.new(path),
      activeCancel
    )
    try {
      // HTTP/1.0 streams the JSON body until EOF without chunk framing.
      const request = new TextEncoder().encode(
        'GET /traffic HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\n\r\n'
      )
      await operation(
        socket.get_output_stream(),
        'write_all_async',
        'write_all_finish',
        request,
        priority,
        activeCancel
      )
      const input = new Gio.DataInputStream({ base_stream: socket.get_input_stream() })
      const line = async () =>
        (
          await operation(input, 'read_line_async', 'read_line_finish_utf8', priority, activeCancel)
        )[0]
      if (!/^HTTP\/1\.[01] 200\b/.test(await line())) return
      let header
      do {
        header = await line()
        if (header === null) return
      } while (header.trim())
      while (!activeCancel.is_cancelled()) {
        const body = await line()
        if (body === null || activeCancel.is_cancelled()) return
        const { up, down } = JSON.parse(body)
        if (![up, down].every((rate) => Number.isFinite(rate) && rate >= 0)) return
        update([up, down])
      }
    } finally {
      await operation(socket, 'close_async', 'close_finish', priority, null)
    }
  }

  async function run() {
    const activeCancel = cancel
    if (!activeCancel || activeCancel.is_cancelled()) return
    try {
      for (const path of await discoverSocketPaths(activeCancel)) {
        if (activeCancel.is_cancelled()) return
        try {
          await stream(path, activeCancel)
        } catch {
          // Stale sockets and core restarts are expected. Try the next instance.
        }
        if (!activeCancel.is_cancelled()) update(null)
      }
    } catch (error) {
      if (!activeCancel.is_cancelled()) console.warn(`Clash Party Traffic: ${error.message}`)
    }
    if (activeCancel.is_cancelled()) return
    retry = GLib.timeout_add_seconds(priority, 2, () => {
      retry = 0
      run()
      return GLib.SOURCE_REMOVE
    })
  }

  return {
    start() {
      cancel = new Gio.Cancellable()
      retry = 0
      run()
    },
    stop() {
      cancel?.cancel()
      cancel = null
      if (retry) {
        GLib.source_remove(retry)
        retry = 0
      }
    }
  }
}
