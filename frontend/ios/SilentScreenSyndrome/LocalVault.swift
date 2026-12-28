import CryptoKit
import Foundation
import React
import Security

@objc(LocalVault)
final class LocalVault: NSObject {
  private static let queue = DispatchQueue(label: "silent.storage")
  @objc static func requiresMainQueueSetup() -> Bool { false }

  private func key(create: Bool) throws -> SymmetricKey {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: (Bundle.main.bundleIdentifier ?? "SilentScreen") + ".storage",
      kSecAttrAccount as String: "progress.v1"
    ]
    var lookup = query
    lookup[kSecReturnData as String] = true
    var result: CFTypeRef?
    let status = SecItemCopyMatching(lookup as CFDictionary, &result)
    if status == errSecSuccess, let data = result as? Data, data.count == 32 {
      return SymmetricKey(data: data)
    }
    guard create && status == errSecItemNotFound else { throw CocoaError(.fileReadNoPermission) }
    let secret = SymmetricKey(size: .bits256)
    var item = query
    item[kSecValueData as String] = secret.withUnsafeBytes { Data($0) }
    item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else { throw CocoaError(.fileWriteNoPermission) }
    return secret
  }

  @objc(transform:value:seal:provision:resolver:rejecter:)
  func transform(_ name: String, value: String, seal: Bool, provision: Bool,
                 resolver: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock) {
    Self.queue.async {
      do {
        let secret = try self.key(create: seal && provision)
        let aad = Data(name.utf8)
        if seal {
          let box = try AES.GCM.seal(Data(value.utf8), using: secret, authenticating: aad)
          guard let combined = box.combined else { throw CocoaError(.fileWriteUnknown) }
          resolver(combined.base64EncodedString())
        } else {
          guard let data = Data(base64Encoded: value) else { throw CocoaError(.fileReadCorruptFile) }
          let box = try AES.GCM.SealedBox(combined: data)
          let bytes = try AES.GCM.open(box, using: secret, authenticating: aad)
          resolver(String(decoding: bytes, as: UTF8.self))
        }
      } catch {
        rejecter("LOCAL_VAULT", "Protected storage unavailable", nil)
      }
    }
  }
}
