import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, StyleSheet, View } from 'react-native';
import { NavigationContainer, useFocusEffect, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '../theme';
import AppLogo from '../components/AppLogo';
import { useAuth } from '../context/AuthContext';
import { useChildProfile } from '../context/ChildProfileContext';
import AccountSettingsScreen from '../modules/m01_onboarding/AccountSettingsScreen';
import BaselineScreen from '../modules/m01_onboarding/BaselineScreen';
import ChildConsentGate, { openParentFromChild } from '../modules/m01_onboarding/ChildConsentGate';
import GuidedSetupScreen from '../modules/m01_onboarding/GuidedSetupScreen';
import ManageChildScreen from '../modules/m01_onboarding/ManageChildScreen';
import useSetupEntry from '../modules/m01_onboarding/useSetupEntry';
import ConsentScreen from '../modules/m01_onboarding/ConsentScreen';
import GoalsScreen from '../modules/m01_onboarding/GoalsScreen';
import DifficultyScreen from '../modules/m06_difficulty/DifficultyScreen';
import HomeScreen from '../modules/m01_onboarding/HomeScreen';
import LoginScreen from '../modules/m01_onboarding/LoginScreen';
import WelcomeScreen from '../modules/m01_onboarding/WelcomeScreen';
import useWelcomeFlow from '../modules/m01_onboarding/useWelcomeFlow';
import ParentPortalScreen from '../modules/m01_onboarding/ParentPortalScreen';
import { createAccountPinStore } from '../modules/m01_onboarding/pinStore';
import PinScreen from '../modules/m01_onboarding/PinScreen';
import ResetPinScreen from '../modules/m01_onboarding/ResetPinScreen';
import AvatarSettingsScreen from '../modules/m02_avatar/AvatarSettingsScreen';
import ChildHomeScreen from '../modules/m03_games/ChildHomeScreen';
import ColourMatchingScreen from '../modules/m03_games/ColourMatchingScreen';
import { easyRoundFor } from '../modules/m03_games/easyRound';
import ObjectNamingScreen from '../modules/m03_games/ObjectNamingScreen';
import { getPracticeHistory } from '../modules/m03_games/sessionStore';
import useChildGames from '../modules/m03_games/useChildGames';
import useSoundFocus from '../modules/m03_games/useSoundFocus';
import SoundImitationScreen from '../modules/m03_games/SoundImitationScreen';
import { GameVisionProvider, useGameIndicators } from '../modules/m05_vision_ai';
import GameLevelGate from '../modules/m06_difficulty/GameLevelGate';
import { summarizeActivityLevels } from '../modules/m06_difficulty/nextDifficulty';
import { pickActivityAfterBreak } from '../modules/m07_intervention/afterBreak';
import CalmingSoundsScreen from '../modules/m07_intervention/settings/CalmingSoundsScreen';
import ParentNotificationsScreen from '../modules/m07_intervention/alerts/ParentNotificationsScreen';
import useNotificationOpen from '../modules/m07_intervention/alerts/useNotificationOpen';
import useOfflineSync from '../modules/m08_sync/useOfflineSync';
import DashboardScreen from '../modules/m09_dashboard/DashboardScreen';
import ReportsScreen from '../modules/m10_reports/ReportsScreen';
import { ACTIVITIES, LEVELS } from '../utils/constants';
import useParentAutoLock from './useParentAutoLock';

const Stack = createNativeStackNavigator();

function screenForActivity(activityId) {
  if (activityId === ACTIVITIES.OBJECT_NAMING) return 'ObjectNaming';
  if (activityId === ACTIVITIES.COLOUR_MATCHING) return 'ColourMatching';
  if (activityId === ACTIVITIES.SOUND_IMITATION) return 'SoundImitation';
  return null;
}

function recoveryScreenFor(activity, childId, age, history) {
  const activities = summarizeActivityLevels({ ...history, childId, age })
    .map(({ activity: id, level }) => ({ id, level, available: !!screenForActivity(id) }));
  return screenForActivity(pickActivityAfterBreak({ stressedActivity: activity, activities }));
}

/**
 * Blocks the Android hardware back button only while a Child Mode screen is focused (UI-06 / BR-28).
 */
function useLockHardwareBack() {
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => sub.remove();
    }, []),
  );
}

function ChildHomeRoute({ navigation, onSessionSaved }) {
  useLockHardwareBack();
  return <ChildConsentGate navigation={navigation}>
    <ChildHomeContent navigation={navigation} onSessionSaved={onSessionSaved} />
  </ChildConsentGate>;
}

function ChildHomeContent({ navigation, onSessionSaved }) {
  const { child } = useChildProfile();
  const { snapshot, refresh } = useChildGames(child);
  if (!snapshot) {
    return <View style={styles.bootScreen}><ActivityIndicator color={colors.brand} /></View>;
  }
  const { childId, rewards, levels, sessions } = snapshot;
  const selectGame = (activityId, startStars) => {
    const routeName = screenForActivity(activityId);
    if (!routeName) return;
    navigation.navigate(routeName, {
      startStars,
      level: levels?.[activityId]?.level ?? LEVELS[0],
    });
  };

  return (
    <ChildHomeScreen
      key={childId}
      stars={rewards?.totalStars ?? 0}
      byActivity={rewards?.byActivity}
      trophies={snapshot.trophies}
      onSessionSaved={onSessionSaved}
      starsUnavailable={!rewards}
      onRefreshStars={refresh}
      levels={levels}
      recommended={snapshot.recommended}
      sessions={sessions}
      onSelectGame={selectGame}
      onExit={() => navigation.popTo('Home')}
    />
  );
}

function ChildGameRoute(props) {
  useLockHardwareBack();
  return <ChildConsentGate navigation={props.navigation}>
    <GameLevelGate activity={props.activity} route={props.route} navigation={props.navigation}>
      {(plan) => <ChildGameContent {...props} plan={plan} />}
    </GameLevelGate>
  </ChildConsentGate>;
}

function ChildGameContent({ navigation, route, activity, Screen, onSessionSaved, soundFocus, plan }) {
  const { child } = useChildProfile();
  const childId = child?._id;
  const { afterBreak, startStars = 0, recoveryStars = 0, returnKey } = route.params || {};
  const easy = afterBreak === true ? easyRoundFor(activity) : null;
  const breakRef = useRef(null);
  const recovery = useRef(null);
  const age = child?.age;
  const openBreak = useCallback((signal) => {
    if (!navigation.isFocused() || !breakRef.current?.(signal)) return false;
    // Start the break immediately. Choose the warm-up from local history
    // while the child rests. A slow read can never navigate on its own.
    const request = { childId, screen: null };
    recovery.current = request;
    if (afterBreak) return true;
    getPracticeHistory(childId).then((history) => {
      if (recovery.current === request && navigation.isFocused()) {
        request.screen = recoveryScreenFor(activity, childId, age, history);
      }
    }).catch(() => {});
    return true;
  }, [navigation, childId, activity, age, afterBreak]);
  const onIndicators = useGameIndicators(childId, activity, openBreak, onSessionSaved);

  function startRecovery(stars, cameraOff) {
    const pending = recovery.current;
    recovery.current = null;
    if (!navigation.isFocused() || pending?.childId !== childId) return;
    // Don't stack up recovery rounds if a second sustained signal arrives.
    if (easy) return navigation.popTo('ChildHome');
    const screen = pending.screen ?? recoveryScreenFor(activity, childId, age);
    if (!screen) return navigation.popTo('ChildHome');
    navigation.push(screen, { afterBreak: true, startStars: stars, returnKey: route.key, childId, cameraOff });
  }

  function returnToPause(earned) {
    if (!navigation.isFocused()) return;
    const { routes, index } = navigation.getState();
    const source = routes[index - 1];
    if (!source || source.key !== returnKey || route.params.childId !== childId) {
      navigation.popTo('ChildHome');
      return;
    }
    // The reward store already credited these stars. Only refresh the counter.
    navigation.popTo(source.name, { recoveryStars: (source.params?.recoveryStars ?? 0) + earned }, { merge: true });
  }

  return (
    <GameVisionProvider key={childId} childId={childId} onIndicators={onIndicators} initiallyOff={route.params?.cameraOff}>
      <Screen
        itemIds={easy?.itemIds}
        levelPlan={easy ? undefined : plan}
        soundFocus={soundFocus}
        roundSize={easy?.roundSize}
        startStars={startStars + recoveryStars}
        breakRef={breakRef}
        onRecovery={startRecovery}
        onRecoveryDone={easy ? returnToPause : undefined}
        level={easy ? LEVELS[0] : plan.level}
        onSessionSaved={onSessionSaved}
        onOpenParent={() => openParentFromChild(navigation)}
        onDone={() => navigation.popTo('ChildHome')}
        onExit={() => navigation.popTo('Home')}
      />
    </GameVisionProvider>
  );
}

function HomeRoute({ navigation }) {
  const { child } = useChildProfile();
  useSetupEntry(navigation, 'Pin');
  return <HomeScreen childModeAvailable={Boolean(child)}
    onChildMode={() => navigation.popTo('ChildHome')}
    onParentPortal={() => navigation.navigate('Pin')} />;
}

function PortalRoute({ navigation, route, syncChild, syncStatus }) {
  const focused = useIsFocused();
  const removed = ['removed', 'cleanup'].includes(route.params?.savedNotice?.kind);
  const pending = useSetupEntry(navigation, 'GuidedSetup', !removed && !route.params?.openAlertId);
  const { child } = useChildProfile();
  return <ParentPortalScreen
    focused={focused}
    openAlertId={route.params?.openAlertId}
    onAlertOpened={() => navigation.setParams({ openAlertId: undefined })}
    pinNotice={route.params?.pinNotice}
    consentNotice={route.params?.consentNotice}
    savedNotice={route.params?.savedNotice}
    onBack={() => navigation.popTo('Home')}
    onNavigate={(screen, params) => navigation.navigate(screen === 'ChildProfile' ? 'GuidedSetup' : screen, params)}
    onResumeSetup={pending ? () => navigation.navigate('GuidedSetup', { resumeId: child._id }) : undefined}
    onSyncNow={syncChild}
    syncStatus={syncStatus} />;
}

export default function AppNavigator() {
  const { guardian, profiles, initializing, markPinConfigured, refreshProfiles } = useAuth();
  const { entry, finishWelcome, replayWelcome } = useWelcomeFlow(Boolean(guardian));
  const { child, clearChildren } = useChildProfile();
  const { navigationRef, hidden, navigationKey, initialState, recordActivity } = useParentAutoLock(guardian?.id, guardian?.hasPin);
  const handleAlert = useNotificationOpen(navigationRef, guardian?.id, hidden || initializing);
  const soundFocus = useSoundFocus(guardian?.id, child);
  const [pinState, setPinState] = useState(null);
  const pinStatus = guardian && pinState?.id === guardian.id ? pinState.status : null;

  const pinStore = useMemo(
    () =>
      createAccountPinStore({
        guardianId: guardian?.id,
        hasAccountPin: Boolean(guardian?.hasPin),
        pinVersion: guardian?.pinVersion,
        onPinSynced: markPinConfigured,
        onStatus: (status) => setPinState({ id: guardian?.id, status }),
      }),
    [guardian?.id, guardian?.hasPin, guardian?.pinVersion, markPinConfigured],
  );

  // Invalidate a cached PIN when the account PIN changes on another phone.
  useEffect(() => {
    if (!guardian?.id) {
      setPinState(null);
      return undefined;
    }
    pinStore.refresh().catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') pinStore.refresh(true).catch(() => {});
    });
    return () => sub.remove();
  }, [guardian?.id, pinStore]);

  useEffect(() => {
    if (pinStatus !== 'changed') return;
    const nav = navigationRef.current;
    if (nav?.getRootState()?.routes.some((route) => route.name === 'ParentPortal')) {
      nav.resetRoot({ index: 1, routes: [{ name: 'Home' }, { name: 'Pin' }] });
    }
  }, [navigationRef, pinStatus]);

  const childIds = useMemo(() => (profiles || [])
    .filter((profile) => !profile.guardian || profile.guardian === guardian?.id)
    .map((profile) => profile._id), [profiles, guardian?.id]);

  useEffect(() => {
    if (!guardian) clearChildren();
  }, [guardian, clearChildren]);

  const { syncChild, statuses } = useOfflineSync(guardian?.id, childIds, profiles, refreshProfiles);
  const runSync = useCallback(() => syncChild(child?._id, true), [syncChild, child?._id]);
  const selectedStatus = statuses[child?._id];

  const finishChildEdit = (navigation, kind) => {
    runSync();
    navigation.popTo('ParentPortal', { savedNotice: { childId: child?._id, kind } });
  };

  if (hidden) return <View testID="parent-privacy-cover" style={styles.bootScreen} />;

  if (initializing || (!guardian && !entry)) {
    return (
      <View style={[styles.bootScreen, styles.launch]}>
        <AppLogo size={96} label="Silent Screen" />
      </View>
    );
  }

  return (
    <View style={styles.root} onStartShouldSetResponderCapture={recordActivity} onTouchEnd={recordActivity}>
    <NavigationContainer key={navigationKey} ref={navigationRef} initialState={initialState}
      onReady={() => { recordActivity(); handleAlert(); }} onStateChange={recordActivity}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
        }}>
        {!guardian && entry === 'welcome' ? (
          <Stack.Screen name="Welcome">
            {() => <WelcomeScreen onFinish={finishWelcome} />}
          </Stack.Screen>
        ) : !guardian ? (
          <Stack.Screen name="Login">
            {() => <LoginScreen initialMode={entry} onViewIntro={replayWelcome} />}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="Home" component={HomeRoute} />

            <Stack.Screen name="Pin">
              {({ navigation, route }) => (
                <PinScreen
                  store={pinStore}
                  pinStatus={pinStatus}
                  autoLocked={route.params?.autoLocked}
                  verifyOnly={route.params?.autoLocked}
                  onBack={() => navigation.goBack()}
                  onUnlocked={(pinNotice) => {
                    if (navigationRef.current?.getCurrentRoute()?.key === route.key) {
                      const openAlertId = route.params?.openAlertId;
                      if (openAlertId) {
                        navigation.reset({ index: 1, routes: [{ name: 'Home' },
                          { name: 'ParentPortal', params: { pinNotice, openAlertId } }] });
                      } else {
                        navigation.replace('ParentPortal', { pinNotice });
                      }
                    }
                  }}
                  onForgotPin={() => navigation.navigate('ResetPin')}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="ResetPin">
              {({ navigation, route }) => (
                <ResetPinScreen
                  store={pinStore}
                  onBack={() => navigation.goBack()}
                  onResetSuccess={() => {
                    if (navigationRef.current?.getCurrentRoute()?.key === route.key) {
                      navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'ParentPortal', params: { pinNotice: 'reset' } }] });
                    }
                  }}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="ParentPortal">
              {(props) => (
                <PortalRoute {...props} syncChild={syncChild}
                  syncStatus={selectedStatus?.guardianId === guardian?.id ? selectedStatus : undefined} />
              )}
            </Stack.Screen>

            <Stack.Screen name="Difficulty">
              {({ navigation }) => (
                <DifficultyScreen pinStore={pinStore} onBack={() => navigation.goBack()}
                  onGoals={(skill) => navigation.navigate('Goals', { reviewSkill: skill, childId: child?._id })} />
              )}
            </Stack.Screen>

            <Stack.Screen name="Dashboard">
              {({ navigation, route }) => (
                <DashboardScreen
                  syncChild={syncChild}
                  breakId={route.params?.breakId}
                  soundFocus={soundFocus}
                  offline={selectedStatus?.guardianId === guardian?.id && selectedStatus?.phase === 'offline'}
                  onBack={() => navigation.goBack()}
                  onOpenReports={() => navigation.navigate('Reports')}
                  onOpenBaseline={() => navigation.navigate('Baseline')}
                  onOpenGoals={() => navigation.navigate('Goals')}
                  onOpenDifficulty={() => navigation.navigate('Difficulty')}
                  onOpenConsent={() => navigation.navigate('Consent')}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Reports">
              {({ navigation }) => (
                <ReportsScreen
                  onOpenConsent={() => navigation.navigate('Consent')}
                  offline={selectedStatus?.guardianId === guardian?.id && selectedStatus?.phase === 'offline'}
                  onBack={() => navigation.goBack()}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="ManageChild">
              {({ navigation, route }) => (
                <ManageChildScreen key={route.params.childId} childId={route.params.childId} pinStore={pinStore}
                  offline={selectedStatus?.guardianId === guardian?.id && selectedStatus?.phase === 'offline'}
                  onBack={() => navigation.goBack()}
                  onDone={(kind) => {
                    if (navigationRef.current?.getCurrentRoute()?.key !== route.key) return;
                    navigation.popTo('ParentPortal', { savedNotice: { kind, childId: route.params.childId } });
                  }} />
              )}
            </Stack.Screen>

            <Stack.Screen name="GuidedSetup">
              {({ navigation, route }) => (
                <GuidedSetupScreen
                  pinStore={pinStore}
                  syncChild={syncChild}
                  resumeId={route.params?.resumeId}
                  onBack={() => navigation.goBack()}
                  onPause={(consent) => consent
                    ? navigation.popTo('ParentPortal', { consentNotice: { childId: consent.childId, enabled: false } })
                    : finishChildEdit(navigation, 'paused')}
                  onDashboard={() => navigation.replace('Dashboard')}
                  onPlay={() => navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'ChildHome' }] })}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Consent">
              {({ navigation }) => (
                <ConsentScreen
                  pinStore={pinStore}
                  onBack={() => navigation.goBack()}
                  onSaved={(saved) => {
                    syncChild(saved.childId, true);
                    navigation.popTo('ParentPortal', {
                      consentNotice: { enabled: saved.audioLocalAllowed, version: saved.version, childId: saved.childId },
                    });
                  }}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Baseline">
              {({ navigation }) => (
                <BaselineScreen
                  onBack={() => navigation.goBack()}
                  onExit={() => finishChildEdit(navigation, 'paused')}
                  onComplete={runSync}
                  onContinue={() => navigation.navigate('Goals')}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Goals">
              {({ navigation, route }) => (
                <GoalsScreen
                  reviewSkill={route.params?.childId === child?._id ? route.params?.reviewSkill : undefined}
                  onBack={() => navigation.goBack()}
                  onSaved={() => finishChildEdit(navigation, 'goals')}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="AvatarSettings">
              {({ navigation }) => (
                <AvatarSettingsScreen
                  onBack={() => navigation.goBack()}
                  onSaved={() => finishChildEdit(navigation, 'doctor')}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="ParentNotifications">
              {({ navigation }) => <ParentNotificationsScreen onBack={() => navigation.goBack()} />}
            </Stack.Screen>
            <Stack.Screen name="CalmingSounds">
              {({ navigation }) => (
                <CalmingSoundsScreen
                  onBack={() => navigation.goBack()}
                  onSaved={(childId) => {
                    if (!navigation.isFocused()) return;
                    navigation.popTo('ParentPortal', { savedNotice: { childId, kind: 'calmingSounds' } });
                  }}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="AccountSettings">
              {({ navigation }) => (
                <AccountSettingsScreen
                  onBack={() => navigation.goBack()}
                  onAccountDeleted={clearChildren}
                />
              )}
            </Stack.Screen>

            <Stack.Screen
              name="ChildHome"
              options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
            >
              {(props) => <ChildHomeRoute {...props} onSessionSaved={runSync} />}
            </Stack.Screen>

            <Stack.Screen
              name="ObjectNaming"
              options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}>
              {(props) => (
                <ChildGameRoute
                  {...props}
                  activity={ACTIVITIES.OBJECT_NAMING}
                  Screen={ObjectNamingScreen}
                  onSessionSaved={runSync}
                />
              )}
            </Stack.Screen>

            <Stack.Screen
              name="ColourMatching"
              options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}>
              {(props) => (
                <ChildGameRoute
                  {...props}
                  activity={ACTIVITIES.COLOUR_MATCHING}
                  Screen={ColourMatchingScreen}
                  onSessionSaved={runSync}
                />
              )}
            </Stack.Screen>

            <Stack.Screen
              name="SoundImitation"
              options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}>
              {(props) => (
                <ChildGameRoute
                  {...props}
                  activity={ACTIVITIES.SOUND_IMITATION}
                  Screen={SoundImitationScreen}
                  soundFocus={soundFocus}
                  onSessionSaved={runSync}
                />
              )}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  launch: { backgroundColor: colors.welcomeSky },
  bootScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.parentBackground,
  },
});
