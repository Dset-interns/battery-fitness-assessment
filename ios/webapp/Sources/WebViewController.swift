import UIKit
import WebKit

/// Shows the web app from the app bundle, so the whole battery, pose tests included, works with no network.
///
/// The page is served from http://localhost (see LocalServer), a secure origin, so the camera and IndexedDB work.
/// Everything else, such as the sync server, goes to the network as usual. Three things a browser does for a web page are
/// done here: the camera permission, printing the report, and saving a file; the attempts are signed here too
/// (DeclarationSigner). They reach the page as window.NativeBridge, the calls the Android app offers as window.AndroidBridge.
final class WebViewController: UIViewController {

    private let server: LocalServer
    private var web: WKWebView!
    private var startAttempts = 0
    private let signer = DeclarationSigner()
    private var topIsDark = false

    private let navy = UIColor(red: 0x0B / 255.0, green: 0x1A / 255.0, blue: 0x33 / 255.0, alpha: 1)

    init() {
        guard let www = Bundle.main.resourceURL?.appendingPathComponent("www", isDirectory: true) else {
            fatalError("The app bundle has no www folder")
        }
        server = LocalServer(root: www)
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override var preferredStatusBarStyle: UIStatusBarStyle { topIsDark ? .lightContent : .darkContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = navy
        UIApplication.shared.isIdleTimerDisabled = true      // an 800 m run is minutes of filming

        let controller = WKUserContentController()
        controller.add(self, name: "bfa")
        controller.addUserScript(WKUserScript(source: Self.bridgeScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let config = WKWebViewConfiguration()
        config.userContentController = controller
        config.websiteDataStore = .default()                  // localStorage and IndexedDB hold the athletes, results and videos
        config.allowsInlineMediaPlayback = true               // the camera preview plays inside the page
        config.mediaTypesRequiringUserActionForPlayback = []

        web = WKWebView(frame: .zero, configuration: config)
        web.translatesAutoresizingMaskIntoConstraints = false
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true        // the page pushes its own history entries (sheets, screens)
        web.scrollView.contentInsetAdjustmentBehavior = .never // the page handles the safe areas itself (viewport-fit=cover)
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = navy
        web.scrollView.backgroundColor = navy
        if #available(iOS 16.4, *) { web.isInspectable = Self.isDebug }
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        NotificationCenter.default.addObserver(self, selector: #selector(appBecameActive),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
        startServer()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        server.stop()
    }

    // MARK: - Local server

    private func startServer() {
        server.start { [weak self] error in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if error == nil {
                    self.startAttempts = 0
                    if self.web.url == nil { self.web.load(URLRequest(url: URL(string: LocalServer.origin + "/index.html")!)) }
                } else if self.startAttempts < 5 {
                    // The port can still be held for a moment after the app was in the background.
                    self.startAttempts += 1
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.startServer() }
                } else {
                    self.showFailure("The app could not start its local page (port \(LocalServer.port) is in use). Close other apps and open it again.")
                }
            }
        }
    }

    /// iOS can take the listening socket away while the app is in the background.
    @objc private func appBecameActive() {
        if !server.isRunning { startServer() }
    }

    private func showFailure(_ message: String) {
        let alert = UIAlertController(title: "Battery Fitness", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }

    // MARK: - What the page can ask the phone to do

    private static let bridgeScript = """
    window.NativeBridge = {
      print: function () { window.webkit.messageHandlers.bfa.postMessage({ op: "print" }); },
      saveFile: function (name, mime, base64) {
        window.webkit.messageHandlers.bfa.postMessage({ op: "save", name: String(name), mime: String(mime || ""), data: String(base64) });
        return true;
      },
      setEdges: function (top, topDark, bottom, bottomDark) {
        window.webkit.messageHandlers.bfa.postMessage({ op: "edges", topDark: !!topDark });
      },
      // These three need their answer at once; a prompt is the one call of a web view that waits for the app.
      ensureSigningKey: function () { return window.prompt("bfa:ensureSigningKey", "") || ""; },
      signingKeyStatus: function () { return window.prompt("bfa:signingKeyStatus", "") || ""; },
      signDeclaration: function (base64) { return window.prompt("bfa:signDeclaration", String(base64)) || ""; }
    };
    """

    #if DEBUG
    private static let isDebug = true
    #else
    private static let isDebug = false
    #endif

    /// Opens the print screen for the report; "Save to Files" or the share button there makes the PDF.
    private func printReport() {
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = "Battery Fitness report"
        let controller = UIPrintInteractionController.shared
        controller.printInfo = info
        controller.printFormatter = web.viewPrintFormatter()
        controller.present(animated: true, completionHandler: nil)
    }

    /// Hands a file (a video, the scale photo, the consent PDF) to the share sheet, where "Save to Files" keeps it.
    private func share(name: String, base64: String) {
        guard let data = Data(base64Encoded: base64) else { return showFailure("The file could not be read.") }
        let safe = name.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "_", options: .regularExpression)
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(safe.isEmpty ? "file" : safe)
        do { try data.write(to: url, options: .atomic) } catch { return showFailure("The file could not be saved.") }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: url) }
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 1, width: 1, height: 1)
        present(sheet, animated: true)
    }
}

// MARK: - Messages from the page

extension WebViewController: WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        // Only the app's own page may use the bridge.
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == LocalServer.host,
              let body = message.body as? [String: Any], let op = body["op"] as? String else { return }
        switch op {
        case "print":
            printReport()
        case "save":
            if let name = body["name"] as? String, let data = body["data"] as? String { share(name: name, base64: data) }
        case "edges":
            topIsDark = body["topDark"] as? Bool ?? false
            setNeedsStatusBarAppearanceUpdate()
        default:
            break
        }
    }
}

// MARK: - Navigation, camera permission, dialogs

extension WebViewController: WKNavigationDelegate, WKUIDelegate {

    // The app never navigates away from itself; a link to anywhere else opens in Safari.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" || (url.host == LocalServer.host && url.port == Int(LocalServer.port)) {
            return decisionHandler(.allow)
        }
        if url.scheme == "http" || url.scheme == "https" { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, url.scheme == "http" || url.scheme == "https", url.host != LocalServer.host { UIApplication.shared.open(url) }
        return nil
    }

    // The camera, for the page's own origin only. The first use also shows the system's "allow camera" question.
    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == LocalServer.host && type == .camera ? .grant : .deny)
    }

    // The tilt of the phone, for the page's own origin only.
    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == LocalServer.host ? .grant : .deny)
    }

    // The page's questions to the signer (see bridgeScript). Any other prompt is not shown: the app uses none.
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        guard frame.isMainFrame, frame.securityOrigin.host == LocalServer.host, prompt.hasPrefix("bfa:") else {
            return completionHandler(nil)
        }
        completionHandler(signer.answer(String(prompt.dropFirst(4)), defaultText ?? ""))
    }

    // The web content process can be ended by the system when memory is short (a long recording); start the page again.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // A web view shows no JavaScript dialogs unless the app does.
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}
