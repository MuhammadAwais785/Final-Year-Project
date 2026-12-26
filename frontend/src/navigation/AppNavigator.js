import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';
import { NavigationContainer, useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '../theme';
import AppLogo from '../components/AppLogo';
import { useAuth } from '../context/AuthContext';
import { useChildProfile } from '../context/ChildProfileContext';
import AccountSettingsScreen from '../modules/m01_onboarding/AccountSettingsScreen';
import BaselineScreen from '../modules/m01_onboarding/BaselineScreen';
import ChildConsentGate from '../modules/m01_onboarding/ChildConsentGate';
import ChildProfileScreen from '../modules/m01_onboarding/ChildProfileScreen';
import { loadConsent } from '../modules/m01_onboarding/consentStore';
import ConsentScreen from '../modules/m01_onboarding/ConsentScreen';
import GoalsScreen from '../modules/m01_onboarding/GoalsScreen';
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
import { getRewards } from '../modules/m03_games/rewardStore';
import { getSessions } from '../modules/m03_games/sessionStore';
import SoundImitationScreen from '../modules/m03_games/SoundImitationScreen';
import { buildStressSummary, subscribeIndicators } from '../modules/m05_vision_ai';
import { saveStressSummary } from '../modules/m05_vision_ai/stressStore';
import { nextDifficulty, sessionsToHistory } from '../modules/m06_difficulty/nextDifficulty';
import { pickActivityAfterBreak } from '../modules/m07_intervention/afterBreak';
import { saveBreakEvent } from '../modules/m07_intervention/breakStore';
import CalmingBreakScreen from '../modules/m07_intervention/CalmingBreakScreen';
import { shouldStartBreak } from '../modules/m07_intervention/shouldStartBreak';
import useOfflineSync from '../modules/m08_sync/useOfflineSync';
import DashboardScreen from '../modules/m09_dashboard/DashboardScreen';
import ReportsScreen from '../modules/m10_reports/ReportsScreen';
import { ACTIVITIES, BREAK, LEVELS } from '../utils/constants';
import useParentAutoLock from './useParentAutoLock';

const Stack = createNativeStackNavigator();

const ACTIVITY_ORDER = [
  ACTIVITIES.OBJECT_NAMING,
  ACTIVITIES.COLOUR_MATCHING,
  ACTIVITIES.SOUND_IMITATION,
];

function screenForActivity(activityId) {
  if (activityId === ACTIVITIES.OBJECT_NAMING) return 'ObjectNaming';
  if (activityId === ACTIVITIES.COLOUR_MATCHING) return 'ColourMatching';
  if (activityId === ACTIVITIES.SOUND_IMITATION) return 'SoundImitation';
  return null;
}

function buildActivitiesState(childId, sessions) {
  return ACTIVITY_ORDER.map((id) => {
    const history = sessionsToHistory(sessions, id);
    const { level, unlocked } = nextDifficulty(childId, id, history);
    return { id, available: true, level, unlocked };
  });
}

function defaultLevelsMap() {
  const initial = { level: LEVELS[0], unlocked: [LEVELS[0]] };
  return {
    [ACTIVITIES.OBJECT_NAMING]: initial,
    [ACTIVITIES.COLOUR_MATCHING]: initial,
    [ACTIVITIES.SOUND_IMITATION]: initial,
  };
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

function ChildHomeRoute({ navigation }) {
  useLockHardwareBack();
  return <ChildConsentGate navigation={navigation}>
    <ChildHomeContent navigation={navigation} />
  </ChildConsentGate>;
}

function ChildHomeContent({ navigation }) {
  const { child } = useChildProfile();
  const [stars, setStars] = useState(0);
  const [levels, setLevels] = useState(defaultLevelsMap);

  const loadChildState = useCallback(() => {
    if (!child?._id) {
      setStars(0);
      setLevels(defaultLevelsMap());
      return;
    }
    Promise.all([getRewards(child._id), getSessions(child._id)])
      .then(([rewards, sessions]) => {
        setStars(rewards?.totalStars ?? 0);
        const computed = {};
        for (const entry of buildActivitiesState(child._id, sessions)) {
          computed[entry.id] = { level: entry.level, unlocked: entry.unlocked };
        }
        setLevels(computed);
      })
      .catch(() => {});
  }, [child?._id]);

  useEffect(() => {
    loadChildState();
    return navigation.addListener('focus', loadChildState);
  }, [navigation, loadChildState]);

  const selectGame = (activityId) => {
    const routeName = screenForActivity(activityId);
    if (!routeName) return;
    navigation.navigate(routeName, {
      startStars: stars,
      level: levels[activityId]?.level ?? LEVELS[0],
    });
  };

  return (
    <ChildHomeScreen
      stars={stars}
      levels={levels}
      onSelectGame={selectGame}
      onExit={() => navigation.popTo('Home')}
    />
  );
}

function ChildGameRoute(props) {
  useLockHardwareBack();
  return <ChildConsentGate navigation={props.navigation}>
    <ChildGameContent {...props} />
  </ChildConsentGate>;
}

function ChildGameContent({ navigation, route, activity, Screen, onSessionSaved }) {
  const { child } = useChildProfile();
  const childId = child?._id;
  const { itemIds, roundSize, startStars = 0, level = LEVELS[0] } = route.params || {};

  const indicatorsRef = useRef([]);
  const flushedRef = useRef(false);
  const triggeredBreakRef = useRef(false);

  const flushStressSummary = useCallback(async () => {
    if (flushedRef.current || !childId || indicatorsRef.current.length === 0) return null;
    flushedRef.current = true;
    const summary = await buildStressSummary({
      childId,
      activity,
      indicators: indicatorsRef.current,
    }).catch(() => null);
    if (summary) {
      await saveStressSummary(childId, summary).catch(() => {});
      onSessionSaved?.();
    }
    return summary;
  }, [childId, activity, onSessionSaved]);

  // Consent-gated M-05 vision monitoring + M-07 sustained-stress break trigger (BR-24, BR-27).
  useEffect(() => {
    if (!childId) return undefined;

    const unsubscribe = subscribeIndicators(childId, (snapshot) => {
      if (triggeredBreakRef.current) return;
      const cutoff = snapshot.at - BREAK.WINDOW_MS;
      indicatorsRef.current = [...indicatorsRef.current, snapshot].filter((r) => r.at >= cutoff);

      const { startBreak, stressedActivity } = shouldStartBreak(indicatorsRef.current, activity);
      if (startBreak) {
        triggeredBreakRef.current = true;
        unsubscribe();
        flushStressSummary().then((summary) => {
          navigation.replace('CalmingBreak', {
            stressedActivity,
            startedAt: Date.now(),
            avgStress: summary?.avgStress ?? null,
            peakStress: summary?.peakStress ?? null,
          });
        });
      }
    });

    return () => {
      unsubscribe();
      flushStressSummary();
    };
  }, [childId, activity, flushStressSummary, navigation]);

  return (
    <Screen
      itemIds={itemIds}
      roundSize={roundSize}
      startStars={startStars}
      level={level}
      onSessionSaved={onSessionSaved}
      onDone={() => navigation.popTo('ChildHome')}
      onExit={() => navigation.popTo('Home')}
    />
  );
}

function CalmingBreakRoute({ navigation, route, onBreakSaved }) {
  useLockHardwareBack();
  const { child } = useChildProfile();
  const stressedActivity = route.params?.stressedActivity || ACTIVITIES.OBJECT_NAMING;
  const startedAt = route.params?.startedAt || Date.now();
  const avgStress = route.params?.avgStress ?? null;
  const peakStress = route.params?.peakStress ?? null;
  const recordedRef = useRef(false);

  const persistBreak = useCallback(async (completed) => {
    if (recordedRef.current || !child?._id) return;
    recordedRef.current = true;
    await saveBreakEvent(child._id, {
      clientId: `brk-${startedAt}-${Math.random().toString(36).slice(2, 7)}`,
      childId: child._id,
      activity: stressedActivity,
      triggerType: 'sustained_stress',
      ...(avgStress !== null ? { avgStress } : {}),
      ...(peakStress !== null ? { peakStress } : {}),
      startedAt,
      endedAt: Date.now(),
      completed,
    }).catch(() => {});
    onBreakSaved?.();
  }, [child?._id, startedAt, stressedActivity, avgStress, peakStress, onBreakSaved]);

  const handleDone = async () => {
    await persistBreak(true);
    const sessions = child?._id ? await getSessions(child._id).catch(() => []) : [];
    const activities = buildActivitiesState(child?._id, sessions);
    const nextActivity = pickActivityAfterBreak({ stressedActivity, activities });
    const nextScreen = screenForActivity(nextActivity);
    const easy = nextActivity ? easyRoundFor(nextActivity) : null;

    if (!nextScreen || !easy) {
      navigation.popTo('ChildHome');
      return;
    }

    let startStars = 0;
    if (child?._id) {
      startStars = (await getRewards(child._id).catch(() => ({ totalStars: 0 }))).totalStars;
    }
    navigation.replace(nextScreen, { ...easy, startStars });
  };

  return (
    <CalmingBreakScreen
      onDone={handleDone}
      onExit={() => {
        persistBreak(false);
        navigation.popTo('Home');
      }}
    />
  );
}

export default function AppNavigator() {
  const { guardian, profiles, initializing, refreshProfiles, markPinConfigured } = useAuth();
  const { entry, finishWelcome, replayWelcome } = useWelcomeFlow(Boolean(guardian));
  const { child, setChild, addOrSelectChild, clearChildren } = useChildProfile();
  const { navigationRef, hidden, navigationKey, initialState } = useParentAutoLock(guardian?.id, guardian?.hasPin);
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

  const childIds = useMemo(() => {
    const belongsToAccount = (profile) => !profile.guardian || profile.guardian === guardian?.id;
    const ids = (profiles || []).filter(belongsToAccount).map((p) => p._id);
    // A newly created child can be selected before refreshProfiles returns.
    if (child?._id && belongsToAccount(child) && !ids.includes(child._id)) ids.push(child._id);
    return ids;
  }, [profiles, child, guardian?.id]);

  // Keep an active child selected whenever the guardian's profile list loads.
  useEffect(() => {
    if (!guardian) {
      clearChildren();
      return;
    }
    if (!child && profiles?.length > 0) {
      setChild(profiles[0]);
    }
  }, [guardian, profiles, child, setChild, clearChildren]);

  const { syncChild, statuses } = useOfflineSync(guardian?.id, childIds);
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
    <NavigationContainer key={navigationKey} ref={navigationRef} initialState={initialState}>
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
            <Stack.Screen name="Home">
              {({ navigation }) => (
                <HomeScreen
                  childModeAvailable={Boolean(child)}
                  onChildMode={() => navigation.popTo('ChildHome')}
                  onParentPortal={() => navigation.navigate('Pin')}
                />
              )}
            </Stack.Screen>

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
                      navigation.replace('ParentPortal', { pinNotice });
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
              {({ navigation, route }) => (
                <ParentPortalScreen
                  pinNotice={route.params?.pinNotice}
                  consentNotice={route.params?.consentNotice}
                  savedNotice={route.params?.savedNotice}
                  onBack={() => navigation.popTo('Home')}
                  onNavigate={(screen) => navigation.navigate(screen)}
                  onSyncNow={syncChild}
                  syncStatus={selectedStatus?.guardianId === guardian?.id ? selectedStatus : undefined}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Dashboard">
              {({ navigation }) => (
                <DashboardScreen
                  offline={selectedStatus?.guardianId === guardian?.id && selectedStatus?.phase === 'offline'}
                  onBack={() => navigation.goBack()}
                  onOpenReports={() => navigation.navigate('Reports')}
                  onOpenBaseline={() => navigation.navigate('Baseline')}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Reports">
              {({ navigation }) => (
                <ReportsScreen
                  offline={selectedStatus?.guardianId === guardian?.id && selectedStatus?.phase === 'offline'}
                  onBack={() => navigation.goBack()}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="ChildProfile">
              {({ navigation }) => (
                <ChildProfileScreen
                  onBack={() => navigation.goBack()}
                  onSaved={async (profile) => {
                    addOrSelectChild(profile);
                    refreshProfiles().catch(() => {});
                    const consent = await loadConsent(profile._id).catch(() => null);
                    if (!consent) {
                      navigation.replace('Consent');
                    } else {
                      navigation.goBack();
                    }
                  }}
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
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Goals">
              {({ navigation }) => (
                <GoalsScreen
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
              component={ChildHomeRoute}
              options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
            />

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
                  onSessionSaved={runSync}
                />
              )}
            </Stack.Screen>

            <Stack.Screen
              name="CalmingBreak"
              options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}>
              {(props) => <CalmingBreakRoute {...props} onBreakSaved={runSync} />}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  launch: { backgroundColor: colors.welcomeSky },
  bootScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.parentBackground,
  },
});
