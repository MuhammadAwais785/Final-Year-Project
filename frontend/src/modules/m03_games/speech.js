// The only place the games get a recogniser from (FR-11, FR-12).
// The app uses on-device Whisper. Jest injects the simulated recognizer.
export { speechRecognizer as recognizer } from '../m04_speech_ai';
