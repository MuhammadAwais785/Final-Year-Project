import { GAME, SPEECH } from '../../utils/constants';
import doctorVoice from '../m02_avatar/doctorVoice';
import { speechRecognizer } from '../m04_speech_ai';
import { checkChildMicrophone } from './microphoneAccess';
import { promptLine } from './speechChecklist';

// One cancellable prompt at a time. A late model result must never answer another
// question, or cancel the next screen's use of the shared recorder.
export class BaselineRecognizer {
  constructor({ voice = doctorVoice, recognizer = speechRecognizer, check = checkChildMicrophone } = {}) {
    this.voice = voice;
    this.recognizer = recognizer;
    this.check = check;
    this.active = null;
  }

  cancel() {
    const run = this.active;
    if (!run) return;
    this.active = null;
    clearTimeout(run.timer);
    run.interrupt(null);
    if (run.listening) this.recognizer.cancel();
    if (run.speaking) this.voice.stopSpeaking(run);
  }

  async ask({ childId, task, language, manual, onPhase }) {
    this.cancel();
    const run = {};
    this.active = run;
    const live = () => this.active === run;
    const phase = (state) => { if (live()) onPhase(state); };
    const interrupted = new Promise((resolve) => {
      run.interrupt = resolve;
      run.timer = setTimeout(() => resolve({ error: 'engine' }), 45000);
    });

    const capture = async () => {
      const permission = await this.check(childId);
      if (!live()) return null;
      if (permission !== 'granted') return { error: permission };
      if (!manual) {
        phase('speaking');
        run.speaking = true;
        const played = await this.voice.speakPrompt(promptLine(task, language), language, { isActive: live, owner: run });
        if (!live()) return null;
        await this.voice.stopSpeaking(run);
        run.speaking = false;
        if (!live()) return null;
        if (!played) return { manual: true };
      }
      phase('preparing');
      const item = task.item[language];
      run.listening = true;
      const result = await this.recognizer.recognize({
        childId, language, screening: true, listenMs: GAME.LISTEN_MS, onPhase: phase,
        acceptedAnswers: [...item.accepted, ...(item.roman || [])],
        ...(task.section === 'sound' ? { level: task.item.level } : {}),
      });
      run.listening = false;
      if (!live()) return null;
      if (result.error) return { error: result.error };
      const { status, score, confidence, responseMs } = result;
      if (status === 'no_response') return { status };
      if (!result.heard || !Number.isFinite(confidence) || confidence < SPEECH.CONFIDENCE_MIN) {
        return { status: 'inconclusive' };
      }
      return { status, score, confidence, responseMs };
    };
    try {
      const result = await Promise.race([capture(), interrupted]);
      return live() ? result : null;
    } catch {
      return live() ? { error: 'engine' } : null;
    } finally {
      if (live()) this.cancel();
    }
  }
}
