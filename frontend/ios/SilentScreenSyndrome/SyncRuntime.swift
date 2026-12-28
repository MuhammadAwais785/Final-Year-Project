import BackgroundTasks
import React
import UIKit

@objc(SyncRuntime)
final class SyncRuntime: RCTEventEmitter {
  private static let identifier = "com.silentscreensyndrome.progress"
  private static let flag = "silent.progress.enabled"
  private static var task: BGTask?
  private static var jobID: String?
  private static weak var listener: SyncRuntime?

  override func supportedEvents() -> [String]! { ["silentSyncWake", "silentSyncStop"] }
  override func startObserving() {
    DispatchQueue.main.async {
      Self.listener = self
      if Self.jobID != nil { self.sendEvent(withName: "silentSyncWake", body: nil) }
    }
  }
  override func stopObserving() {
    DispatchQueue.main.async { if Self.listener === self { Self.listener = nil } }
  }

  static func register() {
    BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: .main) { task in
      guard UserDefaults.standard.bool(forKey: Self.flag), Self.task == nil else {
        task.setTaskCompleted(success: true)
        return
      }
      try? Self.submit()
      let id = UUID().uuidString
      Self.task = task
      Self.jobID = id
      task.expirationHandler = {
        DispatchQueue.main.async { Self.finish(id, false) }
      }
      if let bridge = Self.listener {
        bridge.sendEvent(withName: "silentSyncWake", body: nil)
      } else {
        // Start the shared JS runtime with no visible screen or authentication UI.
        SilentHost.factory.startReactNative(withModuleName: "SilentSync", in: nil)
      }
    }
  }

  private static func submit() throws {
    let request = BGAppRefreshTaskRequest(identifier: identifier)
    request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
    try BGTaskScheduler.shared.submit(request)
  }

  private static func finish(_ id: String, _ success: Bool) {
    guard jobID == id else { return }
    jobID = nil
    task?.setTaskCompleted(success: success)
    task = nil
    listener?.sendEvent(withName: "silentSyncStop", body: id)
  }

  @objc(schedule:resolver:rejecter:)
  func schedule(_ enabled: Bool, resolver: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      UserDefaults.standard.set(enabled, forKey: Self.flag)
      do {
        if enabled {
          try Self.submit()
        } else {
          BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: Self.identifier)
          if let id = Self.jobID { Self.finish(id, false) }
        }
        resolver(true)
      } catch { rejecter("JOB", "Background sync unavailable", nil) }
    }
  }

  @objc(battery:rejecter:)
  func battery(_ resolve: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      let device = UIDevice.current
      let wasEnabled = device.isBatteryMonitoringEnabled
      device.isBatteryMonitoringEnabled = true
      let level = device.batteryLevel
      let charging = device.batteryState == .charging || device.batteryState == .full
      device.isBatteryMonitoringEnabled = wasEnabled
      resolve(charging || level < 0 ? 100 : Double(level) * 100)
    }
  }

  @objc(pendingJob:rejecter:)
  func pendingJob(_ resolve: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async { resolve(Self.jobID) }
  }

  @objc(finishJob:success:)
  func finishJob(_ id: String, success: Bool) {
    DispatchQueue.main.async { Self.finish(id, success) }
  }
}
