import Foundation
import Network

/// Serves the web app's own files (the app bundle's www folder) to the web view over http://localhost.
///
/// A web view only gives a page the camera and IndexedDB on a secure origin, and http://localhost counts as one. A custom
/// URL scheme or a file URL does not. The server listens on the loopback interface only, so nothing else on the network can
/// reach it, and it serves nothing outside the www folder. The port is fixed because localStorage and IndexedDB belong to
/// the origin, port included: a different port on the next launch would show an empty app.
final class LocalServer {
    static let host = "localhost"
    static let port: UInt16 = 47651
    static var origin: String { "http://\(host):\(port)" }

    private let root: URL
    private let queue = DispatchQueue(label: "com.batteryfitness.localserver")
    private var listener: NWListener?
    private(set) var isRunning = false

    init(root: URL) {
        self.root = root.resolvingSymlinksInPath().standardizedFileURL
    }

    /// Starts listening. `completion` is called once, with nil when the server is up or with the reason it could not start.
    func start(completion: @escaping (Error?) -> Void) {
        stop()
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        params.requiredInterfaceType = .loopback
        guard let port = NWEndpoint.Port(rawValue: Self.port), let l = try? NWListener(using: params, on: port) else {
            completion(NSError(domain: "LocalServer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Could not open port \(Self.port)"]))
            return
        }
        var reported = false
        l.stateUpdateHandler = { [weak self] state in
            switch state {
            case .ready:
                self?.isRunning = true
                if !reported { reported = true; completion(nil) }
            case .failed(let error), .waiting(let error):
                self?.isRunning = false
                if !reported { reported = true; completion(error) }
                if case .failed = state { l.cancel() }
            case .cancelled:
                self?.isRunning = false
            default:
                break
            }
        }
        l.newConnectionHandler = { [weak self] connection in self?.serve(connection) }
        listener = l
        l.start(queue: queue)
    }

    func stop() {
        listener?.cancel()
        listener = nil
        isRunning = false
    }

    // MARK: - One request per connection

    private func serve(_ connection: NWConnection) {
        connection.start(queue: queue)
        read(connection, buffer: Data())
    }

    private func read(_ connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 16 * 1024) { [weak self] data, _, isComplete, error in
            guard let self = self else { return }
            var buffer = buffer
            if let data = data { buffer.append(data) }
            if let end = buffer.range(of: Data("\r\n\r\n".utf8)) {
                self.respond(to: buffer.subdata(in: 0..<end.lowerBound), on: connection)
            } else if error != nil || isComplete || buffer.count > 32 * 1024 {
                self.send(connection, status: 400, reason: "Bad Request", type: "text/plain", body: Data(), headOnly: false)
            } else {
                self.read(connection, buffer: buffer)
            }
        }
    }

    private func respond(to head: Data, on connection: NWConnection) {
        let line = String(decoding: head, as: UTF8.self).components(separatedBy: "\r\n").first ?? ""
        let parts = line.split(separator: " ")
        guard parts.count >= 2 else { return send(connection, status: 400, reason: "Bad Request", type: "text/plain", body: Data(), headOnly: false) }
        let method = String(parts[0])
        guard method == "GET" || method == "HEAD" else {
            return send(connection, status: 405, reason: "Method Not Allowed", type: "text/plain", body: Data(), headOnly: false)
        }
        guard let file = resolve(String(parts[1])), let body = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            return send(connection, status: 404, reason: "Not Found", type: "text/plain", body: Data("Not found".utf8), headOnly: method == "HEAD")
        }
        send(connection, status: 200, reason: "OK", type: Self.mimeType(for: file), body: body, headOnly: method == "HEAD")
    }

    /// Maps a request target to a file inside the www folder, or nil if it is not one.
    func resolve(_ target: String) -> URL? {
        let raw = target.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? target
        guard var path = raw.removingPercentEncoding, path.hasPrefix("/"), !path.contains("\0") else { return nil }
        path.removeFirst()
        if path.isEmpty || path.hasSuffix("/") { path += "index.html" }
        if path.split(separator: "/").contains("..") { return nil }
        let url = root.appendingPathComponent(path).resolvingSymlinksInPath().standardizedFileURL
        guard url.path.hasPrefix(root.path + "/") else { return nil }
        var isDirectory: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDirectory), !isDirectory.boolValue else { return nil }
        return url
    }

    private func send(_ connection: NWConnection, status: Int, reason: String, type: String, body: Data, headOnly: Bool) {
        var head = "HTTP/1.1 \(status) \(reason)\r\n"
        head += "Content-Type: \(type)\r\nContent-Length: \(body.count)\r\n"
        head += "Cache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n"
        var out = Data(head.utf8)
        if !headOnly { out.append(body) }
        connection.send(content: out, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    /// The types a module script and WebAssembly need to be accepted by the web view.
    static func mimeType(for file: URL) -> String {
        switch file.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "json", "webmanifest": return "application/json; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "wasm": return "application/wasm"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "svg": return "image/svg+xml"
        default: return "application/octet-stream"
        }
    }
}
