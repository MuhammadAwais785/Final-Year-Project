# Module 4 · Bachay ki awaaz se game ke feedback tak

28 December 2026 · SRS aur local code ka review · bunyadi commit `1d7b6ab`

**Phase 1 se 4 aur Phase 5 ki measurement ka code local hai.** Object Naming, Colour Matching aur Sound Imitation mein mic ya speech engine ki kharabi par wahi sawal rehta hai. Ab sirf awaaz ki shiddat se sahi jawab nahi banta. Ghair wazeh jawab ka score khaali rehta hai. Goals, level aur reports ab score aur madad ko aik hi rule se pehchantay hain.

**28 December 2026 · Refactoring aur regression** — Frontend ki 110 suites mein 1,854 aur backend ki 3 suites mein 63 tests pass huay. Dono jagah `npm.cmd test -- --runInBand --ci` chalaya. Ye poore project ke counts hain. Badli hui frontend JavaScript files ka ESLint aur `git diff --check` bhi pass huay.

- [Whisper engine](../frontend/src/modules/m04_speech_ai/whisperEngine.js) permission, mic, model, deadline aur cancellation sambhalta hai. [Speech result](../frontend/src/modules/m04_speech_ai/speechResult.js) confidence aur scoring ka faisla karta hai. App, calibration aur API jawab ki qisam ke liye [shared rules](../backend/src/shared/speechScoring.js) istemal karte hain.
- [Audio processing](../frontend/src/modules/m04_speech_ai/audioPcm.js) aik hi measurement se audio trim aur feedback timing karti hai. [Scorer](../frontend/src/modules/m04_speech_ai/ClarityScorer.js) mukhtalif spellings ke liye suna hua lafz aik baar tayyar karta hai. Aik harf ke farq ke liye ab poori edit-distance table nahi banti.
- Do mock recognizers ki jagah [aik test helper](../frontend/test-utils/mockRecognizer.js) hai. Pehle run mein test helper ka ghair wazeh jawab aur daily minutes ke test ki tareekh durust karni pari. Purani history ke 6 minute usi din nazar aate hain. Agle din daily counter zero hota hai aur pichlay din ki kamyabi barqarar rehti hai.
- [Portal ke tests](../frontend/__tests__/SpeechCheckCard.test.js) mein ijazat, labels se pehle result chhupana, consent wapas lena, profile ya account badalna aur expiry shamil hain. [Timing aur accuracy](../frontend/__tests__/speechDeviceCheck.test.js) ki ginti simulated data se check hui.

Jest mein mic, Whisper aur database simulate kiye gaye. ADB par koi phone connected nahi tha. Build, live SQL, deployment aur phone par asal awaaz, offline restore aur feedback timing ki tasdeeq baqi hai.

## Aaj game kaise chalti hai

1. [Child Mode](../frontend/src/modules/m01_onboarding/ChildConsentGate.js) profile ki permission aur setup check karta hai. [Har listen](../frontend/src/modules/m01_onboarding/microphoneAccess.js) se pehle saved audio consent aur phone ka mic grant dobara check hota hai.
2. [Prompt capture](../frontend/src/modules/m03_games/promptCapture.js) Doctor ki baat khatam hone ka intezar karta hai. [Mic](../frontend/src/modules/m04_speech_ai/micStream.js) 16 kHz mono PCM memory mein deta hai. [Audio processing](../frontend/src/modules/m04_speech_ai/audioPcm.js) awaaz ki shiddat se bolna shuru aur khatam hone ka andaza lagati hai. Listening ki had 6 seconds hai. Kaafi speech ke baad taqreeban 800 ms ki khamoshi se capture jaldi band ho sakta hai.
3. [Whisper](../frontend/src/modules/m04_speech_ai/whisperEngine.js) kaam ke audio ko text mein badalta hai. [Scorer](../frontend/src/modules/m04_speech_ai/ClarityScorer.js) is text ko manzoor spellings aur awaazon se milata hai. [Rang](../frontend/src/modules/m03_games/colourAnswer.js) aur [nature sounds](../frontend/src/modules/m03_games/natureAnswer.js) ke liye poora jawab bhi check hota hai.
4. [Round](../frontend/src/modules/m03_games/round.js) retry, hint, stars aur agla sawal tay karta hai. [Session](../frontend/src/modules/m03_games/sessionStore.js) aur [sync](../frontend/src/modules/m08_sync/syncService.js) mein prompt ID, status, score, hint aur waqt jata hai. Raw voice aur suna hua text in payloads mein nahi mile.

## Chapter 3 ka audit

| Requirement | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- |
| FR-10 · UC-7 · BR-20 | Profile consent, OS permission, local audio aur offline Whisper hain. [Screening](../frontend/src/modules/m01_onboarding/baselineRecognizer.js) aur games mein technical error par attempt bachti hai. | False start ke baad isi window mein dobara sunna. Noise filtering ki effectiveness, airplane mode aur SEC-1 ki device evidence. |
| FR-11 · BR-21/22 | Games aur screening mein [Whisper](../frontend/src/modules/m04_speech_ai/whisperEngine.js) profile ki zaban ka model leta hai. Expected jawab model ko nahi diya jata. | Confidence ek andaza hai. Urdu aur English ki alag device evidence aur short sounds ke false accepts aur misses baqi hain. |
| FR-12 · UC-8 · BR-23 | [Scoring](../frontend/src/modules/m04_speech_ai/speechPolicy.js) round mein fixed hai. Sahi, qareebi aur ghalat jawab ke scores aur dashboard, report aur PDF mein alag attempts hain. | Ye text aur awaazon ki mushabihat ka andaza hai. Asal reference audio se muqabla aur phone trials par final calibration baqi hain. |
| FR-13 · PER-1 | [Waveform](../frontend/src/modules/m03_games/ListenControl.js) listening mein chalta hai. Silence aur feedback ka flow hai. Ruki transcription par 12 seconds baad retry milti hai. | Bacha bolna khatam kare to us lamhay se screen ya awaaz par pehla feedback milne tak waqt naapna hai. |

## Kahan nateeja badal sakta hai

- **Technical failure** — Pehle game mein [playPrompt](../frontend/src/modules/m03_games/playPrompt.js) wajah aagay nahi bhejta tha aur mic se koi data na milna khamoshi samjha ja sakta tha. Ab [recording](../frontend/src/modules/m04_speech_ai/speechCapture.js) mein poora 20 ms audio frame bhi na mile to mic ka masla dikhaya jata hai. Agar kuch frames ke baad mic beech mein ruk jaye to sirf un frames ki bunyaad par poori recording ka yaqeen nahi kiya ja sakta.
- **Unclear jawab** — Paanch tries ke baad bhi agar jawab samajh na aaye to sawal practice mein rehta hai. Agar 6 sawalon mein 4 sahi, 1 ghalat aur 1 sirf unclear ho to accuracy 4/5 yani 80% banti hai. Pehle 4/6 yani 67% nazar aati thi.
- **Sirf tez awaaz** — Pehle classic Level 1 mein khaali transcript par bhi 45 ya 55 score mil sakta tha. Ab har level par awaaz ke saath pehchana hua jawab zaroori hai. Whisper phir bhi ghalat lafz pehchan sakta hai. Asal phone par mukhtalif awaazon se jaanch baqi hai.
- **Purana data** — [Attempt API](../backend/src/models/Attempt.js) aur phone par purane `inconclusive` aur `no_response` records ka score khaali samjha jata hai. Saaf ghalat jawab ka zero valid hai. Pehle diye hue stars ya purane `recognized` records tabdeel nahi kiye. Purani recording, suna hua lafz aur match ki wajah save nahi hotay.

## Implementation ki tarteeb

| Qadam | Kaam | Mukammal hone ki shart |
| --- | --- | --- |
| 1 · Mic aur engine (local code) | Permission band ho to parent ke liye mic access ka paigham. Recorder ya model fail ho to Retry aur wapas jane ka rasta. | Usi card par retry. Koi naya attempt, hint ya reward nahi. Permission milne par hi mic khulay. Screen chhorne par purana callback be-asar ho. |
| 2 · Scoring (local code) | Khamoshi, unclear, saaf ghalat, sahi aur parent ki madad ke alag asraat. Khaali transcript par stars band. | Practice count aur completion reward barqarar rahen. Score ke qabil jawab na hon to accuracy ki jagah “—” aaye. |
| 3 · Progress (local code) | Helper Mode, Learning Goals, level aur offline history ke liye shared scoring. Reports mein bina madad ke sahi jawab alag. | Phone par sync retry, restore aur offline report ko server ke usi waqt ke data se milana baqi hai. |
| 4 · Zaban aur calibration (local code) | Profile model, partial credit, umar aur level ke mutabiq configurable cutoffs, [calibration tool](../frontend/scripts/calibrateSpeech.js) aur har scored attempt ki tafseel. | Phone par dono zabanon ka alag record aur independent speakers se tasdeeq. Final thresholds abhi tay nahi hain. |
| 5 · Phone par tasdeeq | Development app mein Speech check ka code local hai. [Appendix B.2 ke cases](../frontend/src/modules/m04_speech_ai/AI_TEST_PLAN.md), interruptions, quiet/noisy rooms, offline aur privacy checks baqi hain. | Har zaban mein PER-3 ka minimum 85%, FR-11 ka target 90%. PER-1 ka 1 second, FR-13 ki 3 seconds had aur ideal 100 ms se kam alag report hon. |

## Pehle qadam mein game ka rawayya

| Haalat | Bachay ko kya dikhega | Record par asar |
| --- | --- | --- |
| Parent ki permission ya phone ka mic grant nahi hai | Usi zaban mein baray se madad lene ka paigham. Parent Portal ka rasta PIN se khulay. | Mic band. Ijazat milne par dobara check. |
| Mic se koi frame nahi mila, model load nahi hua ya processing ruk gayi | Usi sawal par Retry aur wapas jane ka rasta. | Koi attempt nahi. Dobara shuru karne par purana result ignore ho. |
| Mic sahi chala aur poori window mein khamoshi rahi | Bachay ko phir bolne ki dawat. | `no_response` ka maujooda flow barqarar. |
| Awaaz aayi lekin yaqeen kam hai | Doctor dobara bolne ki dawat de. | `inconclusive` ka score `null` hai. Is se naya hint ya star nahi milta. |

[Engine](../frontend/src/modules/m04_speech_ai/whisperEngine.js) sirf error ki qisam deta hai. [Prompt capture](../frontend/src/modules/m03_games/promptCapture.js) usay scoring tak jane se rokta hai. [Game screen](../frontend/src/modules/m03_games/SpeechGameScreen.js) par [Urdu ya English mein madad](../frontend/src/modules/m03_games/SpeechRecovery.js) aati hai. Dobara koshish par Doctor wahi sawal sunata hai aur mic khulne se pehle ijazat dobara check hoti hai. Har recording ka apna handler hai taake pichli game ka stop nayi recording ko band na kare.

**Game se bahar jana** — My games ya Parent Portal par jane se round band hota hai. Pehle se jawab diye hon to sirf woh partial session mein save hote hain. Khaali session nahi banta. Agar phone settings se wapsi par permission band hai to Child Mode ka apna access check game ko band kar sakta hai. Wahi sawal dobara milne ki sahulat khuli game mein Retry par hai.

**Ruki hui request** — [Waqt ki hadain](../frontend/src/utils/constants.js) permission check aur model load ke liye alag alag 15 seconds, mic ke liye listening window ke saath 4 seconds, aur transcription ke liye 12 seconds hain. Purana model job band hone ka 4 seconds tak intezar hota hai. Agar woh ab bhi busy ho to nayi recording nahi li jati. Lagataar maslay par baray se app dobara khulwane ka paigham hai. Ye recovery ki hadain hain. FR-13 aur PER-1 ki performance abhi phone par naapni hai.

**Regression cases** — [Permission, silence, capture aur timeout](../frontend/__tests__/whisperEngine.test.js), [late mic stop](../frontend/__tests__/micStream.test.js), [error ki safe qisam](../frontend/__tests__/playPrompt.test.js) aur [double tap, Urdu aur partial session](../frontend/__tests__/SpeechGameSessions.test.js) ke cases likhe hain. Phase 1 ke liye SQL ya backend mein koi tabdeeli nahi hai.

## Phase 2 mein score kaise banta hai

[Whisper](../frontend/src/modules/m04_speech_ai/whisperEngine.js) audio ki lambai aur shiddat se awaaz ka andaza lagata hai. Khamoshi par `no_response` ka pehle wala hint aur retry flow hai. Awaaz ho lekin lafz samajh na aaye, confidence 0.6 se kam ho, ya aik jawab mein do mukhtalif rang hon to `inconclusive` milta hai. In dono ka score khaali hai. [Clarity meter](../frontend/src/modules/m03_games/clarity.js) sirf score walay jawab dikhata hai.

[Phone aur backend ka aik hisaab](../backend/src/shared/speechScoring.js) hai. Aik sawal par dobara koshish ke baad sahi jawab milay to woh aik sahi sawal hai. Agar aik ya zyada saaf ghalat jawab aaye aur sawal hal na ho to woh aik miss hai. Sirf unclear ya khamoshi ho to sawal practice mein rehta hai. Agar parent jawab sahi maan le to bachay ka game reward barqarar rehta hai aur is sawal ko machine ki accuracy se bahar rakhte hain. Partial round ka khula sawal shamil nahi hota.

[Dashboard](../frontend/src/modules/m09_dashboard/AnswerChart.js), [weekly report](../frontend/src/modules/m10_reports/weeklyReport.js) aur [server report](../backend/src/services/analyticsService.js) mein `matched / scored` ka percentage hai. `correct` aur `practiced` game ke totals hain. Jahan sirf session totals milein wahan koi naya score nahi banaya jata. Koi bhi jawab score ke qabil na ho to app mein “—” aur simple PDF mein “N/A” hai. Ye bachay ki practice ka hisaab hai. Model ki accuracy alag evaluation se maloom hogi.

[Phone ke regression cases](../frontend/__tests__/practiceCharts.test.js) aur [backend ke cases](../backend/__tests__/services.test.js) local regression mein pass huay. [Database](../backend/supabase/schema.sql) ka score pehle se null ho sakta hai. Nayi SQL ki zaroorat nahi hai. Online reports ke liye backend ki deployment baqi hai.

## Phase 3 mein kis jawab ka kya asar hai

Misal ke taur par bacha **ball** pehli baar hint ke baad sahi bolta hai. Is haftay Weekly Words mein aik lafz judta hai. Isi haftay do aur alag, mukammal rounds mein bacha bina madad ball sahi bolay aur har baar kam az kam 60 score ho to Skill Target mein aik item judta hai. Weekly Words mein ball ab bhi aik hi hai.

| Haalat | Practice aur report | Goals aur level |
| --- | --- | --- |
| Parent Helper Mode mein sahi maanta hai | Game ke stars aur practice barqarar. Score khaali. | Session ki practice reh sakti hai. Is jawab se lafz, skill ya level ka credit nahi milta. |
| App hint ya ghalti ke baad sahi pehchanti hai | Aik scored sawal sahi. | Mukammal round mein lafz ya rang haftay mein aik baar. Is koshish par mastery nahi. |
| App ko awaaz samajh nahi aayi | Sirf unclear ho to accuracy se bahar. | Apne aap review list mein ghalti nahi banti. Pehle ki ghalti bhi khatam nahi hoti. |
| Bina madad ke sahi jawab, kam az kam 60 score | Dashboard, report aur export mein “Correct without help” ka count barhta hai. | Scheduled Skill Target ke liye usi item ke do mukammal rounds chahiye. Dono rounds mein us item par hint, parent ki madad, ghalti ya chhoda hua jawab na ho. |

[Learning Goals](../backend/src/shared/goalProgress.js) mein short sounds ka apna skill hai. Weekly Words mein woh shamil nahi hotay. Lafz ki tasveer aur usi lafz ki imitation aik baar gini jati hai. Daily Minutes mein mukammal rounds ka waqt rehta hai. [Level](../backend/src/shared/levelProgress.js) ke liye poora normal round aur har target ki pehli saaf koshish dekhi jati hai. [Level ki baqi shartein](module-3-levels.md) pehle wali hain. Score 60 project ka pehle se tay rule hai. Is se model ki accuracy sabit nahi hoti.

[Server](../backend/src/services/analyticsService.js) har haftay ke liye bina madad sahi bolay gaye alag lafz aur rang ginta hai. Wahi lafz aglay haftay phir gin sakta hai. Zindagi mein pehli baar seekhay gaye lafzon ka chart aur Day 1 ka muqabla M-09 mein baqi hain.

### Offline aur purani history

- [Session store](../frontend/src/modules/m03_games/sessionStore.js) upload se pehle round ki tafseel rakhta hai. 200 ki had ke baad sirf sync huay purane rounds ki tafseel kam hoti hai. [30 din ka khulasa](../frontend/src/modules/m03_games/reportArchive.js) reports mein waqt, stars, sawal aur score ke totals rakhta hai. Is se purane hint ya kisi khas sound ki poori detail wapas nahi banti.
- [Sync](../frontend/src/modules/m08_sync/syncService.js) pehli mukammal online restore par purani history ke original attempts dobara leta hai. Version 2 ka nishan tamam pages ke baad lagta hai. Beech mein connection tootay to aglay sync par dobara koshish hoti hai. Session ID aur attempt ke prompt aur waqt se duplicate roktay hain.
- Purane goal ke khulase mein parent aur bachay ke sahi jawab ka farq na milay to waqt aur practice frequency rehti hai. Lafz aur mastery ke liye asal score milne ka intezar hota hai. Pehle milay stars barqarar hain. Awaaz aur transcript upload nahi hotay. Nayi SQL ki zaroorat nahi hai.

[Goals aur purani history](../frontend/__tests__/advancedGoals.test.js), [sync retry](../frontend/__tests__/syncService.test.js), [review list](../frontend/__tests__/nextDifficulty.test.js) aur [report](../backend/__tests__/services.test.js) ke regression cases pass huay. Build, server deployment aur do phones par tasdeeq baqi hain.

## Phase 4 mein zaban aur qareebi jawab

Pehle Urdu ke classic sounds level 1 aur 2 mein English model ko jawab ka ishara milta tha. Ab har game aur screening mein Urdu ya English profile ka apna model sunta hai. Manzoor spellings aur Roman Urdu se muqabla transcription ke baad hota hai. Urdu ka model asal mein lafzon par train hua tha. Akeli awaaz par kitni baar sahi kaam karta hai ye phone par naapna baqi hai.

**Misal** — Doctor “ما ما” bolta hai. Agar saaf jawab “ما” ho to 50 ka qareebi score aur dobara bolne ka paigham milta hai. “ما ما” par poora match ho sakta hai. Agar awaaz samajh na aaye to score khaali rehta hai.

- [Round](../frontend/src/modules/m03_games/practiceRound.js) ke shuru mein zaban, task, age band (3, 4, 5–7) aur level se scoring rules liye jate hain. Har age band ke liye filhal mushtarka defaults hain. Naye cutoffs aglay round se lag sakte hain.
- Ibtidai had 50 par partial, naming aur colours mein 60 par correct aur imitation aur nature mein 70 par correct hai. Classic level 1–2 mein pehle sab se kam positive match 70 tha. Aadha pair ab 50 le sakta hai. Chaar Latin harfon ke lafz mein aik andar ka harf reh jaye to 50 mil sakta hai. Ye design ke ibtidai faislay hain. SRS mein final threshold abhi khula hai.
- UC-8 ke mutabiq qareebi jawab par hosla aur retry milti hai. Is par stars, Weekly Words, mastery ya seedha level credit nahi milta. Doosri nakam koshish par mamool ka hint aa sakta hai. Dobara sahi bolne par sawal aik baar sahi gina jata hai. Qareebi jawab reh jaye to woh scored sawalon mein rehta hai. Screening ka purana binary result aur numeric clarity ka format barqarar hai.
- Parent Portal mein Dashboard ya Reports ke Answer accuracy card mein **Clarity scores** kholein. Har dastiyab scored koshish ka target, waqt aur 0–100 score hai. Phone par waqt local aur PDF mein UTC hai. Aik sawal ki do koshishon ke do scores ho sakte hain. Upar accuracy mein sawal aik baar gina jata hai. Purane offline totals se individual scores dobara nahi banaye jate.
- [Calibration guide](../frontend/src/modules/m04_speech_ai/AI_TEST_PLAN.md) mein alag speakers, data format aur coverage ka tareeqa hai. Tool khud app ki settings nahi badalta. Abhi label kiye huay phone trials aur real accuracy baqi hain.

**Release ki tarteeb** — Pehle existing Supabase par [partial status ki migration](../backend/supabase/module-4-partial-attempts.sql), phir updated backend aur aakhir mein mobile app release karein. Purana server ya constraint naya status reject kar sakta hai. Naye database ke liye schema update hai. Naya status game ke adhoore session wale boolean se alag hai. Migration purane jawabon ko dobara classify nahi karti.

Code aur diff ka review hua. [Scoring ke cases](../frontend/__tests__/speechPolicy.test.js) pass huay. Build, SQL, deployment aur phone par tasdeeq baqi hai.

## Phase 5 mein phone par Speech check

**Sirf development app mein** Parent Portal ke andar Helper Mode ke neeche [Speech check · Dev](../frontend/src/modules/m04_speech_ai/deviceCheck/SpeechCheckCard.js) hai. Is ka maqsad asal game ka faisla aur feedback ka waqt dekhna hai. Normal practice, stars, level aur sync chaltay rehte hain. Is liye alag test profile chunein.

1. Setup mukammal karein. Jis shakhs ki awaaz check karni hai uski ijazat lein. Bachay ke liye guardian ki ijazat bhi zaroori hai. Parent PIN se portal khol kar **Set up a speech check** dabayein. Ijazat ki tasdeeq karke **Quiet room** ya **Background noise** chunein. Is se mic nahi khulta.
2. Home se Child Mode mein ja kar aik speech round khelein. Pehli dafa Object Naming se shuru karein. Sunne wala game ka result dekhe baghair har koshish ki tarteeb aur apna faisla likhe. Sirf full, partial, different, silence ya skip likhein. Audio, naam ya bachay ke bolay huay alfaaz record na karein.
3. PIN se wapas isi card par aayein. Har koshish par faisla lagayein. Agar yaqeen na ho to **Skip** karein. **Show results** ke baad app ka faisla, score aur andazay ka waqt dikhega. Phir labels tabdeel nahi honge.
4. Har zaban aur mahaul ke nateeje alag note karein. **Clear results** se sirf check ka record mitay ga. Account, profile ya practice language badalne, audio consent band karne aur app process band hone par bhi ye record chala jata hai.

[Check](../frontend/src/modules/m04_speech_ai/deviceCheck/speechCheck.js) shuru karne se 10 minute tak sirf agla speech round dekh sakta hai. Naya round khud shuru nahi hota. Network ka label phone ki connection state hai. Offline sync ki tasdeeq ke liye [device guide](../frontend/src/modules/m04_speech_ai/AI_TEST_PLAN.md) ke mutabiq baad mein saved session aur restore bhi milayein.

[Nateejon](../frontend/src/modules/m04_speech_ai/deviceCheck/checkMetrics.js) mein **Full answers accepted** batata hai ke sunne wale ke tamam sahi jawabon mein se kitne app ne sahi maanay. **Scored speech** batata hai ke boli gayi kitni koshishon ka score bana. **Accuracy** mein sirf scored koshishon par poora jawab qabool ya rad karne ka faisla dekha jata hai. Misal ke taur par agar 4 sahi jawabon mein 2 qabool aur 2 unclear hon to pehchan 2/4 aur coverage 2/4 hain. Sirf scored jawabon par 2/2 ko 100% recognition na samjhein.

[Regression cases](../frontend/__tests__/speechDeviceCheck.test.js) local Jest mein pass huay. Phone par nayi measurement, offline sync aur privacy ki tasdeeq baqi hai. Phase 5 ki koi nayi SQL nahi hai.

## SRS ke farq aur evidence

- Chapter 3 ki FR tables mein kuch BR numbers detailed rules se nahi milte. Speech ke liye BR-20 se BR-23 ka matn dekha. UC-7/8 stricter matching ki gunjaish dete hain. FR-11 aur BR-22 ke mutabiq minimum confidence se neeche jawab inconclusive rakha hai.
- FR-7 mein speech se pehle aglay sawal ki rok hai. UC-5 mein maximum attempts ke baad inconclusive par agla sawal hai. FR-13 silence par no-response maangta hai. Silence ke baad progression ka faisla abhi khula hai. Device failure ko in attempts se alag rakhein.
- [Purane laptop results](../frontend/src/modules/m04_speech_ai/README.md) mein sahi Urdu game clips ke 85.3% aur sahi English clips ke 88.8% accept huay. Ye bachon ki phone accuracy ka saboot nahi hain. [Evaluation sheet](testing/ai-defence.html) par nayi evaluation ke liye consent, training se alag speakers, per-language counts, skipped cases, coverage, false accepts, misses aur delay darj karein. WER ke liye ijazat wali evaluation mein Whisper ka asal text un alfaaz se milayein jo waqai bolay gaye. App ki normal practice mein recording save na karein.
- [Smoke helper](../frontend/test-utils/whisperSmokeTest.js) poori recognition call ka waqt leta hai. Baseline ka `responseMs` mic se bolna shuru karne tak hai. Speech check aakhri voiced frame se [feedback ke frame](../frontend/src/modules/m04_speech_ai/deviceCheck/useFeedbackFrame.js) tak andaza lagata hai. Is mein aam tor par 800 ms ki khamoshi bhi hai. Is liye ideal 100 ms ka dawa nahi kar sakte. Asal screen aur awaaz ka waqt phone par alag tasdeeq karein.
