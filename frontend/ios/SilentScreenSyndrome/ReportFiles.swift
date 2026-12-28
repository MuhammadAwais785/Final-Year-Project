import UIKit
import React
import MessageUI

@objc(ReportFiles)
final class ReportFiles: NSObject, UIDocumentPickerDelegate, MFMailComposeViewControllerDelegate {
  private static let queue = DispatchQueue(label: "silent.reports")
  @objc static func requiresMainQueueSetup() -> Bool { false }
  private var finish: ((String?) -> Void)?

  private func url(_ name: String) throws -> URL {
    guard name.range(of: "^Silent-Screen-[0-9]+-[a-z0-9]+[.]pdf$", options: .regularExpression) != nil else {
      throw CocoaError(.fileReadInvalidFileName)
    }
    let root = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    let folder = root.appendingPathComponent("ss-reports", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder.appendingPathComponent(name)
  }

  private func work(_ name: String, _ resolve: @escaping RCTPromiseResolveBlock,
                    _ reject: @escaping RCTPromiseRejectBlock, _ operation: @escaping (URL) throws -> String) {
    Self.queue.async {
      do { resolve(try operation(self.url(name))) }
      catch {
        let code = (error as NSError).code == NSFileWriteOutOfSpaceError ? "FULL" : "STORAGE"
        reject(code, "Report unavailable", nil)
      }
    }
  }

  @objc(render:json:resolver:rejecter:)
  func render(_ name: String, json: String, resolver: @escaping RCTPromiseResolveBlock,
              rejecter: @escaping RCTPromiseRejectBlock) {
    work(name, resolver, rejecter) { file in
      try ReportPDF.write(json, to: file)
      return name
    }
  }

  @objc(preview:index:resolver:rejecter:)
  func preview(_ name: String, index: NSNumber, resolver: @escaping RCTPromiseResolveBlock,
               rejecter: @escaping RCTPromiseRejectBlock) {
    work(name, resolver, rejecter) { try ReportPDF.preview($0, index.intValue) }
  }

  private func complete(_ outcome: String?) {
    let callback = finish
    finish = nil
    callback?(outcome)
  }

  @objc(present:channel:resolver:rejecter:)
  func present(_ name: String, channel: String, resolver: @escaping RCTPromiseResolveBlock,
               rejecter: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard self.finish == nil, UIApplication.shared.applicationState == .active,
            let host = RCTPresentedViewController(), host.view.window != nil else {
        rejecter("BUSY", "No active window", nil)
        return
      }
      guard let file = try? self.url(name), FileManager.default.fileExists(atPath: file.path) else {
        rejecter("MISSING", "Document expired", nil)
        return
      }
      self.finish = { outcome in
        if let outcome = outcome { resolver(outcome) }
        else { rejecter("UNAVAILABLE", "Channel unavailable", nil) }
      }
      let anchor = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY, width: 1, height: 1)
      switch channel {
      case "save":
        let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        picker.delegate = self
        host.present(picker, animated: true)
      case "email":
        guard MFMailComposeViewController.canSendMail(), let bytes = try? Data(contentsOf: file) else {
          self.complete(nil)
          return
        }
        let mail = MFMailComposeViewController()
        mail.mailComposeDelegate = self
        mail.setSubject("Silent Screen")
        mail.addAttachmentData(bytes, mimeType: "application/pdf", fileName: file.lastPathComponent)
        host.present(mail, animated: true)
      case "print":
        guard UIPrintInteractionController.isPrintingAvailable, UIPrintInteractionController.canPrint(file) else {
          self.complete(nil)
          return
        }
        let printUI = UIPrintInteractionController.shared
        printUI.printingItem = file
        let callback: (UIPrintInteractionController, Bool, Error?) -> Void = { _, done, error in
          self.complete(error == nil ? (done ? "started" : "cancelled") : nil)
        }
        let shown = UIDevice.current.userInterfaceIdiom == .pad
          ? printUI.present(from: anchor, in: host.view, animated: true, completionHandler: callback)
          : printUI.present(animated: true, completionHandler: callback)
        if !shown { self.complete(nil) }
      case "whatsapp", "share":
        if channel == "whatsapp" && !UIApplication.shared.canOpenURL(URL(string: "whatsapp://")!) {
          self.complete(nil)
          return
        }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = host.view
        sheet.popoverPresentationController?.sourceRect = anchor
        sheet.completionWithItemsHandler = { activity, done, _, error in
          if error != nil { self.complete(nil); return }
          if !done { self.complete("cancelled"); return }
          let id = activity?.rawValue.lowercased() ?? ""
          if id.contains("whatsapp") { self.complete("whatsapp") }
          else if activity == .mail { self.complete("email") }
          else if activity == .print { self.complete("print") }
          else { self.complete("share") }
        }
        host.present(sheet, animated: true)
      default: self.complete(nil)
      }
    }
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { complete("cancelled") }
  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    complete(urls.isEmpty ? "cancelled" : "saved")
  }
  func mailComposeController(_ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult,
                             error: Error?) {
    controller.dismiss(animated: true)
    switch result {
    case .cancelled: complete("cancelled")
    case .sent: complete("started")
    case .saved: complete("draft")
    default: complete(nil)
    }
  }
}
