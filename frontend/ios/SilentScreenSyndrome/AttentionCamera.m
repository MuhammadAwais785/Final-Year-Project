#import <AVFoundation/AVFoundation.h>
#import <React/RCTEventEmitter.h>
#import <UIKit/UIKit.h>
#import <Vision/Vision.h>

// Session configuration and Vision run serially off the UI thread. The main
// thread can revoke ownership even while a request is still processing.
@interface AttentionCamera : RCTEventEmitter <AVCaptureVideoDataOutputSampleBufferDelegate>
@property (atomic, copy) NSString *owner;
@property (nonatomic, strong) dispatch_queue_t captureQueue;
@property (nonatomic, strong) AVCaptureSession *session;
@property (nonatomic, copy) NSString *sessionToken;
@property (nonatomic, assign) NSTimeInterval interval;
@property (nonatomic, assign) NSTimeInterval lastSample;
@end

@implementation AttentionCamera
RCT_EXPORT_MODULE()
+ (BOOL)requiresMainQueueSetup { return NO; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }
- (NSArray<NSString *> *)supportedEvents { return @[@"SilentScreenHeadPose"]; }

- (instancetype)init {
  if ((self = [super init])) {
    _captureQueue = dispatch_queue_create("SilentScreen.attention", DISPATCH_QUEUE_SERIAL);
    [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(willResign:)
      name:UIApplicationWillResignActiveNotification object:nil];
  }
  return self;
}

- (void)releaseSession {
  self.sessionToken = nil;
  for (AVCaptureOutput *output in self.session.outputs) {
    if ([output isKindOfClass:AVCaptureVideoDataOutput.class]) {
      [(AVCaptureVideoDataOutput *)output setSampleBufferDelegate:nil queue:NULL];
    }
  }
  [self.session stopRunning];
  self.session = nil;
}

- (void)stopCamera {
  self.owner = nil;
  dispatch_async(self.captureQueue, ^{ [self releaseSession]; });
}

- (void)willResign:(NSNotification *)note { [self stopCamera]; }
- (void)stopObserving { [self stopCamera]; }
- (void)invalidate {
  [[NSNotificationCenter defaultCenter] removeObserver:self];
  [self stopCamera];
  [super invalidate];
}

RCT_EXPORT_METHOD(stop:(NSString *)token) {
  if ([self.owner isEqualToString:token]) [self stopCamera];
}

- (void)unavailable:(NSString *)token {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (![self.owner isEqualToString:token]) return;
    [self sendEventWithName:@"SilentScreenHeadPose" body:@{@"token": token, @"unavailable": @YES}];
    [self stopCamera];
  });
}

RCT_EXPORT_METHOD(start:(NSString *)token sampleMs:(double)sampleMs) {
  self.owner = token;
  if (UIApplication.sharedApplication.applicationState != UIApplicationStateActive ||
      [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo] != AVAuthorizationStatusAuthorized) {
    [self unavailable:token];
    return;
  }
  AVCaptureVideoOrientation orientation = AVCaptureVideoOrientationPortrait;
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (scene.activationState == UISceneActivationStateForegroundActive && [scene isKindOfClass:UIWindowScene.class]) {
      UIInterfaceOrientation value = ((UIWindowScene *)scene).interfaceOrientation;
      if (value != UIInterfaceOrientationUnknown) orientation = (AVCaptureVideoOrientation)value;
      break;
    }
  }
  dispatch_async(self.captureQueue, ^{
    [self releaseSession];
    if (![self.owner isEqualToString:token]) return;
    AVCaptureDevice *camera = [AVCaptureDevice defaultDeviceWithDeviceType:AVCaptureDeviceTypeBuiltInWideAngleCamera
        mediaType:AVMediaTypeVideo position:AVCaptureDevicePositionFront];
    AVCaptureDeviceInput *input = camera ? [AVCaptureDeviceInput deviceInputWithDevice:camera error:nil] : nil;
    AVCaptureSession *session = [AVCaptureSession new];
    session.automaticallyConfiguresApplicationAudioSession = NO;
    AVCaptureVideoDataOutput *output = [AVCaptureVideoDataOutput new];
    output.alwaysDiscardsLateVideoFrames = YES;
    if (!input || ![session canAddInput:input]) { [self unavailable:token]; return; }
    [session addInput:input];
    if (![session canAddOutput:output]) { [self unavailable:token]; return; }
    [session addOutput:output];
    if ([session canSetSessionPreset:AVCaptureSessionPreset640x480]) session.sessionPreset = AVCaptureSessionPreset640x480;
    AVCaptureConnection *connection = [output connectionWithMediaType:AVMediaTypeVideo];
    if (connection.isVideoOrientationSupported) connection.videoOrientation = orientation;
    [output setSampleBufferDelegate:self queue:self.captureQueue];
    if (![self.owner isEqualToString:token]) return;
    self.session = session;
    self.sessionToken = token;
    self.interval = MAX(200.0, MIN(sampleMs, 500.0)) / 1000.0;
    self.lastSample = 0;
    [session startRunning];
    if (!session.isRunning) [self unavailable:token];
  });
}

- (void)captureOutput:(AVCaptureOutput *)output didOutputSampleBuffer:(CMSampleBufferRef)sample
       fromConnection:(AVCaptureConnection *)connection {
  @autoreleasepool {
    NSString *token = self.sessionToken;
    NSTimeInterval now = NSProcessInfo.processInfo.systemUptime;
    if (![self.owner isEqualToString:token] || ![self.session.outputs containsObject:output] ||
        now - self.lastSample < self.interval) return;
    self.lastSample = now;
    double at = NSDate.date.timeIntervalSince1970 * 1000.0;
    VNDetectFaceRectanglesRequest *request = [VNDetectFaceRectanglesRequest new];
    VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCMSampleBuffer:sample options:@{}];
    if (![handler performRequests:@[request] error:nil]) { [self unavailable:token]; return; }
    VNFaceObservation *face = request.results.count == 1 ? request.results.firstObject : nil;
    NSMutableDictionary *event = [@{@"token": token, @"at": @(at)} mutableCopy];
    if (request.results.count == 0) {
      event[@"faceState"] = @"missing";
    } else if (request.results.count > 1) {
      event[@"faceState"] = @"multiple";
    } else if (face.yaw && face.confidence >= 0.6 && face.boundingBox.size.width >= 0.18) {
      event[@"faceState"] = @"single";
      event[@"yaw"] = @(face.yaw.doubleValue * 180.0 / M_PI);
      if (face.pitch) event[@"pitch"] = @(face.pitch.doubleValue * 180.0 / M_PI);
      if (face.roll) event[@"roll"] = @(face.roll.doubleValue * 180.0 / M_PI);
      // Vision supplies angles in radians. It has no ML Kit smile or eye-open probabilities.
    } else {
      event[@"faceState"] = @"unclear";
    }
    dispatch_async(dispatch_get_main_queue(), ^{
      if ([self.owner isEqualToString:token]) [self sendEventWithName:@"SilentScreenHeadPose" body:event];
    });
  }
}
@end
