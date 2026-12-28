import React, { useCallback, useEffect, useRef, useState } from 'react';
import ChildPage from '../../components/ChildPage';
import ActionButton from '../../components/ActionButton';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useActiveScreen } from '../../hooks/useMotionAllowed';
import BreathingStep from './BreathingStep';
import CalmSoundBar from './CalmSoundBar';
import { BREAK_TEXT } from './calmingBreakText';
import MessageStep from './MessageStep';
import SoundsStep from './SoundsStep';
import useCalmAudio from './useCalmAudio';
import useRecoveryCheck from './useRecoveryCheck';

// The game owns its checkpoint. This screen only returns what was presented,
// never a judgement of the child's breathing or emotional state.
export default function CalmingBreakScreen({ initialStep = 'start', manual = false, startedAt, turnOff,
  onDone, onExit, voice, player }) {
  const { child } = useChildProfile();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const text = BREAK_TEXT[language];
  const active = useActiveScreen();
  const [step, setStep] = useState(initialStep);
  const audio = useCalmAudio(child?._id, !!child && active && step !== 'ready', player);
  const closed = useRef(false);
  const [breathing, setBreathing] = useState(initialStep === 'breathing' ? 'partial' : 'skipped');
  const check = useRecoveryCheck(child?._id, manual ? null : startedAt, active, () => close(onDone), turnOff);

  const breathe = useCallback(() => {
    setBreathing((previous) => previous === 'skipped' ? 'partial' : previous);
    setStep('breathing');
  }, []);

  useEffect(() => {
    if (!active || step !== 'start') return undefined;
    // The child can start sooner, or simply follow the Doctor without a tap.
    const timer = setTimeout(breathe, 4500);
    return () => clearTimeout(timer);
  }, [active, step, breathe]);

  function close(callback) {
    if (closed.current) return;
    closed.current = true;
    callback?.({ breathing, ...audio.outcome(), ...(!manual && startedAt ? check.result() : {}) });
  }
  const ready = () => setStep('ready');
  const sounds = () => setStep('sounds');
  const header = (step !== 'ready' || check.cameraActive) && <>
    {check.cameraActive && <ActionButton testID="break-camera-off" title={text.cameraOff} variant="quiet"
      language={language} onPress={check.disable} />}
    {step !== 'ready' && <CalmSoundBar audio={audio} language={language}
      onChoose={step !== 'sounds' ? sounds : undefined} />}
  </>;

  let body;
  if (step === 'breathing') {
    body = <BreathingStep voice={voice} language={language} onDone={() => {
      setBreathing('completed');
      sounds();
    }} onSkip={manual ? () => close(onDone) : ready} />;
  } else if (step === 'sounds') {
    body = <SoundsStep voice={voice} language={language} audio={audio} onDone={ready} onBreathe={breathe}
      repeat={breathing !== 'skipped'} />;
  } else if (step === 'ready') {
    body = <MessageStep voice={voice} message={text.ready} buttonTitle={text.letsPlay} buttonTestID="lets-play"
      variant="mint" language={language} onPress={() => close(onDone)} />;
  } else {
    body = <MessageStep voice={voice} message={text.start} buttonTitle={text.letsBreathe} buttonTestID="lets-breathe"
      variant="calm" language={language} onPress={breathe} />;
  }

  return <ChildPage calm language={language} exitLabel={text.exit} header={header} onExit={() => close(onExit)}>
    {body}
  </ChildPage>;
}

export function RestComplete({ language, onDone, onExit, voice, retrySave }) {
  const t = BREAK_TEXT[language];
  return <ChildPage calm language={language} exitLabel={t.exit} onExit={onExit}>
    {retrySave && <ActionButton title={t.retrySave} variant="quiet" language={language} onPress={retrySave} />}
    <MessageStep message={t.rest} language={language} voice={voice} variant="calm"
      buttonTitle={t.finish} buttonTestID="finish-rest" onPress={onDone} />
  </ChildPage>;
}
