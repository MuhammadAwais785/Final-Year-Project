# Module 3 ka code review aur regression

28 December 2026 ko local `awais` branch par ye review hua. Pehli run mein frontend ke 5 cases fail huay. Neeche aakhri run ke results hain. Dobara chalaye gaye tests ko do martaba nahi gina.

| Check | Suites | Pass | Fail |
| --- | ---: | ---: | ---: |
| Frontend Jest | 107 | 1,796 | 0 |
| Backend Jest | 3 | 59 | 0 |

Ye poore frontend aur backend ke numbers hain. Dono folders mein alag se `node node_modules/jest/bin/jest.js --runInBand --silent` chalaya. Module 3, us se juray frontend code aur badli hui test files par ESLint bhi pass hua.

## Kya badla

- [Games ki home screen](../frontend/src/modules/m03_games/useChildGames.js) har profile ke goals, baseline, levels aur rewards saath parhti hai. Nayi request ke baad purana result screen par nahi lagta.
- [Round ki tayyari](../frontend/src/modules/m03_games/practiceRound.js) ab screen se alag hai. Baseline, revision aur Play again ke liye selected game aur level ki list istemal hoti hai. [Break ke baad](../frontend/src/modules/m03_games/easyRound.js) har short round ko list ki apni copy milti hai.
- [Session store](../frontend/src/modules/m03_games/sessionStore.js) mein aik profile ki pending write ke baad hi history parhi jati hai. Failed write aglay save ko nahi rokti. [Touch aur Balloon](../frontend/src/modules/m03_games/usePlayReceipt.js) mein exit aur unmount se aik hi record banta hai.
- [Backend](../backend/src/models/GameProgress.js) aur [reports](../backend/src/services/analyticsService.js) mein aik hi child aur round ID ki duplicate entry se stars ya session count dobara nahi barhta. Touch aur Balloon ke stars speech accuracy mein shamil nahi hote.
- Duplicate `namedBySkill`, alag `getAttempts` read, `practiceAge.js` aur `speech.js` ke extra wrappers aur khaali placeholders hataye. [Scripted recognizer](../frontend/test-utils/mockRecognizer.js) sirf tests mein hai. Phone ka recognizer M-04 se aata hai.

## Pehli run se kya pata chala

- Break ka test shared frozen list ko badal raha tha. Har game ki list ki alag copy ka test ab teeno speech games par chalta hai.
- Purana dashboard test tamam progress bars ko goals samajhta tha. Ab goals aur teeno game levels alag check hote hain.
- Locked badges ka paigham English aur Urdu mein check kiya. Khulay level ka number screen reader ke liye tile ke label mein pehle hi hai.
- Roman Urdu ki tasveer aur rang ki list mein “khar gosh” aur “gehra laal” jaisay jawab hain. Pehle do test cases sirf aik lafz maante thay. Ab catalog aur scoring dono check hote hain.

## Kya baqi hai

- [Phase 4](../backend/supabase/phase-4-levels.sql) ka `sessions.content_band` aur [Phase 5](../backend/supabase/phase-5-rewards.sql) ki `play_rewards` table live Supabase par confirm karein. Agar missing hon to backend deploy se pehle isi tarteeb mein migrations lagayein.
- Jest mein test doubles use huay. Android aur iOS par mic, Doctor ki awaaz, screen reader, offline restart aur doosray phone par sync aur restore verify karna baqi hai. In results se Whisper ki accuracy sabit nahi hoti.
- [SRS audit](srs-audit.md) mein FR-7 aur UC-5 ka farq darj hai. Paanch koshishon ke baad khamoshi par bhi agla sawal aa sakta hai. Is review mein ye rule nahi badla.
