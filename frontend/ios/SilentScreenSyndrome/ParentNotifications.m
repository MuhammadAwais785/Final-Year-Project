#import <React/RCTEventEmitter.h>
#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>

@interface ParentNotifications : RCTEventEmitter
@end

@implementation ParentNotifications {
  RCTPromiseResolveBlock _resolve;
  RCTPromiseRejectBlock _reject;
  NSUInteger _request;
}

RCT_EXPORT_MODULE()
+ (BOOL)requiresMainQueueSetup { return YES; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }
- (NSArray<NSString *> *)supportedEvents { return @[@"silentScreenParentAlert"]; }

- (void)startObserving {
  [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(alertTap:)
      name:@"ParentAlertTap" object:nil];
}

- (void)stopObserving {
  [[NSNotificationCenter defaultCenter] removeObserver:self name:@"ParentAlertTap" object:nil];
}

- (void)alertTap:(NSNotification *)notification {
  [self sendEventWithName:@"silentScreenParentAlert" body:nil];
}

RCT_EXPORT_METHOD(consumeTap:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSUserDefaults *defaults = NSUserDefaults.standardUserDefaults;
  NSString *pending = [defaults stringForKey:@"PendingParentAlert"];
  [defaults removeObjectForKey:@"PendingParentAlert"];
  resolve(pending);
}

RCT_EXPORT_METHOD(isConfigured:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  // Signing and the APNs entitlement are checked by iOS during registration.
  resolve(@YES);
}

- (void)complete:(NSString *)token error:(NSString *)reason {
  if (!_resolve) return;
  [[NSNotificationCenter defaultCenter] removeObserver:self name:@"ParentDeviceToken" object:nil];
  if (token.length) _resolve(token);
  else _reject(reason, @"Parent notification registration unavailable", nil);
  _resolve = nil;
  _reject = nil;
}

- (void)gotToken:(NSNotification *)notification {
  [self complete:notification.object error:@"failed"];
}

- (void)registerDevice:(NSUInteger)generation {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_request != generation || !self->_resolve) return;
    [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(gotToken:)
        name:@"ParentDeviceToken" object:nil];
    [UIApplication.sharedApplication registerForRemoteNotifications];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 20 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
      if (self->_request == generation) [self complete:nil error:@"failed"];
    });
  });
}

RCT_EXPORT_METHOD(getToken:(BOOL)request resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (_resolve) { reject(@"busy", @"Registration pending", nil); return; }
  _resolve = [resolve copy];
  _reject = [reject copy];
  NSUInteger generation = ++_request;
  UNUserNotificationCenter *center = UNUserNotificationCenter.currentNotificationCenter;
  void (^finish)(BOOL) = ^(BOOL allowed) {
    if (allowed) [self registerDevice:generation];
    else dispatch_async(dispatch_get_main_queue(), ^{
      if (generation == self->_request) [self complete:nil error:@"blocked"];
    });
  };
  [center getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
    if (request && settings.authorizationStatus == UNAuthorizationStatusNotDetermined) {
      [center requestAuthorizationWithOptions:UNAuthorizationOptionAlert
        completionHandler:^(BOOL granted, NSError *error) { finish(granted); }];
    } else {
      finish(settings.authorizationStatus == UNAuthorizationStatusAuthorized &&
             settings.alertSetting == UNNotificationSettingEnabled);
    }
  }];
}
@end
