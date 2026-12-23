// Runs a page in the Mac's own WebKit, the engine family behind Safari on the
// iPhone, and prints what a script returns. It has no touch screen or motion
// sensor: test/page/phone.mjs supplies those events.
//   webkit <url> <width> <height> <setup.js> <script.js>... [--shot file.png] [--store uuid]
//   webkit --forget uuid
// --store names a store that survives until it is forgotten, for the offline copy.
import AppKit
import WebKit

var args = Array(CommandLine.arguments.dropFirst())
var shot: String?
if let i = args.firstIndex(of: "--shot") {
  shot = args[i + 1]
  args.removeSubrange(i...(i + 1))
}
if args[0] == "--forget" {
  // Removing a store crashes unless WebKit is already running.
  let application = NSApplication.shared
  application.setActivationPolicy(.accessory)
  let engine = WKWebView(frame: .zero)
  DispatchQueue.main.async {
    WKWebsiteDataStore.remove(forIdentifier: UUID(uuidString: args[1])!) { error in
      if let error { print("could not remove the store: \(error)") }
      exit(error == nil ? 0 : 1)
    }
  }
  withExtendedLifetime(engine) { application.run() }
}
var store: UUID?
if let i = args.firstIndex(of: "--store") {
  store = UUID(uuidString: args[i + 1])!
  args.removeSubrange(i...(i + 1))
}
let url = URL(string: args[0])!
let size = NSRect(x: 0, y: 0, width: Double(args[1])!, height: Double(args[2])!)
func file(_ path: String) -> String { try! String(contentsOfFile: path, encoding: .utf8) }

final class Runner: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  var scripts: [String]
  let view: WKWebView
  let window: NSWindow
  init(setup: String, scripts: [String]) {
    self.scripts = scripts
    let config = WKWebViewConfiguration()
    config.websiteDataStore = store.map { WKWebsiteDataStore(forIdentifier: $0) } ?? .nonPersistent()
    let relay = """
      for (const k of ['error', 'warn'])
        console[k] = (...a) => webkit.messageHandlers.log.postMessage(k + ': ' + a.map(x => x?.stack || x?.message || x).join(' '));
      addEventListener('error', e => webkit.messageHandlers.log.postMessage('uncaught: ' + e.message));
      addEventListener('unhandledrejection', e => webkit.messageHandlers.log.postMessage('rejected: ' + (e.reason?.message || e.reason)));
      """
    for source in [relay, setup] {
      config.userContentController.addUserScript(
        WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    view = WKWebView(frame: size, configuration: config)
    // The window stays behind everything, and an unseen page gets no frames.
    let selector = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
    if view.responds(to: selector) {
      typealias Setter = @convention(c) (NSObject, Selector, Bool) -> Void
      unsafeBitCast(view.method(for: selector), to: Setter.self)(view, selector, false)
    }
    window = NSWindow(contentRect: size, styleMask: [.borderless], backing: .buffered, defer: false)
    super.init()
    config.userContentController.add(self, name: "log")
    view.navigationDelegate = self
    window.contentView = view
    window.ignoresMouseEvents = true
    window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)) - 1)
    window.orderFrontRegardless()
    view.load(URLRequest(url: url))
  }
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    print("[page] \(m.body)")
  }
  func webView(_ v: WKWebView, didFail n: WKNavigation!, withError e: Error) { finish("failed: \(e)", 1) }
  func webView(_ v: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
    finish("failed: \(e)", 1)
  }
  func webView(_ v: WKWebView, didFinish n: WKNavigation!) { next() }
  func next() {
    guard !scripts.isEmpty else { return capture() }
    view.callAsyncJavaScript(scripts.removeFirst(), arguments: [:], in: nil, in: .page) { result in
      switch result {
      case .success(let value):
        print(value)
        self.next()
      case .failure(let error): self.finish("script failed: \((error as NSError).userInfo)", 1)
      }
    }
  }
  func capture() {
    guard let shot else { return finish("", 0) }
    view.takeSnapshot(with: nil) { image, _ in
      if let tiff = image?.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff) {
        try? bitmap.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: shot))
      }
      self.finish("", 0)
    }
  }
  func finish(_ text: String, _ code: Int32) {
    if !text.isEmpty { print(text) }
    fflush(stdout)
    exit(code)
  }
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let runner = Runner(setup: file(args[3]), scripts: args[4...].map(file))
DispatchQueue.main.asyncAfter(deadline: .now() + 100) { runner.finish("timed out", 1) }
app.run()
