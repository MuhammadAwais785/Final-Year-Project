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
import { loadLastCompleted } from '../modules/m01_onboarding/baselineStore';
import { speechMap } from '../modules/m01_onboarding/speechMap';
import ChildConsentGate from '../modules/m01_onboarding/ChildConsentGate';
import GuidedSetupScreen from '../modules/m01_onboarding/GuidedSetupScreen';
import ManageChildScreen from '../modules/m01_onboarding/ManageChildScreen';
import useSetupEntry from '../modules/m01_onboarding/useSetupEntry';
import ConsentScreen from '../modules/m01_onboarding/ConsentScreen';
import GoalsScreen from '../modules/m01_onboarding/GoalsScreen';
import { getGoals } from '../modules/m01_onboarding/goalsStore';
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
import { practiceFocus, screeningReview } from '../modules/m03_games/practiceFocus';
import { getRewards } from '../modules/m03_games/rewardStore';
import { getPracticeHistory } from '../modules/m03_games/sessionStore';
import useSoundFocus from '../modules/m03_games/useSoundFocus';
import SoundImitationScreen from '../modules/m03_games/SoundImitationScreen';
import { buildStressSummary, subscribeIndicators } from '../modules/m05_vision_ai';
import { saveStressSummary } from '../modules/m05_vision_ai/stressStore';
import GameLevelGate from '../modules/m06_difficulty/GameLevelGate';
import { summarizeActivityLevels } from '../modules/m06_difficulty/nextDifficulty';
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

function screenForActivity(activityId) {
  if (activityId === ACTIVITIES.OBJECT_NAMING) return 'ObjectNaming';
  if (activityId === ACTIVITIES.COLOUR_MATCHING) return 'ColourMatching';
  if (activityId === ACTIVITIES.SOUND_IMITATION) return 'SoundImitation';
  return null;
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
  const childId = child?._id;
  const [snapshot, setSnapshot] = useState(null);

  useFocusEffect(useCallback(() => {
    if (!childId) return undefined;
    let active = true;
    Promise.all([getRewards(childId).catch(() => null), getPracticeHistory(childId).catch(() => ({ sessions: [], attempts: [] })),
      getGoals(childId).catch(() => null), loadLastCompleted(childId).catch(() => null)])
      .then(([rewards, { sessions, attempts, earlier, levelArchive }, goals, baseline]) => {
        if (!active) return;
        const result = speechMap(baseline);
        const map = result?.language === child?.language ? result : null;
        const review = screeningReview(map, sessions, attempts);
        const levels = {};
        for (const entry of summarizeActivityLevels({ childId, age: child.age, sessions, attempts, levelArchive })) {
          levels[entry.activity] = entry;
        }
        setSnapshot({ childId, rewards, levels, focus: practiceFocus(goals, { sessions, attempts, earlier }), sessions, review });
      });
    return () => { active = false; };
  }, [childId, child?.language, child?.age]));

  if (!snapshot || snapshot.childId !== childId) {
    return <View style={styles.bootScreen}><ActivityIndicator color={colors.brand} /></View>;
  }
  const { rewards, levels, focus, sessions, review } = snapshot;
  // The balloon shares this route, so there is no navigation focus event
  // when it closes. Refresh only the balance, without reloading goals.
  const refreshStars = async () => {
    const saved = await getRewards(childId).catch(() => null);
    setSnapshot((current) => current === snapshot ? { ...current, rewards: saved } : current);
  };
  const selectGame = (activityId, startStars) => {
    const routeName = screenForActivity(activityId);
    if (!routeName) return;
    navigation.navigate(routeName, {
      startStars,
      level: levels?.[activityId]?.level ?? LEVELS[0],
      focusSkills: focus[activityId],
      reviewIds: review[activityId],
    });
  };

  return (
    <ChildHomeScreen
      key={childId}
      stars={rewards?.totalStars ?? 0}
      byActivity={rewards?.byActivity}
      starsUnavailable={!rewards}
      onRefreshStars={refreshStars}
      levels={levels}
      focus={focus}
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
  const { afterBreak, focusSkills, reviewIds, startStars = 0 } = route.params || {};
  const easy = afterBreak === true ? easyRoundFor(activity) : null;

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
      key={childId}
      itemIds={easy?.itemIds}
      levelPlan={easy ? undefined : plan}
      focusSkills={focusSkills}
      soundFocus={soundFocus}
      reviewIds={reviewIds}
      roundSize={easy?.roundSize}
      startStars={startStars}
      level={easy ? LEVELS[0] : plan.level}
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
    const history = await getPracticeHistory(child?._id).catch(() => ({}));
    const activities = summarizeActivityLevels({ ...history, childId: child?._id, age: child?.age })
      .map(({ activity, ...entry }) => ({ ...entry, id: activity, available: true }));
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
    navigation.replace(nextScreen, { afterBreak: true, startStars });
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
  const pending = useSetupEntry(navigation, 'GuidedSetup', !removed);
  const { child } = useChildProfile();
  return <ParentPortalScreen
    focused={focused}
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
  const { guardian, profiles, initializing, markPinConfigured } = useAuth();
  const { entry, finishWelcome, replayWelcome } = useWelcomeFlow(Boolean(guardian));
  const { child, clearChildren } = useChildProfile();
  const { navigationRef, hidden, navigationKey, initialState } = useParentAutoLock(guardian?.id, guardian?.hasPin);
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
              {(props) => (
                <PortalRoute {...props} syncChild={syncChild}
                  syncStatus={selectedStatus?.guardianId === guardian?.id ? selectedStatus : undefined} />
              )}
            </Stack.Screen>

            <Stack.Screen name="Dashboard">
              {({ navigation }) => (
                <DashboardScreen
                  soundFocus={soundFocus}
                  offline={selectedStatus?.guardianId === guardian?.id && selectedStatus?.phase === 'offline'}
                  onBack={() => navigation.goBack()}
                  onOpenReports={() => navigation.navigate('Reports')}
                  onOpenBaseline={() => navigation.navigate('Baseline')}
                  onOpenGoals={() => navigation.navigate('Goals')}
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
                  soundFocus={soundFocus}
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
