import UIKit

enum ReportPDF {
  private static let sheet = CGRect(x: 0, y: 0, width: 595, height: 842)

  static func write(_ json: String, to file: URL) throws {
    guard let pages = try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [[[Any]]],
          !pages.isEmpty, let logo = UIImage(named: "silent-screen.png") else {
      throw CocoaError(.fileReadCorruptFile)
    }
    let data = UIGraphicsPDFRenderer(bounds: sheet).pdfData { pdf in
      for page in pages {
        pdf.beginPage()
        for element in page { draw(element, logo) }
      }
    }
    try data.write(to: file, options: [.atomic, .completeFileProtection])
  }

  private static func draw(_ item: [Any], _ logo: UIImage) {
    func number(_ i: Int) -> CGFloat { CGFloat((item[i] as? NSNumber)?.doubleValue ?? 0) }
    guard item.count >= 5 else { return }
    let rect = CGRect(x: number(1), y: number(2), width: number(3), height: number(4))
    if number(0) == 2 { logo.draw(in: rect); return }
    guard item.count >= 7, let hex = item[5] as? String, let rgb = Int(hex.dropFirst(), radix: 16) else { return }
    let color = UIColor(red: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
                        blue: CGFloat(rgb & 255) / 255, alpha: 1)
    if number(0) == 0 {
      color.setFill()
      UIBezierPath(roundedRect: rect, cornerRadius: number(6)).fill()
      return
    }
    guard item.count == 10, let text = item[9] as? String else { return }
    let urdu = text.unicodeScalars.contains { (0x0600...0x077F).contains($0.value) }
    let bold = (item[7] as? Bool) == true
    let face = (urdu ? "NotoNastaliqUrdu" : "PlusJakartaSans") + (bold ? "-Bold" : "-Regular")
    let size = number(6) * (urdu ? 1.12 : 1)
    let initial = UIFont(name: face, size: size) ?? UIFont.systemFont(ofSize: size, weight: bold ? .bold : .regular)
    let label = text as NSString
    let measure = label.size(withAttributes: [.font: initial])
    let scale = min(1, (rect.width - 2) / max(measure.width, 1), rect.height / max(measure.height, 1))
    let attributes: [NSAttributedString.Key: Any] = [.font: initial.withSize(size * scale), .foregroundColor: color]
    let fit = label.size(withAttributes: attributes)
    let x = rect.minX + (rect.width - fit.width) * number(8) / 2
    label.draw(at: CGPoint(x: x, y: rect.midY - fit.height / 2), withAttributes: attributes)
  }

  static func preview(_ file: URL, _ index: Int) throws -> String {
    guard let pdf = CGPDFDocument(file as CFURL), let page = pdf.page(at: index + 1) else {
      throw CocoaError(.fileReadCorruptFile)
    }
    let options = UIGraphicsImageRendererFormat()
    options.scale = 2
    options.opaque = true
    let image = UIGraphicsImageRenderer(bounds: sheet, format: options).image { context in
      UIColor.white.setFill()
      context.fill(sheet)
      let canvas = context.cgContext
      canvas.translateBy(x: 0, y: sheet.height)
      canvas.scaleBy(x: 1, y: -1)
      canvas.drawPDFPage(page)
    }
    guard let bytes = image.jpegData(compressionQuality: 0.91) else { throw CocoaError(.fileReadCorruptFile) }
    return bytes.base64EncodedString()
  }
}
