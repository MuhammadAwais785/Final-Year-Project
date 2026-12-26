#import <AVFoundation/AVFoundation.h>
#import <React/RCTBridgeModule.h>

@interface CameraPermission : NSObject <RCTBridgeModule>
@end

@implementation CameraPermission
RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_EXPORT_METHOD(hasAccess:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  AVAuthorizationStatus status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
  resolve(@(status == AVAuthorizationStatusAuthorized));
}

RCT_EXPORT_METHOD(requestAccess:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL granted) {
    resolve(@(granted));
  }];
}
@end
