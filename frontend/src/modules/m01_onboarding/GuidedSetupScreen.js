import React from 'react';
import { Text } from 'react-native';
import ParentPage, { ParentLoading } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { textStyle } from '../../theme';
import BaselineScreen from './BaselineScreen';
import ChildProfileScreen from './ChildProfileScreen';
import ConsentScreen from './ConsentScreen';
import GoalsScreen from './GoalsScreen';
import { SetupComplete, SetupProgress, SetupScreening, SetupWelcome } from './SetupViews';
import { SETUP_TEXT } from './setupText';
import useGuidedSetup from './useGuidedSetup';

export default function GuidedSetupScreen({ resumeId, pinStore, syncChild, onBack, onPause, onPlay, onDashboard }) {
  const language = useScreenLanguage();
  const t = SETUP_TEXT[language];
  const { child } = useChildProfile();
  const flow = useGuidedSetup(resumeId, syncChild);
  const { id, view } = flow;
  const common = { language, onBack };
  const progress = (number) => <SetupProgress language={language} number={number} />;

  switch (view.step) {
    case 'welcome':
      return <SetupWelcome {...common} onStart={flow.start} />;
    case 'profile':
      return <ChildProfileScreen {...common} progress={progress(1)}
        onSaved={flow.profileSaved} onSavedWhileAway={flow.cacheProfile} />;
    case 'permissions':
      return <ConsentScreen {...common} childId={id} progress={progress(2)} pinStore={pinStore}
        onSaved={(saved) => {
          flow.sync();
          if (saved.audioLocalAllowed) flow.resume();
          else onPause(saved);
        }} />;
    case 'screening':
      return <SetupScreening {...common} name={child?.name} resume={view.resume}
        onStart={flow.screen} onSkip={flow.skip} />;
    case 'baseline':
      return <BaselineScreen {...common} childId={id} progress={progress(3)}
        onExit={() => onPause()} onComplete={flow.sync}
        onContinue={flow.resume} continueLabel={t.goals} />;
    case 'goals':
      return <GoalsScreen {...common} childId={id}
        progress={<>{progress(4)}{view.skipped && <Text style={textStyle('label', language)}>{t.skipped}</Text>}</>}
        onSaved={flow.goalsSaved} />;
    case 'complete':
      return <SetupComplete {...common} name={child?.name} onPlay={onPlay} onDashboard={onDashboard} />;
    default:
      return <ParentPage {...common} title={t.title}>
        <ParentLoading language={language} error={view.step === 'error' && t.retry} onRetry={flow.retry} />
      </ParentPage>;
  }
}
