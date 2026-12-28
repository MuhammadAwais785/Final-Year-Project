# Silent Screen | SRS aur maujooda app

**28 December 2026 · Admin Phase 2** — [Dashboard](../Admin/src/Dashboard.jsx) aur [UC-31 ka editor](../Admin/src/words/WordLibrary.jsx) local code mein hain. Phase 1 ke baad [admin-words.sql](../backend/supabase/admin-words.sql) lagani hai. Phir admin **Import app catalogue** se 57 picture words aur 20 colours unki IDs ke saath aik martaba la sakta hai. Tab tak preview dikhta hai. Purane words ke saath reference clips nahi hain. Har nayi publication ke liye English aur Urdu dono ki recordings chahiye. Reviewer sirf dekh aur sun sakta hai. [Setup aur file format](../Admin/README.md) mein tafseel hai. Local API Supabase se connect hui. Source review kiya hai. Phase 2 ki SQL, browser flow, audio playback, automated tests, build aur deployment ki tasdeeq baqi hai.

**28 December 2026 · Admin Phase 1** — [Admin setup](../Admin/README.md) mein approved email ke liye Brevo code se pehla password aur recovery, sign-in, sign-out aur 30 minute ka session hain. Parent login alag hai. Sirf admin aakhri 20 account events dekh sakta hai. Reviewer ka role aur ek waqt mein aik session project ke design decisions hain. Owner ne local login confirm kiya. Baqi permission checks aur deployment ki tasdeeq baqi hai.

**28 December 2026 · M-10 Progress reports** — [Flow aur release guide](module-10-reports.md) mein PDF, Urdu, section selection, permissions, history aur cleanup ka zikr hai. Android aur iOS ka code likha aur parh kar review kiya hai. Automated tests, build, API deploy aur asal phone par tasdeeq baqi hain.

**28 December 2026 · M-09 Parent Dashboard** — [Flow aur release guide](module-9-dashboard.md) mein filters, goal badges, history aur permissions ka zikr hai. Code ka review hua hai. Tests aur build nahi chalaye. [M-09 SQL](../backend/supabase/module-9-dashboard.sql), API deployment aur phone par tasdeeq baqi hain. Mood ke live results ke liye M-05 ka expression model abhi baqi hai.

**28 December 2026 · M-08 offline practice aur sync** — [Flow, faislay aur release ka order](module-8-sync.md) dekhein. Phone ki storage, game recovery, do phones ki edits, pending upload ki tasdeeq, battery pause aur Parent Portal ki history ka code update hua hai. Sirf source review hua hai. Tests aur native builds nahi chalaye. [SQL migration](../backend/supabase/module-8-sync.sql), API deploy aur asli phones par tasdeeq baqi hai.

**28 December 2026 · M-07 recovery, alerts aur history** — [Recovery](../frontend/src/modules/m07_intervention/recovery.js) aur [Parent Portal](../frontend/src/modules/m07_intervention/alerts/ParentAlerts.js) ka code jor diya. [Setup aur verification](module-7-intervention.md) mein SRS ke faislay, SQL aur push settings hain. Sirf code review hua. Live expression model, Supabase migration, API deploy, Android aur iOS ki configuration aur device par tasdeeq baqi hain. Tests ya build nahi chalaye.

**28 December 2026 · M-07 Phase 4** — [Calming sounds](../frontend/src/modules/m07_intervention/settings/CalmingSoundsScreen.js) mein parent har bachay ke liye 3 awaazon ka preview sun kar aik awaaz save kar sakta hai. Preview ki muddat filhaal 8 seconds rakhi hai. [Pasand](../frontend/src/modules/m07_intervention/settings/soundPreference.js) isi phone par rehti hai aur profile delete karne par saaf hoti hai. Break mein awaaz badalne se parent ki setting nahi badalti. Code parh kar review kiya. Tests, build aur phone par playback ki tasdeeq baqi hai.

**28 December 2026 · M-07 ke pehle 3 phases** — [Break ka flow](../frontend/src/modules/m07_intervention/BREAK_FLOW.md) mein game pause, Doctor ke saath breathing aur offline nature sounds shamil hain. Manual break game ke pause menu mein hai. Automatic break ko M-05 se expression signal chahiye. Abhi live model nahi laga. Code parh kar review kiya hai. Is tabdeeli ke baad tests, build aur phone par verification nahi hui.

**28 December 2026 · M-06 refactor** — Game kholte waqt aur dobara khelte waqt goals, screening aur mushkil lafz usi bachay ke tazah record se liye jate hain. Home se purani list bhejna hata diya. Phone, sync aur API aik hi rule se score aur response time lete hain. Level aur round history mein jawabon ki ginti mushtarka hai. Code parh kar review kiya. Is refactor ke baad tests aur build nahi chalaye.

**28 December 2026 · M-06 ki local implementation** — [Module 6 ka flow aur release](module-6-difficulty.md) dekhein. Har bachay ke game levels, Doctor ki raftaar, mushkil targets ki practice, Parent PIN se fixed level aur round history ka code jor diya hai. FR-17 aur BR-14 ko [mastery](module-3-levels.md) ki shart ke saath lagaya hai. Level round ke baad badalta hai. Goal ka faisla parent ka hai. Code parh kar review kiya hai. Naye tests likhe hain. Tests, build, [SQL migration](../backend/supabase/module-6-difficulty.sql), live deploy aur phone ki tasdeeq baqi hain.

**26 December 2026** · Local branch `awais` · Base commit `536a5bd` · Working tree ke changes bhi dekhe gaye.

**28 December 2026 · M-05 ki local testing** — Branch `awais` par `61ccc6d` ke baad ke local changes ke saath poore frontend ke 114 suites mein 1,876 aur backend ke 3 suites mein 66 tests pass hue. 48 badli hui frontend JS files par ESLint mein koi warning ya error nahi aaya. Backend ki 12 JS files ke syntax checks pass hue. [M-05 ki tafseel](../frontend/src/modules/m05_vision_ai/README.md) mein camera aur API ke simulated cases aur PGlite par migration ka check darj hai. Live Supabase, native build aur asli phone ki tasdeeq baqi hai.

**28 December 2026 · M-05 phases 4–5** — Game pause, breathing exercise, game tabdeeli, active practice time aur consent ke saath attention history ka local code add hua. Dashboard ka 7 din aur 4 hafton ka chart sirf observed head turns, Doctor ke isharay, attention pauses aur camera coverage dikhata hai. Model wala mood map, boredom suggestion aur stress trigger baqi hain. Live [migration](../backend/supabase/module-5-attention.sql), backend deploy aur native rebuild baqi hain.

**28 December 2026 · M-05 phases 1–3** — Aik game ke liye aik [camera session](../frontend/src/modules/m05_vision_ai/cameraSession.js), readings ki jaanch, Doctor ke ishare aur future model ke liye stress calculation ka local code update hua. Owner ne TensorFlow.js aur model ko baad ke liye rakha hai. Neeche M-05 mein tafseel hai.

**27 December 2026 · M-01 update** — Guided setup, voice baseline aur Advanced Learning Goals ka local code update hua. Sections 2 aur 3 mein flow, decisions aur verification ki tafseel hai. Word copy aur section 1 ki ginti 26 December ke audit ka record hain.

**27 December 2026 · Module 1 refactor** — [Frontend aur backend ki files aur dead code ka record](module-1-files.md) dekhein. Profile aur voice screening ke rules ab phone aur server mein shared hain. Login ka logic screen se alag hua, goal editing ke rules aik jagah hain aur consent ki latest permission history ki pehli entry se milti hai. Is refactor mein sirf code aur references ka review hua. Neeche ke tamam test aur build results refactor se pehle ke hain.

**27 December 2026 · M-02 refactor aur testing** — [Files, dead code aur tests ka record](module-2-files.md) dekhein. FR-4, FR-5 aur FR-6 mein Doctor ki settings, camera gestures, offline voice aur stars ka code alag kiya. FR-17 mein pehle se round mein shamil missed word ko doosra word hata deta tha. Ye masla bhi theek hua. Refactor se pehle frontend ke 30 tests fail huay. Aakhri local run mein frontend ke 1,410 aur backend ke 55 tests pass huay. Module 2 aur mutaliqa frontend files par lint saaf hai. Neeche ki purani entries us waqt ki progress dikhati hain. Native build, asli phone par timing, offline awaaz aur live sync ki tasdeeq baqi hai.

**27 December 2026 · M-02 Phase 1** — [Doctor ke poses](design/previews/doctor-poses.png) aur [animation ka code](../frontend/src/modules/m02_avatar) local workspace mein hain. Artwork aur code parh kar dekhe gaye hain. Is update ke tests, build aur phone par tasdeeq baqi hain.

**27 December 2026 · M-02 greeting** — FR-4 ke mutabiq ab bachay ke naam aur waqt se greeting banti hai. UC-6 ke liye parent greeting sun sakta hai. Local code aur test cases parh kar dekhe hain. Tests aur build nahi chalaye. Phone par English aur Urdu awaaz ki tasdeeq baqi hai.

**27 December 2026 · M-02 Doctor customisation** — [Outfits aur accessories ki tasveer](design/previews/doctor-outfits.png) aur per-child settings ka local code tayyar hai. Is tasveer mein bundled artwork ke poses hain. Phone par screen, restart ke baad settings aur live sync ki tasdeeq baqi hai. Code aur artwork ka review hua. Tests aur build nahi chalaye. Existing Supabase par backend deploy se pehle [doctor-appearance.sql](../backend/supabase/doctor-appearance.sql) chalani hai.

**27 December 2026 · M-02 attention aur M-05 camera** — FR-4 aur UC-9 ke liye Android aur iOS par Doctor ke gesture ko front camera se jorne ka code likha hai. [Attention controller](../frontend/src/modules/m02_avatar/attentionController.js) aur [camera ki ijazat aur lifecycle](../frontend/src/modules/m05_vision_ai/headPoseSource.js) ka local review hua. Tests aur native builds nahi chalaye. Pehle se installed app mein native camera code ke liye nayi build chahiye. Phone par detection, timing aur privacy verify karni hai.

**27 December 2026 · M-02 aur M-03 ki hints** — FR-4, FR-17, UC-15 aur BR-13 ke mutabiq [round](../frontend/src/modules/m03_games/round.js) tay karta hai ke kab hint deni hai. [Speech turn](../frontend/src/modules/m03_games/speechTurn.js) usi faislay se Doctor ki baat, ishara aur hint ka rang chunta hai. English aur Urdu ke liye code aur test cases parh kar review kiye. Tests aur build nahi chalaye. Phone par awaaz, replay, ishara aur reward ki tasdeeq baqi hai.

**27 December 2026 · M-02 Doctor ki offline awaaz** — FR-5 aur UC-6 ke liye [phone ki awaaz](../frontend/src/modules/m02_avatar/doctorVoice.js), [naam se hosla](../frontend/src/modules/m02_avatar/doctorFeedback.js) aur parent preview ka local code update hua. Code aur test cases parh kar dekhe. Tests aur build nahi chalaye. Android ke liye nayi native build chahiye. Phone par airplane mode mein tasdeeq baqi hai.

**27 December 2026 · M-02 positive rewards** — FR-6 ke liye [star animation](../frontend/src/modules/m03_games/RewardStars.js), [har game ke stars](../frontend/src/modules/m03_games/rewardStore.js) aur [Star map](../frontend/src/modules/m03_games/ActivityMap.js) ka local code tayyar hai. UC-14 ka bunyadi reward flow shamil hai. Code aur test cases parh kar review huay. Tests aur build nahi chalaye. Phone par timing, offline storage aur restore verify karna baqi hai.

**27 December 2026 · FR-4 ke doosray isharay ki timing** — [Attention controller](../frontend/src/modules/m02_avatar/attentionController.js) aur [Doctor ke isharay](../frontend/src/modules/m02_avatar/useDoctorAttention.js) mein haath hilane aur awaaz dene ki timing alag kar di hai. 15 seconds ka waqfa sirf awaaz ki requests par lagta hai. Local code aur test cases parh kar dekhe. Tests aur build nahi chalaye. Phone par do qareebi head turns ki timing abhi naapni hai.

**28 December 2026 · M-03 Object Naming** — [Game ka flow, tasveerein aur faislay](module-3-object-naming.md) local code ke mutabiq update huay. 57 tasveerein teen levels mein hain. Local regression pass hui. Phone aur deployment ki tasdeeq baqi hai.

**28 December 2026 · M-03 Colours** — [Colour Matching ka flow aur faislay](module-3-colour-matching.md) mein 20 rang, bol kar aur chhoo kar alag practice, aur Parent Dashboard ki ginti darj hai. Local regression pass hui. Real phone par tasdeeq baqi hai.

**28 December 2026 · M-03 Sound Imitation** — [Copy the sound ka flow aur faislay](module-3-sound-imitation.md) mein 6 offline clips, 18 naye targets, Play slowly aur parent ki chuni hui practice darj hai. Clips suni gayi hain aur local code padha gaya hai. Local regression pass hui. Phone, expert review aur live sync ki tasdeeq baqi hai.

**28 December 2026 · M-03 Phase 4** — [Level ka flow, faislay aur SQL](module-3-levels.md) dekhein. FR-9 ke mutabiq teeno games mein pehli dafa Level 1 milta hai. Har target ki mastery, locked badge ka paigham, Play again aur parent dashboard ka code local hai. Local regression pass hui. Phone, Supabase migration aur deploy ki tasdeeq baqi hai.

**28 December 2026 · M-03 Phase 5** — [Rewards ka flow aur migration](module-3-rewards.md) mein FR-8 aur UC-14 ke faislay hain. Har completed game par sticker aur gold star, 3 jawabon ka bonus, Trophy Room, parent history aur sync ka code local hai. Local regression pass hui. Migration, deployment aur phone par tasdeeq baqi hai.

**28 December 2026 · M-03 refactoring aur [regression ke results](module-3-regression.md)** — Pehle frontend ke 5 cases fail huay. Aakhri local run mein poore frontend ke 1,796 aur backend ke 59 tests pass huay. Badlay huay frontend code par ESLint pass hua. Is run mein build, phone test, live SQL, GitHub push, merge ya deployment nahi hui.

**Source** — `SRS_SDS-BSSE-Fyp-II-final_updatedss.pdf.docx` (original file project ke bahar hai). Chapter 3 ki detailed requirements, use cases, business rules aur quality targets ko mobile app, backend aur database ke code se milaya gaya. Chapter 4 ka design aur appendices bhi dekhe gaye.

## 1. Seedhi baat

Parent account bana kar bachay ki profile, permissions, baseline aur goals set kar sakta hai. Bacha tasveer ka naam bol sakta hai, rang pehchan sakta hai aur awaaz dohra sakta hai. Phone par speech recognition ka code laga hua hai. Parent ko practice ka record aur bunyadi report milti hai.

**Camera ki maujooda had** — Doctor game ke dauran sar ka daayein ya baayein murhna dekh kar ishara kar sakta hai. Exact eye contact aur facial expression model baqi hain. Bina input ke fixed mood numbers banana band kiya hai. Purani reports ke mood numbers ki asal tasdeeq baqi hai.

| Code ki surat-e-haal | Ginti | Matlab |
| --- | --- | --- |
| Bunyadi flow bana | 6 | Main kaam shuru se result tak code mein juda hai. Kuch sharaait ya phone par tasdeeq abhi baqi hain. |
| Adhoora | 20 | Kuch hissa chalta hai ya uska code hai. SRS ka ek aham natija ya connection abhi missing hai. |
| Baqi | 3 | Requirement ka asal natija app mein nahi mila. Related helper ya doosri screen ho sakti hai. |

Ye **29 functional requirements** ka hisaab hai. 32 use cases mein admin ke 3 alag kaam bhi hain. Ginti ko project completion percentage na samjhein. Is review mein app run, tests, live server, network capture ya bachon ke saath evaluation nahi ki gayi. Koi requirement formally pass declare nahi ki gayi.

**Kis ka kya kaam hai** — App 3–7 saal ke bachon ke liye English aur Urdu mein speech practice deti hai. Parent setup, ijazat, shuru ki practice aur reports sambhalta hai. Bacha sunta, bolta aur dobara koshish karta hai. Therapist sirf parent ki bheji report dekhta hai. Admin content sambhalta hai. Medical diagnosis, treatment, live therapist video call aur raw voice ya face ko cloud par process karna scope se bahar hain.

## 2. Parent pehli dafa app kaise chalaye

1. **Welcome → Create account** — 3 intro screens hain. Parent apna naam, email aur password de. Email par aaya 6-digit code 15 minute mein verify kare. Purana account ho to **Sign in** kare. Account banane ke liye internet chahiye.
2. **Home → Parent Portal** — Pehli dafa 4-digit PIN online banaye aur confirm kare. Baad mein isi phone par pehle se confirm hua PIN offline check ho sakta hai. 5 ghalat koshishon par 5 minute ka lock hai. **Forgot PIN** mein account password ke saath online naya PIN banta hai.
3. **Add child** — Naam, umar 3–7 aur English ya Urdu select kare. Nayi profile server par save hoti hai. Parent ki screen ki language aur bachay ki practice language alag settings hain.
4. **Consent & permissions** — Nayi profile ke baad ye screen khulti hai. Bachay ki local voice practice ke liye ijazat de, PIN se confirm kare aur phone ka microphone allow kare. Camera aur uske results ki sharing alag hain aur shuru mein off hain. Camera deny ho to usay off rakh kar dobara save kare. Mic ke baghair speech games nahi khultin.
5. **Parent Portal → Baseline screening** — Bachay ke saath neeche wala pehla jaiza le. Baad mein isi option se result ya adhoora jaiza dobara khulta hai.
6. **Learning goals** — Haftay ke alag alfaaz, roz ka waqt aur 1 se 3 topics chunein. Har goal par **Edit schedule** se muddat aur har haftay ki practice set karein. **Doctor customisation** se naam, background, kapray aur accessories badal sakte hain.
7. **Home → Child Mode** — Agar ek se zyada profiles hain to sahi bachay ko chune. Pehli dafa saath baith kar ek chhota round karwaye. Har game ek hi sitting mein karwana zaroori nahi.
8. **Parent Portal → Progress reports** — Bachay ki profile, 7, 14 ya 30 din aur sections chunein. Generate PDF Report dabayen. Preview mein har safha dekh kar Save PDF, WhatsApp, Email, Print ya Share PDF chunein. Adhoori history ki warning aaye to sync ke baad nayi report banayen.

### 27 December · Guided setup ka naya flow

**FR-1 se FR-3, UC-1 se UC-4, BR-4 aur BR-7** — Server confirm kare ke account mein koi child nahi hai to Home se PIN screen khud khulti hai. PIN ke baad **Get started** se chaar steps hain. Pehle se bani profiles ka purana flow barqarar hai. Doosra child add karne ke liye **Parent Portal → Add child** kholein.

1. **Child profile** — Naam, 3–7 saal aur practice language. Profile online save hoti hai. Agar uske baad phone par save fail ho to retry usi profile ko dobara locally save karti hai.
2. **Permissions** — PIN ke saath permission confirm karein. Mic off save karne se setup rukta hai. Camera optional hai.
3. **Baseline screening** — Parent bachay ke saath 20 sawal kar sakta hai. **Save and continue later** se adhoora jaiza dobara khulta hai. **Skip screening for now** se parent ka faisla record hota hai aur shuru ke goals milte hain.
4. **Learning goals** — Weekly words, daily minutes aur focus skill save karein. Phir **Start Child Mode** ya **View progress dashboard** chunein. Child Mode se Back karne par parent screens nahi khultin.

**Resume** — Is phone par ek adhoori profile ho to PIN ke baad setup dobara khulta hai. Kai bachay hon to Parent Portal mein sahi profile chunein aur **Continue setup** dabayein. Har child ke liye setup aur skip ka status isi phone par hai. Naye device ya reinstall par ye flags sync nahi hote. Profile banne se pehle unsaved form aur PIN dobara bharna hoga. Saved baseline answers aur goals apne maujooda stores aur sync ka istemal karte hain.

**Code aur checks** — [GuidedSetupScreen](../frontend/src/modules/m01_onboarding/GuidedSetupScreen.js), [setupStore](../frontend/src/modules/m01_onboarding/setupStore.js), [useGuidedSetup](../frontend/src/modules/m01_onboarding/useGuidedSetup.js), [useSetupEntry](../frontend/src/modules/m01_onboarding/useSetupEntry.js) aur [guided setup tests](../frontend/__tests__/guidedSetup.test.js). Mock API aur storage ke saath flow check hua. Phone par permission dialog, lock, Urdu layout aur actual server ke saath reconnect check baqi hain.

Pehle guided setup ki local verification mein 8 guided setup tests samet 92 frontend suites ke 1,293 tests pass huay. Nayi voice screening ka record section 3 mein hai.

### Child profile management · 27 December 2026

**Parent Portal → Child profiles → Manage profile** — Pehle jis bachay ki details badalni hain usay select karein. Naam, 3–7 saal ki umar aur English ya Urdu badal sakte hain. Add aur edit dono forms mein **Hear a sample** phone ki voice se misaal sunata hai. Voice available na ho to parent ko message milta hai aur zaban save ho sakti hai. Parent Portal ki apni zaban alag hai.

- Owner ne 5 profiles per parent tay ki hain. Phone par ginti dikhti hai. Paanch par **Add child** ki jagah limit aur refresh ka option aata hai. Server bhi limit lagata hai. Database mein ek hi parent ki do concurrent requests ko baari baari check kiya jata hai. Purani extra profiles khud se remove nahi hotin.
- Online save se selected profile, game prompts aur naye jaizay ki zaban update hoti hai. Adhooray voice jaizay aur purane results apni asal zaban rakhte hain. Doosri zaban ki screening se nayi practice recommendations ya starting level nahi nikala jata. Pehle se saved goals barqarar hain.
- **Review deletion → Continue to Parent PIN** par pehle bachay ki pehchan aur unsynced kaam ki warning dikhti hai. Server usi request mein account, PIN, lock aur profile version dekhta hai. Offline delete queue nahi hoti. Purani API ko PIN ke baghair delete karne se rokne ke liye nayi app alag confirmed route use karti hai.
- Server ki tasdeeq ke baad usi profile ke local records aur naye cached PDF reports saaf hote hain. Doosray bachon aur parent account ko nahi chhera jata. Pehle export huay PDF jin ke filename mein child ID nahi thi aur bahar share ki gayi copies khud se delete nahi hotin. Doosray phone par list ka agla successful refresh zaroori hai.
- FR-1 ki field validation ke mutabiq Add child mein language zaroori rakhi hai. UC-2 aur BR-3 mein default ka zikr hai. UC-1 mein DOB aur gender bhi hain. Filhal FR-1 ke name, age aur language use huay hain. Doctor ki customization apni screen par hai.

**Local code** — [Profile screen](../frontend/src/modules/m01_onboarding/ManageChildScreen.js), [profile actions](../frontend/src/modules/m01_onboarding/useManageChild.js), [language sample](../frontend/src/modules/m01_onboarding/LanguagePreview.js), [cleanup](../frontend/src/modules/m01_onboarding/childDataStore.js) aur [profile API](../backend/src/routes/profileRoutes.js). [App ke tests](../frontend/__tests__/guidedSetup.test.js) mein edit aur save, ghalat PIN par data bachna aur sahi PIN ke baad sirf usi bachay ke local records aur cached PDF hatna check hua. API aur file storage ke liye test data use hua.

**Rollout** — Owner ne v7 par “No rows returned” report kiya. [Database schema](../backend/supabase/schema.sql) mein v8 ki 5 profiles ki limit aur session ke saath attempts delete hone ka rule hai. Live database mein `attempts_guardian_session_fk` ka rishta read-only check se mila. Trigger aur delete ka asal asar sirf temporary database par check hua. Do phones, offline halat, last child removal aur language preview ki device verification baqi hai.

## 3. Bachay se kya karwana hai

### Pehla jaiza parent ke saath

**Parent Portal → Baseline screening → Play first question** kholein. Bachay ki profile wali zaban mein Doctor sawal poochta hai. Jab mic ka nishan aur **Your turn** aaye to bacha bolay. Agla sawal parent khud shuru kare. Agar phone se sawal ki awaaz na aaye to parent sawaal parhay aur **Start listening** dabaye. Camera ki zaroorat nahi.

| Hissa | Bachay se kya karwana hai |
| --- | --- |
| 10 tasveerein | Tasveer ko dekh kar naam bolay. Apple, ball, cat, dog, fish, car, book, milk, sun aur house. Urdu profile par pehla jawab سیب hai. |
| 5 alfaaz | Sun kar dohraye. Milk, book, mango, banana aur ball ya profile ke mutabiq in ke Urdu alfaaz. |
| 5 awaazein | Aa, ee, oo, ma aur ba ki naqal kare. |

**Koshish aur waqfa** — Har item ki 3 koshishein hain. Mic 6 second tak sunta hai. Permission, mic ya model ki kharabi se koshish kam nahi hoti. Pause, app background ya consent wapas lene par recording rukti hai. Adhoori recording ka late result nazarandaz hota hai. Har koshish ke baad local save hota hai. Save fail ho to **Retry saving** se bacha jawab dohraye baghair dobara save kar sakta hai.

**Score** — Sahi aur yaqeen se pehchane gaye ghalat jawab score mein aate hain. Agar 10 sawalon mein 6 sahi, 2 ghalat aur 2 unclear hon to 6 ÷ 8 = **75%** hai. Skip, kam confidence aur khamoshi score se bahar hain. Sab jawab unclear ya skip hon to koi score ya kamzori report nahi hoti. Mukammal jaizay ke baad 30 din ka rule phir bhi lagta hai. Purane v1 drafts parent marking se mukammal honge. Purane results ka score nahi badla. Tabdeeli ka hisaab sirf ek hi version aur zaban ke jaizon mein hota hai.

**Result** — Teenon hisson ke charts, practice ke alfaaz aur awaazein, bolna shuru karne ka ausat waqt aur clarity ka andaza milta hai. Waqt mic khulne se pehli musalsal awaaz tak hai. Clarity pehchane huay lafz aur mutawaqqa jawab ki mushabihat par hai. Confidence awaaz aur text se lagaya gaya andaza hai. Inhein medical diagnosis ya pronunciation ka pakka saboot na samjhein. Phone par Whisper chalta hai. Record mein task ID, outcome, attempt count aur score ke qabil jawabon ki measurements hoti hain. Audio aur transcript save ya sync nahi hote.

**Goals** — Kam az kam 5 tasveeron ka score milay to naming ki rate ko 10 ke scale par round karte hain. 0–2 par 5 weekly words, 3–5 par 10, 6–8 par 15 aur 9–10 par 20 suggest hote hain. Kam data ho to 10 words. Umar 3–4 par 5, 5–6 par 10 aur 7 par 15 daily minutes. Ghalat jawab wali naming categories aur sounds se 3 tak topics suggest hote hain. Parent ke save kiye huay goals khud nahi badalte.

**Pehla game** — Baseline se mushkil alfaaz aur awaazon ki practice ko tarjeeh milti hai. Naye profile mein Sounds samait teeno games ka pehla level 1 hai. Pehle khel chukay bachay ki practice har game ke saved jawabon se tay hoti hai.

**Code aur tasdeeq** — [Screening UI](../frontend/src/modules/m01_onboarding/SpeechScreening.js), [mic control](../frontend/src/modules/m01_onboarding/baselineRecognizer.js), [score](../frontend/src/modules/m01_onboarding/baselineScoring.js), [speech map](../frontend/src/modules/m01_onboarding/speechMap.js), [server validation](../backend/src/models/speechBaseline.js) aur [screening checks](../frontend/__tests__/speechScreening.test.js). Simulated speech, PCM timing aur mock storage/API se local checks huay. English aur Urdu mein bachay ki asal awaaz, khaas taur par Urdu ki chhoti sounds, mic timing, airplane mode, doosray device par restore aur live sync ki tasdeeq baqi hai.

**Local checks · 27 December** — 94 frontend suites ke 1,318 tests aur 3 backend suites ke 53 tests pass huay. Badli hui frontend JS files ka ESLint aur Metro se Android development bundle bhi pass huay. Ye nateeje Phase 4 se pehle ke hain. Purana baseline se Level 2 kholne ka rule badal gaya hai.

**Screening ki database requirement** — V7 mein `sounds` skill allow hoti hai. Profile management ke liye section 2 mein v8 ki tafseel hai. Fresh database ka schema update hai. Purani API naya speechSchema accept nahi karegi. Us waqt tak naya data local rehta hai.

### Learning goals ka istemal · 27 December 2026

- **Daily practice time** — 5 se 30 minute aur haftay mein 1 se 7 din chunein. Misal ke taur par subah 5 aur shaam 5 minute ke completed speech rounds mil kar 10 minute poore karte hain. Goal mein adhoora round, balloon aur menus ka waqt shamil nahi. Dashboard ke aam activity totals mein adhoori practice bhi aa sakti hai. Game ka rest rule alag hai.
- **What to practise** — Objects, animals, food, colours aur sounds mein se 1 se 3 topics chunein. Child Mode mein mutaliqa games par **Try this** aata hai. Sirf Animals chunein to “What is this?” ki 6 mein se 4 tasveerein janwaron ki aur 2 doosri hoti hain. Ye taqseem app ka design faisla hai. Break ke baad asaan round pehle jaisa hai.
- **Apna goal** — Topic chun kar us ka naam, target aur schedule set karein. Misal ke taur par Animals ke liye “Ghar ke janwar” likhein, 2 items, 3 relevant sessions har haftay aur 4 haftay chunein. Ginti chune huay topic se hoti hai. Naam likhne se game mein naye lafz shamil nahi hote. Ek topic ka ek goal hai. Topic hatane ke liye us ka selection hata kar Save goals karein.
- **Har goal ki muddat** — 1 se 12 haftay aur haftay mein 1 se 7 sessions ya din. Default 4 haftay aur 3 sessions ya din hain. Save ke lamhay se practice ginti hai. Har hafta shuru ki local tareekh se 7 calendar din ka hai. Plan banate waqt ka timezone offset rakha hai taake phone aur server ek hi deadline use karein.
- **Weekly words** — Har haftay 1 se 26 alag naam ka target rakh sakte hain. Har level par kam az kam 16 tasveerein aur 10 rang milte hain. Naye lafz bhi progress mein shamil hain. Ek hi lafz baar baar ya doosre game mein bhi sahi ho to ek baar ginte hain. Hint se sahi jawab chalta hai. Chhoti awaaz ya syllable ka apna sounds goal hai. Purane 26 se baray targets screen par 26 suggest hote hain. Save se pehle stored goal nahi badalta.
- **Skill** — Ek item ka credit tab milta hai jab do alag completed rounds mein bina hint aur ghalat jawab ke sahi ho. Unclear response ghalti nahi hai. Skill ki ginti poori muddat mein hoti hai. Har haftay chune gaye topic ke required sessions bhi poore hon. Ye practice ka rule aur defaults design ke faislay hain. M-06 ka level unlock aur clinical assessment alag hain.
- **Progress aur review** — Har completed round par [shared rules](../backend/src/shared/goalProgress.js) se dobara ginti hoti hai. Har haftay ki shart aur target poore ho jayein to Completed. Muddat khatam aur target baqi ho to Needs review. **Renew goal** se save par nayi muddat, **Close goal** se ginti band. Sirf edit karne se pehli start date rehti hai. Purani games ka record rehta hai. Alag goal revision history abhi nahi hai.
- **Naya jaiza** — Bachay ki zaban mein nayi scored screening par Parent Portal mein reminder aata hai. Learning goals mein parent apne targets rakh sakta hai ya active goals ke suggested numbers le sakta hai. Topics apni marzi se badalta hai. Save ke baad isi screening ka reminder hat jata hai. Nayi screening purana plan khud nahi badalti.
- **Offline aur restore** — Save pehle phone par hota hai. API ki tasdeeq mein ID, target aur poora schedule milaya jata hai. Purani app scheduled plan ko seedha overwrite nahi kar sakti. 200 recent sessions ke ilawa plan ke zaroori purane outcomes aur waqt ka chhota record rakha hai. Naye phone par sync se attempts bhi aate hain. Recording aur boli hui baat ka matn shamil nahi. Do phones se ek hi waqt edits ko merge karne ka hal baqi hai.
- **Rollout** — Owner ne v9 migration chala di hai. Is checkout mein v9 ka code [schema.sql](../backend/supabase/schema.sql) mein hai. Live Supabase ke schema mein `child_goals.plan` (JSONB) aur `replace_child_goals_v9` dono mile. Maujooda Render readiness check HTTP 200 tha. Naye backend ka deploy aur app update baqi hain. Metro restart karein kyun ke [metro.config.js](../frontend/metro.config.js) ab [shared rules](../backend/src/shared/goalPolicy.js) leta hai.
- **Tasdeeq** — Owner ne pehle Animals focus par 4/6 tasveerein phone par confirm ki thin. [Goals screen](../frontend/__tests__/GoalsScreen.test.js) aur [progress tests](../frontend/__tests__/advancedGoals.test.js) mein custom naam, duration, frequency, close, renew, local midnight, alag alfaaz, do rounds mein bina madad jawab, screening review, ek waqt mein save aur restore, aur 200 sessions ke baad progress check hui.

**27 December 2026 · Module 1 ki jaanch**

- Poori app mein frontend ke 95 suites ke 1,329 aur backend ke 3 suites ke 55 tests pass huay. In 1,384 tests mein baqi modules bhi shamil hain. Jest mein shared rules ka import, alag screens ka test setup, PIN aur profile version ki shart, aur alag alfaaz ki counting ke checks update huay. API tests mein Supabase ki jagah test data use hua.
- Badli hui frontend JS files mein ESLint errors nahi aaye. Android ka production JavaScript bundle 74 assets ke saath bana. Metro ne `@noble/hashes` aur `whisper.rn` ki files ke liye package exports ki warning di aur files seedha load kar lin.
- Temporary PostgreSQL (PGlite) mein pichlay schema par v9 do baar lagai aur naya schema alag se check kiya. Purane goals, 5 profiles ki limit, owner aur role ki pabandi, sounds ka schedule, purani app se overwrite ki rok, ghalat insert par rollback aur delete ke baad related records ki safai pass hui. Server ke roles locally banaye gaye aur UUID ke liye PostgreSQL ka built-in function use hua.
- Live Supabase mein koi test record nahi likha. Asal phone par English aur Urdu mic, OTP, offline se online sync aur doosray phone par restore ki tasdeeq baqi hai.

### Child Mode ki 4 activities

| Screen par naam | Bachay ka kaam | Aaj ka content |
| --- | --- | --- |
| What is this? | Bacha tasveer dekh kar apni profile ki zaban mein naam bolay. Card par dono naam dikhte hain, jaise rabbit aur خرگوش. | 3 levels mein 57 tasveerein. Har level par 3–4 saal ke liye 16, 5–7 saal ke liye 19. Janwar, khana peena aur rozmarra ki cheezen har level par hain. |
| Colours | **Say the colour** mein naam bolay. **Match by touch** mein upar wale rang se milta hua rang chunay. | Pehle 10 rang, phir umar ke mutabiq 12–14 aur Level 3 mein 16–20 rang. Urdu aur English dono naam dikhte hain. |
| Copy the sound | Doctor ko sun kar profile ki zaban mein dohraye. Play slowly se dheere sun sakta hai. | Sounds and words mein aa, ba-ba aur ball jaisi 18 mashqain hain. Pa aur pa-pa 4+ ke liye hain. Animals and nature mein billi, kutta, batakh, chiriya, baarish aur samandar ki lehron ke 18 targets hain. |
| Blow the balloon | Mic ke paas phoonk se balloon bhare. | 3 balloons, har ek par 2 stars. Ye extra game mic ki awaaz ki shiddat dekhti hai. Speech accuracy ya session minutes mein iski entry nahi banti. |

**Ek speech round** — Doctor pehle bolta hai. Jab listening ki lehar aaye, bacha bolay. Mic ki window 6 seconds tak hai. Dobara koshish ke liye **Tap and say it**, prompt dobara sunne ke liye replay aur aage barhne ke liye **Next word / colour / sound** hai. Aam round mein 6 prompts hain. Sahi jawab par 2 stars aur recorded hint ke baad sahi jawab par 1 star milta hai. 5 attempts ke baad bhi jawab clear na ho to app aage barhne deti hai. Aakhir mein **Play again** ya **Done** hai. Wapas Home ke liye bara shakhs exit button taqreeban 1.5 second daba kar rakhe.

**Ek asaan demo** — Urdu profile mein pehle سیب ki tasveer par “seb” bulwaye. Phir rang par “laal” aur imitation mein “maa” dohrwaye. Ye misaalein hain. App prompts shuffle karti hai. Jo tasveer aaye usi ka naam poochay. Bacha rukna chahe to game se bahar aa jayein. Automatic stress break ka intezar na karein.

**SRS ki mazeed practice** — Sounds ki dheemi replay aur chuni hui awaaz ki dobara practice local code mein hain. Sustained stress par game rukne, bina mic saans ki mashq, sukoon wali audio aur phir asaan game ka poora silsila phone par verify karna baqi hai.

SRS mein 5–10 minute ka pehla jaiza aur 2–5 minute ke chhotay rounds design ke andazay hain. Code mein aaj ke 30 speech minutes par rest screen aur long press se 10 extra minutes ka option hai. Ye timings medical hidayaat nahi hain.

## 4. Har functional requirement ka status

**H** ka matlab SRS mein High priority hai. **M** ka matlab Medium hai. “Bunyadi” ka matlab section 1 wala bunyadi flow hai. Har row ki aakhri column mein khula kaam ya zaroori tasdeeq hai.

### M-01 · Child profile, baseline aur goals

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-1 H | Child profile | Bunyadi | Account se link, naam, 3–7 saal, required language, picker, 5 ki limit, audio sample, edit aur PIN se delete. | Live v8 trigger, deployment aur phone par verification baqi. |
| FR-2 H | Baseline | Bunyadi | 20 tasks, local voice assessment, timing, clarity ka andaza, pause/resume, history, 30-day rule, chart, speech map aur pehle sound level ka rule. | Live sync, device par Urdu/English bachon ki accuracy aur level thresholds ki tasdeeq baqi. |
| FR-3 H | Personal goals | Bunyadi | Age aur baseline se suggestions, 5 tak goals, custom topic name, frequency, deadline, game focus, alag alfaaz, skill progress, renew, close aur screening review. | Deployment, live sync, real device par English aur Urdu flow aur thresholds ki tasdeeq. |

### M-02 · Doctor aur feedback

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-4 H | Doctor avatar | Adhoora | Naam aur waqt ke mutabiq greeting, wave, saans, palkein, bolna, sunna, sochna, hint par ishara, hosla aur khushi se sar hilana. Naam, background, outfit aur accessories har bachay ke liye alag save hotay hain. Ghalat combination highlight hota hai. | Sar murne par gesture ka code tayyar hai. Phone par detection ke 5 seconds ke andar reaction aur FR-14 ki eye-contact monitoring baqi hain. |
| FR-5 H | Doctor ki awaaz | Local code tayyar | Bachay ki zaban mein greeting, naam se hosla, tareef aur replay. Android par installed offline voice aur iOS par phone ki speech synthesis use hoti hai. Awaaz na milay to wohi jumla screen par rehta hai. | Urdu clips app mein shamil nahi hain. Dono platforms par airplane mode, naam ki adaigi, replay aur voice na milne ka flow verify karna hai. |
| FR-6 M | Positive reward | Local code tayyar | Sahi jawab par Doctor ka high-five, tareef, tick aur earned stars ki animation. Retry par hosla. Har bachay ka total aur har game ke stars Child Mode ke Star map par dikhte hain. | Phone par sahi jawab ke 1 second ke andar reward shuru hona, awaaz, Reduce Motion aur offline totals verify karein. |

**Child Mode ki greeting** — SRS teen auqaat batata hai. Exact hours ka faisla app mein [doctorGreeting.js](../frontend/src/modules/m02_avatar/doctorGreeting.js) mein hai. Phone ke local time par subah 5 baje, dopahar 12 baje aur shaam 5 baje se greeting badalti hai. Raat ko subah 5 baje tak shaam wali greeting chalti hai. Session ke shuru ki greeting replay par bhi wohi rehti hai. Wapas game se aane par greeting dobara khud nahi chalti. Daily limit par aaram ka message pehle aata hai.

**Parent Portal → Child settings → Doctor customisation** — Bachay ki profile chun kar [Doctor ki settings](../frontend/src/modules/m02_avatar/AvatarSettingsScreen.js) kholein. [Outfit aur accessories](../frontend/src/modules/m02_avatar/DoctorWardrobe.js) chunte hi preview badalta hai. White coat, blue ya green scrubs ke saath chashma aur stethoscope lagaya ya hataya ja sakta hai. SRS mein exact combination tay nahi hai. Is version mein cap sirf matching scrubs ke saath hai. White coat ke saath cap chunein to app dono options highlight karti hai aur Save se pehle scrubs chunne ya cap hatane ko kehti hai.

**Reset to default** se preview mein asal Doctor, white coat, stethoscope aur saada background wapas aate hain. Custom naam hat jata hai. Awaaz bachay ki profile ki zaban mein rehti hai. **Save** par settings pehle phone par lagti hain. Child Mode, screening aur games mein khulay Doctor ko bhi update milta hai. Artwork app mein shamil hai. Tasveer load na ho to asal Doctor aur preview mein message nazar aata hai. Purani profiles ka naam aur background barqarar rehte hain. Sync par khaali local record server se restore ho sakta hai. Agar isi dauran parent naya look save kare to local choice barqarar rehti hai.

**Preview a wave → Hear greeting** se [Doctor ka salaam](../frontend/src/modules/m02_avatar/DoctorPreview.js) sunein. **Preview encouragement** ya **Preview a high five** par **Hear encouragement** dabayein. Controls parent ki zaban mein hain. Doctor bachay ka saved naam aur uski zaban use karta hai. Awaaz sirf button dabane par chalti hai. Preview mein mic aur camera band rehte hain. Pose profile mein save nahi hota.

**FR-5 ka flow** — Object naming, colours aur sounds ke har round mein pehli baar dobara koshish karwate waqt aur pehle sahi jawab par Doctor bachay ka naam leta hai. Baad ke jumlay chhotay rehte hain. Ye frequency app ka faisla hai. Balloon mein round ke aakhir par mic band hone ke baad tareef milti hai. Replay par wohi jumla sunai deta hai. Speech ke liye app naam kisi cloud service ko nahi bhejti. Naam wala jumla practice ke record mein save nahi hota.

**Awaaz na milay** — [Android module](../frontend/android/app/src/main/java/com/silentscreensyndrome/OfflineSpeechModule.kt) har jumlay se pehle zaban, [network ki zaroorat](https://developer.android.com/reference/android/speech/tts/Voice#isNetworkConnectionRequired()) aur [installation ka flag](https://developer.android.com/reference/android/speech/tts/TextToSpeech.Engine#KEY_FEATURE_NOT_INSTALLED) check karta hai. Parent preview se **Open voice installer** dabayein ya [phone ki speech settings](https://support.google.com/accessibility/android/answer/6006983?hl=en) dekhein. iOS par [Apple speech synthesis](https://developer.apple.com/documentation/avfoundation/speech-synthesis) ke liye Settings mein available voices dekhein. Voice install karne ke baad preview dobara dabayein. Urdu voice ki availability phone par depend karti hai. Is version ke liye Sound mein koi voice save nahi ki gayi.

**Phone par tasdeeq baqi hai** — Nayi Android build aur iOS app mein internet band karke English aur Urdu profiles se preview aur game chalayein. Replay ke dauran profile badalne, app background mein bhejne aur mic khulne par purani awaaz rukni chahiye. Baghair matching voice ke wohi text rehna chahiye aur game jari rehni chahiye.

**Tawajjoh ka ishara** — Parent Portal mein bachay ki **Consent & permissions** settings se optional camera allow karein. Object naming, colours aur sounds ke round mein Doctor haath hilata hai, sar halka sa jhukata hai aur phir tasveer ki taraf ishara karta hai. Mic band hone ke baad bhi sar mura ho to Doctor aik martaba bachay ki zaban mein narmi se bulata hai. Awaaz na mile to text aur gesture rehte hain. Balloon mein mic lagataar chalta hai, is liye sirf ishara hai. Jawab milne par uska normal result rehta hai. Isharay wali baari par sirf khamoshi ho to wohi sawal dobara milta hai aur miss nahi lagti.

**Timing ka faisla** — FR-4 detection ke baad 5 seconds ke andar animation maangta hai. Game ke sawal par sar 30° ya zyada side par 2.5 seconds rahe to Doctor aik baar haath hilata hai. Sar 16° ke andar aadha second saamne rahe to wapsi confirm hoti hai. Iske baad aglay musalsal turn par naya ishara foran shuru ho sakta hai. Camera ka signal tootne par timer dobara shuru hota hai. Sirf signal tootna ya replay dabana nayi wave ki wajah nahi banta.

**Awaaz aur pause** — Mic band ho aur Doctor pehle se na bol raha ho to tawajjoh ke liye awaaz ki request ja sakti hai. Aik game mein do aisi requests ke darmiyan kam az kam 15 seconds rakhe hain. Agar pehlay munasib mauqay par ye waqfa poora nahi hua to us baar sirf ishara rehta hai. Sar lagataar 12 seconds side par rahe to jawab ya recording roke baghair munasib waqt par pause hota hai. **Keep playing** se wohi sawal ya balloon wapas aata hai. Ye app ke timing faislay hain. Is waqfay se stress event ya parent alert nahi banta.

**Phone par FR-4 ka check** — Pehli wave ke baad aadha second saamne dekhein, phir 15 seconds ke andar dobara 2.5 seconds ke liye sar side par rakhein. Dono martaba detection se wave shuru hone tak ka waqt note karein. Awaaz ke waqfay, mic recording, aik hi turn par sirf aik wave aur chehra ghaib hone ka flow bhi check karna hai. Sar ka rukh sirf andaza hai. FR-14 ki aankhon ki simt wali monitoring baqi hai.

[DoctorCharacter.js](../frontend/src/modules/m02_avatar/DoctorCharacter.js) artwork dikhata hai. [doctorMotion.js](../frontend/src/modules/m02_avatar/doctorMotion.js) mein poses aur [useDoctorMotion.js](../frontend/src/modules/m02_avatar/useDoctorMotion.js) mein timing, screen focus aur Reduce Motion ka control hai.

**27 December 2026 · Game mein Doctor ka size** — [DoctorPrompt](../frontend/src/modules/m02_avatar/DoctorPrompt.js) mein speech games aur Blow Balloon ke dauran Doctor ki height 168 dp hai. 360 dp se kam chaurai par ya jab jumla Doctor ke upar aaye to height 144 dp hai. [Speech game](../frontend/src/modules/m03_games/SpeechGameScreen.js) mein chhotay jumlay ke neeche Next ka button Doctor ke saath rehta hai. Home greeting aur calming break ka size wohi hai.

**Phone par dekha gaya layout** — Khuli hui game mein Android ke layout se Doctor ka frame 152 × 256 se 200 × 336 pixels hua. Object ki tasveer dono martaba 396 × 396 pixels thi. Next ka button screen ki had mein tha. Doosri screen sizes, lambi hints aur Urdu ka layout alag se dekhna baqi hai. Is tabdeeli ke liye tests ya build nahi chalaye.

**Bachay ki baari** — Baseline aur speech games mein Doctor sawal bolta hai. Mic khulne par haath kaan ke paas aata hai aur lehar nazar aati hai. Mic band hone par jawab check karte waqt Doctor sochta hai. Munh ki harkat bolne ke dauran aik rhythm se chalti hai. Har lafz ke saath honton ki exact matching baqi hai. Screening mein koi naya clue ya reward shamil nahi kiya gaya.

**Aik hi sawal par madad** — Object Naming, Colours aur Sounds mein ghalat lafz ya khamoshi ke baad ye silsila chalta hai. Unclear recording madad ka level na barhati hai na pehle mili madad mitati hai. Camera se bulane wali baari ki khamoshi miss nahi gini jati.

| Koshish | Doctor ka response |
| --- | --- |
| Pehli miss | Sirf hosla aur dobara bolne ka mauqa. |
| Doosri miss | Doctor ishara karta hai. Tasveer ya rang ka clue milta hai. Chhoti awaaz ke liye honton ki harkat aur dohri awaaz ke liye taal ka ishara hai. |
| Teesri miss | Lafz ka pehla harf, chhoti awaaz ki practice ya dohri awaaz ka pehla hissa. |
| Chauthi miss | Doctor ke saath poora lafz ya awaaz dohrane ka mauqa. |
| Paanchwin koshish | Sahi jawab ab bhi reward le sakta hai. Tamam hints ke bawajood jawab na milay to Doctor jawab batata hai. **Next** se agla sawal aata hai. Isay `completed_with_support` aur 0 stars milte hain. Unclear recordings ki wajah se tamam hints se pehle limit aa jaye to nateeja `inconclusive` rehta hai. |

Bina hint ke sahi jawab par 2 stars, hint ke baad 1 star. Asset na milay to sirf hosla milta hai. [Local history](../frontend/src/modules/m03_games/sessionStore.js) mein `hintLevel` jawab se pehle ki madad aur `shownHintLevel` uske baad dikhayi gayi hint hai. Full support ka alag label aur nayi hint ki tafseel phone par hain. Cloud ko pehle ki tarah `hintLevel` hi jata hai.

**Child Mode → My games → Star map** — Upar sitaray aur total wale button ko dabayein. Map par chaar games ki tasveerein aur unke stars, stickers aur gold stars hain. Map aur My games dono se Trophy room khulta hai. Speech games mein current level aur band levels nazar aate hain. Tasveer dabane par wohi game uske current level par khulti hai. Back se games par wapas aate hain. Roz ka waqt poora ho to rest screen par map se game shuru karne ka rasta bhi band rehta hai.

**FR-6 aur UC-14 ka faisla** — [Round](../frontend/src/modules/m03_games/round.js) sahi jawab ke stars tay karta hai. [Game](../frontend/src/modules/m03_games/SpeechGameScreen.js) usi baari mein Doctor ka high-five, tareef aur 2 stars dikhati hai. Har 3 lagataar pehli koshish par khud sahi kiye huay speech sawalon ke liye aik extra star milta hai. Hint ke baad sahi jawab par 1 star milta hai. Ghalat jawab, khamoshi, unclear recording ya poori madad se sawal khatam hone par koi star nahi milta. Har prompt ki baari ka reward aik baar milta hai. Replay, Next, Done ya exit par dobara add nahi hota. Play again par naya round shuru hota hai aur total barqarar rehta hai. Balloon phatne par 2 stars milte hain. Us ka mic chalte waqt animation ke saath Doctor sar hilata hai aur round ke baad tareef karta hai.

**SRS ka hawala** — FR-6 ki table BR-14 aur BR-15 likhti hai. Chapter 3 mein ye difficulty aur prompt order ke rules hain. Reward ke liye BR-11, BR-12, BR-13 aur BR-19 ka tafseeli matn follow kiya hai. Animation 620 milliseconds ki rakhi hai. Ye design ki duration hai. Jawab judge hone se animation shuru hone tak ka waqt phone par naapna baqi hai. Reduce Motion on ho to sitaray aur ginti baghair harkat ke dikhte hain.

**Storage aur restore** — [Har sahi jawab](../frontend/src/modules/m03_games/useGameRewards.js) par phone mein total, aaj ke stars aur game ke stars aik saath save hote hain. Animation storage ka intezar nahi karti. Save fail ho to game mein message aur map load na ho to dobara koshish ka button milta hai. Purani installation ke jin stars ke saath game ka record nahi tha, woh **Earlier stars** mein shamil hain. [Naye phone par restore](../frontend/src/modules/m08_sync/syncService.js) ke liye synced speech sessions aur touch aur Balloon ke alag reward records istemal hote hain. Purane tap aur balloon rounds mein sirf stars save hotay thay.

**Phone par tasdeeq baqi hai** — Airplane mode mein aik sahi jawab, aik hint wala sahi jawab aur aik miss ke baad 3 stars check karein. Replay aur double tap se ginti badalni nahi chahiye. Play again, beech mein exit, app dobara kholne aur doosra profile chunne par har bachay ki alag ginti dekhein. Urdu aur English mein map, chhoti screen, Reduce Motion aur nayi installation par restore bhi verify karein.

### M-03 · Games aur rewards

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-7 H | Speech activities | Adhoora | Teeno speech games mein Urdu aur English naam saath aate hain. Animals and nature mein tasveer, clip aur profile ki zaban mein Doctor ki misaal milti hai. | Khamoshi par FR-7 aur UC-5 ka farq, audio ka expert review aur phone par tasdeeq baqi hain. UC-12 ka touch wala faisla neeche darj hai. |
| FR-8 M | Milestones | Local code | [Trophy Room](module-3-rewards.md), har completed round par sticker aur gold star, activity map, daily aur game badges aur parent history. Adhooray round mein sirf answer stars rehte hain. | SQL migration, deploy, offline restart, duplicate sync aur phone par tasdeeq. |
| FR-9 H | Level locking | Local code | [Levels](module-3-levels.md) mein pehli dafa Level 1, locked badge ka paigham, launch se pehle rok, har target ka hisaab aur Play again par naya level hain. | Thresholds ka review, migration, phone aur sync ki tasdeeq baqi hai. |

### M-04 · Phone par speech recognition

**28 December 2026 · Refactoring ke baad** — [Tabdeeliyan aur local regression](module-4-speech.md) mein frontend ki 110 suites ke 1,854 aur backend ki 3 suites ke 63 tests pass huay. Ye poore project ke counts hain. ESLint aur diff check bhi pass huay. Mic, Whisper aur database simulate kiye gaye. Nayi device accuracy aur latency ki measurement baqi hai.

**28 December 2026 · [Module 4 ka audit aur Phase 1–5](module-4-speech.md)** — Chapter 3 ki tables 3.11–3.14, UC-5/7/8, detailed BR-20 se BR-23 aur Appendix B.2 ko local code se milaya. [AI test plan](../frontend/src/modules/m04_speech_ai/AI_TEST_PLAN.md) mein TD-07 se TD-12 ki mapping durust ki. Teen speech games mein technical failure par usi sawal par Retry hai. Phase 2 mein bina transcript ke stars band hain. Phone aur backend mein unscored jawab accuracy se alag hain. Phase 3 mein Helper Mode par stars milte hain. Weekly Words ke liye app ka pehchana hua lafz, scheduled skill ke liye do alag mukammal rounds aur kam az kam 60 ka bina madad score chahiye. Dashboard aur report mein bina madad ke sahi jawabon ki ginti hai. [History restore](../frontend/src/modules/m08_sync/syncService.js) aur [30 din ke offline totals](../frontend/src/modules/m03_games/reportArchive.js) ke tests local Jest mein pass huay. Build, deployment aur phone measurement baqi hain.

**Phase 4** — Profile ki zaban par unprompted recognition, [fixed round policy](../frontend/src/modules/m04_speech_ai/speechPolicy.js), partial status aur [score ki tafseel](../frontend/src/modules/m09_dashboard/ClarityDetails.js) shamil hain. Existing database ke liye [SQL migration](../backend/supabase/module-4-partial-attempts.sql) backend se pehle lagani hai. Live SQL aur deployment ki tasdeeq baqi hai. Final cutoffs ke liye phone trials chahiye.

**Phase 5** — [Speech check · Dev](module-4-speech.md#phase-5-mein-phone-par-speech-check) ka code local hai. Parent PIN aur alag ijazat ke baad aik speech round ke automatic faislon ko sunne wale ke labels se milaya ja sakta hai. Quiet aur noisy room, network, skipped trials, coverage, full answers ki pehchan, ghalat jawab ki qabooliyat aur feedback ke waqt ka andaza milta hai. Check ki tafseel sirf memory mein hai. Game ki progress aur sync mamool ke mutabiq hotay hain. Build aur [phone ke nateeje](../frontend/src/modules/m04_speech_ai/AI_TEST_PLAN.md#4-device-check-in-a-real-game) baqi hain.

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-10 H | Private voice | Bunyadi | Consent, OS grant, memory mein PCM aur offline Whisper ka code hai. Screening aur games permission, missing frames aur model ki kharabi par attempt nahi lagatin. | Phone par permission wapas lene, mic handoff, noise filtering, offline use aur raw audio ke baghair storage aur network ki tasdeeq baqi hai. |
| FR-11 H | Urdu / English recognition | Adhoora | Profile ka model tamam games aur screening mein. Model ko jawab ka prompt nahi milta. Roman Urdu variants scoring ke liye hain. | Confidence andazay se hai. Dono zabanon mein target bachon par kam az kam 85% aur target 90% ki tasdeeq baqi hai. |
| FR-12 H | Clarity score | Adhoora | Dashboard par scored koshishon ka 0–100 score aur close answer ka status hai. BR-39 ke mutabiq mobile PDF mein har lafz ki average clarity hai. Khamoshi aur unclear ka score null hai. | Reference audio se pronunciation ka muqabla, validated thresholds aur phone evidence baqi hain. |
| FR-13 H | Foran feedback | Bunyadi | Listening waveform, silence par no-response aur visual/spoken feedback. Speech check mein aakhri voiced frame se feedback frame tak andaza hai. | Phone par asal display aur awaaz ki tasdeeq baqi hai. FR-13 aur PER-1 ki limits section 8 mein hain. |

**Maujooda speech evidence** — [M-04 README](../frontend/src/modules/m04_speech_ai/README.md) ke purane laptop results mein Urdu game words ke 75 clips par 85.3% aur English game words ke 447 zyada tar adult clips par 88.8% sahi lafz accept huay. Bachon ke English numbers par 82.7% tha. Ye mukhtalif sets par sahi jawab accept karne ki rates hain. Galat pronunciation bhi kabhi pass hui. Urdu bolne walay bachon ka in-game phone evaluation abhi documented nahi.

### M-05 · Camera aur expressions

**28 December 2026 · Refactoring aur integration** — [Camera session](../frontend/src/modules/m05_vision_ai/cameraSession.js) access sambhalta hai. [Observation stream](../frontend/src/modules/m05_vision_ai/observationStream.js) readings ki timing aur aakhri pause ka hisaab rakhta hai. [Game indicators](../frontend/src/modules/m05_vision_ai/useGameIndicators.js) future model ki optional summary sambhalte hain. M-07 ka kaam break ka faisla karna hai. [Sync](../frontend/src/modules/m08_sync/attentionSync.js) har batch se pehle permission dekhta hai. Permission badalne se dashboard purana jawab nazarandaaz karta hai.

[Integration tests](../frontend/__tests__/attentionFlow.integration.test.js) mein camera ki simulated readings par 12 second ka pause, iOS ka fractional waqt, offline retry, duplicate response, permission ki tabdeeli, logout aur delete ke baad jawab check kiye. [Dashboard](../frontend/__tests__/ParentDashboard.test.js) mein aik hi segment do martaba count nahi hota. [API tests](../backend/__tests__/api.test.js) mein 3 minute ke round mein 1 minute ka waqfa dono reports se minus hua. [Break ke tests](../frontend/__tests__/visionBreak.integration.test.js) mein banawati readings thin. In se model ki accuracy maloom nahi hoti.

**Game ka flow** — [Pause aur breathing](../frontend/src/modules/m02_avatar/AttentionControls.js) speech, colour touch aur balloon games mein camera ke baghair bhi available hain. Automatic attention pause ke liye camera chahiye. Manual pause recording cancel karta hai. Processing mein jawab poora hone diya jata hai. Continue se usi prompt, colour turn ya balloon par wapsi hoti hai. Try another game se game list khulti hai. Mukammal kiye turns ke stars aur partial speech attempts existing stores mein jate hain. M-06 mein adhoore round se level nahi badalta. [Practice time](../backend/src/shared/practiceHistory.js) aur goals mein resumed speech round ke waqfay shamil nahi. Screen time ki safety limit alag hai.

**Consent ka faisla** — Purani camera aur mood sharing permissions se attention history shuru nahi hoti. Parent PIN ke saath **Consent & permissions → Camera → Save attention insights** sirf phone ki history ke liye hai. **Sync attention insights** alag optional choice hai. Camera off se dono band hote hain. Pehle ki local-only history baad mein khud upload nahi hoti. Permission version badalne par purane pending totals local rehte hain. [Server](../backend/src/routes/syncRoutes.js) profile ownership, latest permission aur allowed fields dekhta hai. Tasveer, awaaz, landmarks, aankhon ya smile ki readings history mein nahi jate.

**Dashboard** — [Attention insights](../frontend/src/modules/m09_dashboard/AttentionInsights.js) mein har din ya haftay ka bar select kar sakte hain. Side par kam az kam 30° aur aadha second aik taraf rehne ko aik turn ginte hain. Wapsi ke liye aadha second 16° ke andar chahiye. Doctor ki wave aur automatic attention pause alag actual events hain. Manual break ko tension ya tawajjoh ka masla nahi ginte. Camera ki clear reading ke waqt ko focus percentage nahi kehte. Ye timing project ke faislay hain. FR-25 ka map tayyar hai. Asal percentages ke liye expression model darkar hai.

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-14 H | Expressions | Adhoora | Sar ka rukh, jhukao aur jahan mil sake aankhon aur muskurahat ki readings. Doctor ka ishara sirf sar ke side turn par hai. | Eye contact, TensorFlow.js, happy, confused aur frustrated labels aur mukhtalif roshni mein tasdeeq baqi hain. |
| FR-15 H | Stress score | Adhoora | [Recent readings ko zyada weight](../frontend/src/modules/m05_vision_ai/stressSignal.js) milta hai. Kam confidence, missing reading ya gap se silsila toot jata hai. Is version mein live stress score, mood summary aur emotional break band hain. | Model ka input, thresholds ki tasdeeq, boredom suggestion aur M-07 tak 3 seconds ki device timing baqi hai. |
| FR-16 H | Vision privacy | Device check baqi | Camera default off hai. Aik session speech, touch aur balloon activities ko serve karta hai. Turn off, consent revoke, pause, blur, profile change aur background par capture rokne ka code hai. | Native rebuild ke baad camera release, offline processing, memory aur storage aur network mein zero photos aur video ki tasdeeq baqi hai. |

**Camera ka data** — [Android](../frontend/android/app/src/main/java/com/silentscreensyndrome/AttentionCameraModule.kt) CameraX aur ML Kit use karta hai. [ML Kit ke frontal range](https://developers.google.com/ml-kit/vision/face-detection/face-detection-concepts) mein aankhein khuli hone aur muskurahat ka andaza mil sakta hai. [iOS](../frontend/ios/SilentScreenSyndrome/AttentionCamera.m) AVFoundation aur Apple Vision se sar ke available angles deta hai. [Adapter](../frontend/src/modules/m05_vision_ai/cameraAdapter.js) missing value ko khali rakhta hai. Frame, chehre ke points aur child ID camera se app ya server ko nahi bheje jate. Temporary token, waqt, status aur limited numbers hi app tak aate hain.

**UC-9 aur UC-10** — Har 250 ms par zyada se zyada aik reading. Koi chehra na ho, aik se zyada hon, reading purani ho ya 900 ms ka gap ho to timer toot jata hai. 2 seconds tak signal kharab rahe to game mein halka sa notice aata hai. Lagataar aik hi taraf 2.5 seconds par wave, 12 seconds par munasib waqt mein attention pause aur aadha second samne dekhne par wapsi. Pause mein camera rukta hai. Naya round purani wave ya pause carry nahi karta. Game mein camera manually band kar dein to dobara round khelne par bhi band rehta hai.

**SRS ki had** — CON-4 aur FR-14 ka model abhi pending hai. Appendix TBD-02 mein final model khula hai. Kam smile se stress nikalne wala purana formula hata diya hai. Confidence 0.70 aur recent signal ka weight har second aadha hona abhi design choices hain. Inki accuracy verify nahi hui. [Implementation aur device checklist](../frontend/src/modules/m05_vision_ai/README.md) mein tafseel hai.

**27 December 2026 · Game mein camera ka status** — Speech aur balloon game mein [camera ka status](../frontend/src/modules/m02_avatar/AttentionControls.js) progress aur stars ke upar rehta hai. Scroll karne par bhi nazar aata hai. Pehla fresh camera signal aane par **Camera on** aata hai. Camera shuru hote waqt ya chalne ke dauran **Turn off** is game ke liye camera rokta hai. **Camera off** ke saath parent ki consent, phone ki permission, purani app ya camera ki kharabi ka alag message aata hai. Parent **Child settings → Consent & permissions → Camera → Save permissions** se ijazat de sakta hai. Game khud permission nahi maangti. Local code ka review hua. Native build aur phone par UI ki tasdeeq baqi hain.

### M-06 · Difficulty aur personal practice

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-17 H | Difficulty badalna | Local code | [Shared rule](../backend/src/shared/levelProgress.js) mastery aur 3 lagataar sahi jawabon ke baad aik level upar, 2 kamzor rounds par aik neeche karta hai. Hints, review aur [Doctor ki raftaar](../backend/src/shared/difficultyPolicy.js) practice ke mutabiq hain. | BR-14 par level sirf rounds ke darmiyan badalta hai. Phone par timing aur thresholds ki tasdeeq baqi hai. |
| FR-18 M | Personal learning path | Local code | [Learning path](../frontend/src/modules/m06_difficulty/learningPath.js) 5 skills mein screening, active goals aur haal ki practice dekhta hai. Kamzor topic ko tarjeeh, baqi topics ko jagah aur parent ko review ka mashwara milta hai. | Bacha apni game chun sakta hai. Asli sessions mein tarjeeh aur variety ki tasdeeq baqi hai. |

### M-07 · Break aur parent alert

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-19 H | Automatic break | Adhoora | [Trigger](../frontend/src/modules/m07_intervention/shouldStartBreak.js) 10 seconds mein kam az kam 3 alag readings ka 8-second span aur har score kam az kam 0.65 dekhta hai. [Game pause](../frontend/src/modules/m03_games/useGameBreak.js) round ko memory mein rakhta hai. Der se aanay wala jawab score nahi hota. | Live model, signal ke baad 3 seconds ke andar break aur phone par progress ki tasdeeq baqi hai. App poori band hone par exact round restore nahi hota. |
| FR-20 H | Guided recovery | Adhoora | [Break screen](../frontend/src/modules/m07_intervention/CalmingBreakScreen.js) par Doctor 4 seconds andar aur 4 bahar ke 3 cycles, repeat, early exit, sounds aur bubbles deta hai. Aakhri fresh reading high ho to narmi se game khatam. Wapsi par pehle 3 asaan prompts aur phir pause menu hai. Missing reading ko unknown likha jata hai. | Live expression model aur phone par preview, playback, volume aur wapsi ki tasdeeq baqi hai. |
| FR-21 M | Parent ko alert | Adhoora | Doosri musalsal high readings par [server queue](../backend/src/services/breakAlerts.js), FCM aur APNs adapters, PIN ke baad in-app alert, offline dismissal, har bachay ke 5 minute ke alerts ka group aur [Dashboard history](../frontend/src/modules/m07_intervention/alerts/BreakHistory.js) ka code hai. | Model, SQL, deploy, provider credentials, iOS signing aur dono phones par asal delivery ki tasdeeq baqi hai. |

### M-08 · Offline aur sync

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-22 H | Offline play | Adhoora | Setup ke baad local games, bundled speech, baseline, goals aur calming audio. Har save huay speech turn aur touch ya balloon ke earned stars ki [recovery](../frontend/src/modules/m03_games/roundRecovery.js) hai. | Live expression model, airplane mode aur app achanak band hone ke baad phone par recovery ki tasdeeq baqi hai. |
| FR-23 H | Automatic sync | Adhoora | Save, reconnect, foreground, timer aur native background jobs. Do phones ki versions, server receipts, retry, 10% par battery pause aur per-child history ka [code](../frontend/src/modules/m08_sync) hai. | Supabase aur SRS ka farq, SQL aur deploy, 2 phones, background timing aur 60 seconds ka target verify karna baqi hai. |

### M-09 · Parent ki progress

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-24 H | Vocabulary | Code tayyar | [Words](../frontend/src/modules/m09_dashboard/VocabularyInsights.js) mein pehli dafa sahi lafz, weekly chart, category aur date filters, lafzon ke scores, Urdu aur English ki awaazen aur Day 1 se muqabla. | Purani history ki restore aur dashboard aur report ke numbers phone par milana baqi hai. |
| FR-25 M | Mood map | Adhoora | [Mood](../frontend/src/modules/m09_dashboard/MoodInsights.js) mein consent, asal readings ka hisaab, teen percentages, stress breaks aur session ki tafseel. Bina readings ke paigham aur permissions ka link. | M-05 ka expression model, asal sessions aur parents ke saath samajh mein aane ki tasdeeq baqi hai. |
| FR-26 M | Activity log | Code tayyar | [Activity](../frontend/src/modules/m09_dashboard/ActivityInsights.js) mein rozana waqt, 7 aur 30 din ka muqabla, game ke filters, completed lessons ki tafseel aur tareekh ke saath goal badges. | SQL, purani history, do phones par renewal aur purane records ka waqt check karna baqi hai. |

### M-10 · Reports aur sharing

| ID | Kaam | Status | Code mein kya mila | Abhi kya baqi hai |
| --- | --- | --- | --- | --- |
| FR-27 H | PDF banana | Code tayyar | 7, 14, 30 din, on-device generation, preview, regeneration, missing data, storage error aur retry. Purani synced history aur local practice milti hain. | Asal database se har session milana, 5 seconds ka proposed target, interrupted write aur storage full ki tasdeeq. |
| FR-28 H | Report ka content | Code tayyar | A4 par logo, charts, goals, monthly summary, session log, Urdu aur English lafz, accuracy, average clarity, Day 1 levels aur comparable screenings. Optional mood aur stress breaks. | Urdu aur lambi tables ka device aur print review. Asli mood values ke liye M-05 model abhi baqi hai. |
| FR-29 M | PDF share karna | Code tayyar | Preview se WhatsApp, email, print, save aur general file share. Per-child action history aur unavailable option ka alternate. | Doosray phone par PDF, chooser cancellation, printer aur PIN relock verify karein. Handoff delivery ka saboot nahi. |

**PDF ka rasta** — Mobile app apna PDF phone par banati hai. Purana server PDF renderer ASCII tak mehdood hai aur mobile preview mein use nahi hota. Server par printable Urdu HTML ab bhi alag endpoint par hai.

## 5. Chapter 3 ke 32 use cases

Ye table usi kaam ko user ke action ke hisaab se dikhati hai. FR aur UC ki ginti ko jama na karein. Ek game mein kai use cases saath chalte hain.

| Use case | User ya system ka kaam | Aaj ki surat-e-haal |
| --- | --- | --- |
| UC-1 | Profile banana | Add, edit, delete aur 5 profiles ki limit ka local code hai. Form ke liye FR-1 ki fields use ki hain. |
| UC-2 | Language select karna | Create/edit par preview aur practice language save ke baad apply hoti hai. Phone ki voice availability check karni hai. |
| UC-3 | Screening karna | 10 naam, 5 alfaaz dohrana aur 5 sounds ki voice screening aur results local code mein hain. Asal device aur live sync baqi. |
| UC-4 | Goals set karna | Screening ke saath ya baghair plan, custom topic, edit, remove, schedule aur dobara review ka local code hai. Dashboard se editor khulta hai. Save pe Parent Portal ki confirmation aur guided setup ka apna completion step hai. Difficulty ke higher content sets baqi hain. |
| UC-5 | Speech game khelna | Prompt, listen, retry, next, summary aur save hain. Live expression monitoring aur adaptive sequence adhoore hain. |
| UC-6 | Doctor ko customize karna | Naam, background, outfit, accessories, live preview, greeting, hosla, tareef, ghalat combination ki rehnumai aur reset shamil hain. Doctor ka aik character style hai. App bachay ki zaban ke mutabiq voice chunti hai. Alag voice select karne ka option nahi hai. |
| UC-7 | Awaaz phone par process karna | Mic se local model tak connection hai. Offline aur traffic checks baqi. |
| UC-8 | Pronunciation score | Lafz ki likhai se match aur level rules hain. Reference audio se reliable phonetic match baqi. |
| UC-9 | Chehra monitor karna | Permission ke baad games mein direction stream, camera band karne ka button aur missing sample handling shamil hain. Expression classification aur asli phone par tasdeeq baqi hai. |
| UC-10 | Stress nikalna | Formula hai. Real, fresh aur reliable signal ki zaroorat hai. |
| UC-11 | Object naming | 57 local tasveerein. Level aur umar ke andar active goals aur review ko tarjeeh milti hai. Dono naam, selected language ke accepted jawab aur hints hain. Phone par tasdeeq aur admin se naya content publish karna baqi hai. |
| UC-12 | Colour matching | [Dono tareeqay](module-3-colour-matching.md), teen levels, shades ke naam, Urdu aur English labels aur dashboard par alag ginti. Touch practice ki pehli choice isi phone par rehti hai. Device aur admin se content publish karne ka kaam baqi hai. |
| UC-13 | Sound imitation | 36 targets, dheemi replay, dobara koshish ke baad match, 7 din ka hisaab aur aik awaaz ki practice local code mein hain. Teen mukammal rounds ki had design ka faisla hai. Expert review, phoneme ki asal jaanch, admin se naya content aur device par tasdeeq baqi hain. |
| UC-14 | Reward lena | Pehli koshish par 3 lagataar sahi speech jawab ka bonus, daily badge animation, game badges aur parent dashboard par history shamil hain. Admin se reward rules badalna aur us ka error log baqi hai. |
| UC-15 | Hint lena | Do misses se shuru hone wali teen hints, phir poori madad aur dobara koshish ka record. Missing clue par hosla milta hai. Admin CMS mein missing asset ki report baqi hai. |
| UC-16 | Level adjust karna | [Learning & difficulty](module-6-difficulty.md) mein har game ki accuracy, hint wale prompts, response time aur saved rounds se har dastiyab faisla aur wajah nazar aati hai. Kam data par level nahi badalta. Parent PIN se isi phone par khula level fix kar sakta hai. Fixed round ka marker sync hota hai. |
| UC-17 | Break shuru karna | Manual break ke baad apna round. Automatic break mein nayi readings ka alag window hai. UC-17 ke normal pace aur FR-20 ke easy return mein farq hai. BR-28 ke mutabiq wapsi par pehle asaan activity chuni hai. Model aur asal device ki tasdeeq baqi hain. |
| UC-18 | Guided breathing | Doctor, circle, repeat, skip aur exit ke saath exercise ka mukammal ya adhoora hona phone par record hota hai. Ye bachay ki saans ka measurement nahi hai. |
| UC-19 | Soothing media | Parent Portal mein Rain, Birds aur Ocean waves ka preview aur har profile ki apni pasand hai. Default Rain hai. Break mein mute, narm tone ka fallback aur bubbles hain. 10 seconds ki foreground playback ko filhaal mukammal gina hai. Pehle bhi ruk sakte hain. |
| UC-20 | Parent alert | Sirf break ke dauran dobara musalsal high readings par check-in banta hai. Push mein naam ya readings nahi hotin. PIN ke baad apni profile ka record aur maujood round ki summary khulti hai. Provider ka qabool karna delivery ya read receipt ki tasdeeq nahi hai. |
| UC-21 | Data sync | Versions dekh kar badla data restore hota hai. Dono phones par edit ho to cloud ka saved plan ya Doctor aur zyada mehdood permissions rakhi jati hain. Adhoora upload aur retry Parent Portal mein hain. |
| UC-22 | Parent Portal | PIN aur background lock ke saath [5 minute ka inactivity lock](../frontend/src/navigation/useParentAutoLock.js) lagaya hai. SRS ne muddat tay nahi ki. Phone par tasdeeq baqi hai. |
| UC-23 | PIN verify karna | Account PIN, local hash, wrong-attempt lock aur password se reset ka flow hai. |
| UC-24 | Dashboard dekhna | Profile badalna, local data, refresh aur last sync ka waqt, empty state aur baseline ka rasta shamil hain. |
| UC-25 | Vocabulary chart | 30 din se shuru hota hai. 7, 30, 90 din ya sari history mein har bar ki tafseel aur kam data ka paigham hai. |
| UC-26 | Mood map | Range, percentages, session ka waqt, break aur alert ki tafseel ka code hai. Live readings model ke baad milengi. |
| UC-27 | PDF banana | Period, sections, storage aur empty state, actual PDF preview, edit aur nayi copy. |
| UC-28 | Data jama karna | Selected profile, merged history, invalid row exclusion, gap warning, summary, goals, vocabulary, comparison aur optional mood. |
| UC-29 | Report bhejna | Parent ki choice par PDF attachment, save, print aur sharing history. Summary text ka alag option. |
| UC-30 | Admin game content | Login, server par access check aur account events ka record hai. Game content ke drafts, add/edit/retire, bulk validation, publish, mobile sync aur content ki audit history baqi hain. |
| UC-31 | Admin word database | [Word API](../backend/src/routes/adminWordRoutes.js) mein English, Urdu, Roman Urdu, category, level, minimum age, synonyms, variants, phonemes, clues, reference audio, CSV/JSON import, drafts, validation, publishing, deactivation aur revision history hain. Published data ka mobile aur speech scoring se sync baqi hai. |
| UC-32 | Admin AI models | Admin login ka code hai. Speech models app mein bundled hain. Model upload ki permission, validation, version registry, staged rollout aur rollback baqi hain. |

**Mazeed bana hua kaam** — Intro ko dobara dekhna, email verification, sign in, logout, password recovery, account ka naam aur language edit karna, password change aur password se account deletion bhi code mein hain. Parent Portal mein child select, per-child consent aur sync ki status/retry screen hai. Login ko alag se 30th FR nahi gina gaya.

## 6. Business rules ki jaanch

Section 3.3 mein 44 rules hain. Neeche unhein ek hi qisam ke kaam ke mutabiq jama kiya hai.

| Rule | Code se kya samajh aaya |
| --- | --- |
| BR-1 se BR-3 | 3–7 saal, har parent ki 5 profiles aur har bachay ki ek editable zaban. FR-1 ke mutabiq language na dene par form aur API dono reject karte hain. |
| BR-4 se BR-6 | Naye guided setup mein baseline complete ya explicit skip ke baad goals aate hain. 3 baseline attempts aur 30-day recheck hain. Baseline se sound game ka pehla level set hota hai. Objects aur Colours Level 1 se shuru hote hain. |
| BR-7 se BR-8 | Setup aur Parent Portal mein weekly words, daily minutes aur 1 se 3 topics hain. Har completed session par progress, expiry reminder, renew aur close local code mein hain. Purani list pehli dafa edit aur save karne par schedule mein badalti hai. |
| BR-9 | Har bachay ka aik active Doctor hai. Naam, background aur outfit ke [rules](../backend/src/shared/avatarPolicy.js) phone aur API mein mushtarka hain. Appearance ka difficulty, scores ya screening data par asar nahi hai. |
| BR-10 se BR-13 | Objects, Colours aur Sounds par dono naam hain. UC-12 ki alag touch practice mein pehli sahi choice par aik dafa reward milta hai. Do misses par madad milti hai. |
| BR-14 se BR-16 | Umar aur level ke mutabiq prompts milte hain. Set khatam hone se pehle repeat nahi hota. Mastery aur 3 lagataar sahi jawab par agla level round ke baad khulta hai. Phonetic scoring ki tasdeeq baqi hai. |
| BR-17 se BR-19 | Per-child rewards, report disclaimer aur har lafz ka mastery rule hain. Mustaqil mushkil ki tafseeli observation baqi hai. |
| BR-20 se BR-23 | Screening aur games mein mic local hai. Ghair wazeh jawab aur khamoshi ke liye score khaali hai. Accuracy ke liye sirf score walay sawal gine jate hain. Urdu classic sounds ki routing aur age-based calibration baqi hain. |
| BR-24 se BR-27 | Camera opt-in, consent wapas lena aur 4 samples per second ka target hai. Stress ke liye alag valid expression signal aur device par privacy verification baqi hai. |
| BR-28 se BR-31 | Pause, breathing, offline playback, preview, per-child sound aur easy return ka code hai. Manual break phone par rehta hai. Parent alert ke liye alag off switch nahi hai. Push ke liye sharing consent aur OS permission chahiye. Baghair setup ke portal mein banner aur setup ka rasta hai. |
| BR-32 se BR-33 | Local encrypted save, HTTPS, har batch ki receipt aur kam battery par pause ka code hai. Interrupted uploads aur privacy ki phone par tasdeeq baqi hai. |
| BR-34 se BR-36 | PIN, lockout, background aur inactivity lock, profile ki ownership, waqt aur narm alfaaz. Last sync aur last updated alag hain. |
| BR-37 se BR-38 | [Mushtarka calculation](../backend/src/shared/learningHistory.js) mein pehli baar kam ya baghair madad sahi bolay lafz dashboard aur reports mein gine jate hain. Mood mein sirf ijazat aur readings wale sessions ka hissa gina jata hai. |
| BR-39 se BR-41 | Per-child summary, mood opt-in aur consent check, parent-initiated share/print, time aur channel ki local history. Temporary copy ki default expiry 24 ghantay hai. |
| BR-42 se BR-44 | Content publish validation, active word uniqueness, audit log, safe model rollout aur reference audio ka expert review baqi. |

## 7. Kahan result ghalat samjha ja sakta hai

1. **Camera ke baghair stress** — [visionMonitor.js](../frontend/src/modules/m05_vision_ai/visionMonitor.js) se fixed snapshots aur purani reading ko dobara emit karna hata diya hai. Chehra na milne ya sirf sar ka angle hone par koi stress number nahi banta. Pehle saved records ka source confirm kiye baghair unhein verified measurements na kahein.
2. **Practice aur accuracy** — [Shared rule](../backend/src/shared/speechScoring.js) aik sawal ki retries ko ikatha karta hai. Agar 4 sahi aur 2 unscorable hon to practice 6 aur accuracy 4/4 hai. Parent ki madad se qabool kiya jawab aur baghair attempts ke session totals machine accuracy se bahar hain. Jahan score ka data nahi hai, wahan percentage khaali rehta hai.
3. **Weekly Words aur game totals** — [Goal progress](../backend/src/shared/goalProgress.js) mein app ka pehchana hua lafz haftay mein aik baar gina jata hai. Hint ya retry par bhi Weekly Words ka credit mil sakta hai. [Server ki vocabulary](../backend/src/services/analyticsService.js) mein bina madad ke alag lafz hain. Aam game totals aur accuracy mein repeat sawal reh sakte hain.
4. **Level aur hint** — [Level rule](../backend/src/shared/levelProgress.js) har poore round mein har target ki pehli koshish dekhta hai, ghair wazeh recording skip hoti hai. [SpeechGameScreen.js](../frontend/src/modules/m03_games/SpeechGameScreen.js) objects aur colours ke IDs profile ki umar aur current level se leta hai. Parent reports mein hint ke saath ki gayi koshishein gini jati hain. Sirf hint dekh kar round chhorne ki tafseel local attempt mein rehti hai.
5. **Local stars aur report** — Partial round se answer stars milte hain. Touch aur Balloon ke naye reward records se period ke stars milte hain. In ka speech score, minutes aur level par asar nahi. Purane local stars aur bina sync huay records doosre phone par missing ho sakte hain.
6. **Bachay ka data** — [Storage adapter](../frontend/src/storage/protectedStorage.js) session token, cached profiles, permissions aur practice ki local values encrypt karta hai. Storage keys aur export ki hui PDF files is layer se bahar hain. Purani installation ki migration, logout, account switch, consent withdrawal aur temporary PDF cleanup ko asal data se pehle verify karein.

## 8. Quality, privacy aur device checks

Ye SRS section 3.4 ke targets hain. Code tabdeeli ke baad inka saboot alag record karein. Jahan source mein khuli kami hai, pehle woh theek ki jaye.

| ID | Kya check hoga | Maujooda surat |
| --- | --- | --- |
| REL-1 | Airplane mode mein games, speech, vision aur breaks | Offline speech aur calming sounds ka code hai. Live expression model aur airplane mode mein poore flow ki tasdeeq baqi hai. |
| REL-2 | 100 interrupted sync cycles mein bina server confirmation koi local record delete na ho | Server batch ke IDs aur bachay ki tasdeeq karta hai. Client ko poori receipt chahiye. 100 cycles ka saboot baqi hai. |
| REL-3 | Restart par 2 seconds mein aakhri saved state | Screening resume aur game ke saved turns ki recovery hai. Adhoori recording save nahi hoti. Phone par waqt measure karna hai. |
| USE-1 | 3 taps tak activity aur 5 mein se 4 users bina madad shuru kar sakein | Configured Home se short path hai. Single aur multiple profiles ke saath usability check baqi. |
| USE-2 | Child actions par icons aur contrast kam az kam 4.5:1 | Artwork aur icons lage hain. Urdu, large text, accessibility aur contrast measure karna hai. |
| USE-3 | Urdu/English switch par restart ya data loss na ho | Parent switch hai. Saved child ki language badalne ka poora flow baqi. |
| PER-1 | Speech khatam hone se feedback tak 1 second | FR-13 mein maximum 3 seconds aur ideal 100 ms se kam hai. Dono numbers record karein. |
| PER-2 | Required duration tak stress rehne ke 3 seconds ke andar break | Real source aur timed evidence baqi. |
| PER-3 | Quiet room mein Urdu aur English alag alag kam az kam 85%, FR-11 target 90% | Actual child game prompts, wrong answers, silence aur unclear attempts par evaluation baqi. |
| PER-4 | Internet lautne ke 60 seconds mein sync | Reconnect handler hai. Real network aur server delay measure karna hai. |
| PER-5 | Speech aur vision saath chalay to RAM 500 MB tak, 30 minutes mein battery 15% tak | Dono modules saath chala kar profiling baqi. |
| SEC-1 | Network mein raw voice aur face ke 0 bytes | Code mein intended local processing hai. Traffic aur local file inspection baqi. |
| SEC-2 | Child data local aur server par AES-256 encryption at rest | Local values ke liye AES-256-GCM, Android Keystore aur iOS Keychain ka code hai. Device, PDF cache aur deployed server ki tasdeeq baqi hai. |
| SEC-3 | Parent routes PIN ke peechay, 5 failures par temporary lock | Background aur 5 minute ka foreground lock hain. Reset aur alternate routes phone par check karne hain. |
| MNT-1 | M-01 se M-10 alag samajh aur check ho sakein | Module folders, helpers aur tests hain. Har integration independently testable hai ya nahi verify karein. |
| MNT-2 | Content agli sync par mile, app release ki zaroorat na ho | Admin word database mein publish karne ka code hai. Game sets aur media app ke saath bundled hain. Game content aur client sync baqi hain. |
| MNT-3 | Scoring, difficulty, stress aur sync ki core logic coverage kam az kam 70% | Test files hain. Is review mein coverage measure nahi hui. |
| POR-1 | Android 9+ par 2 devices aur iOS 13+ par 1 device | Android ka minimum SDK 24 hai. iOS project target 15.1 hai. iOS 13–14 ki requirement se farq hai. |

**Appendix E** — PR-01 aur PR-02 ke liye traffic aur storage, PR-03 aur PR-04 ke liye unauthorized account/PIN aur local protection, PR-05 ke liye PDF expiry, PR-06 ke liye parent-initiated share aur PR-07 ke liye offline proof chahiye. Asal bachay ki recording repo ya logs mein na rakhein.

## 9. SRS mein kin baaton ko clear karna hai

- **Numbering** — Section 3.2 mein UC-2 language aur UC-3 baseline hai. Appendix A mein UC-02 baseline aur UC-03 parent account likha hai. Section 3.3 sirf BR-1 se BR-44 define karta hai jabke FR aur UC tables mein BR-45 se aage bhi references hain. Is audit ne detailed UC aur rule ke asal matn ko tarjeeh di hai.
- **Baseline** — FR-2 parent checklist batata hai. UC-3 mein automatic voice assessment aur timing bhi hain. UC-3 ka permission exception camera ka zikr karta hai jabke FR-14 aur BR-24 camera ko optional rakhte hain. Nayi screening parent ki nigrani mein bina camera ke chalti hai. Is farq ko supervisor se clear karein.
- **Scoring aur difficulty** — FR-7 voice ke baghair progress rokta hai. UC-5 limited attempts ke baad inconclusive par aage jana allow karta hai. FR-9 aur BR-18 ki wajah se baseline se seedha Level 2 kholna hata diya hai. Mastery aur BR-14 ki 3 lagataar sahi jawabon ki shart dono lagti hain. [Thresholds](module-3-levels.md) app ke design ke faislay hain. Pehle se khula level aur aglay round ke liye asaan practice alag rakhi hain.
- **Colour Matching** — FR-7 aur BR-10 speech ke baghair progress rokte hain. UC-12 ka alternative flow bachay ko chhoo kar rang milane ki ijazat deta hai. Local faisla hai ke round se pehle mode chunein. Touch par mic nahi khulta. Iske stars bachay ko milte hain. Tap se speech score, minutes, goals ya agla level nahi milta. Is tafreeq ki supervisor se tasdeeq baqi hai.
- **Database** — CON-3, SI-2 aur FR-23 mein MongoDB Atlas hai. [db.js](../backend/src/config/db.js) aur [schema.sql](../backend/supabase/schema.sql) mein Supabase/PostgreSQL hai. Supervisor se approved architecture aur SRS ko ek jaisa karein. Is audit mein database migrate nahi kiya gaya.
- **Framework aur models** — Mobile React Native 0.88.1 hai. Backend Node/Express hai. SI-3 mein `react-native-tts` likha hai. App mein Android par [TextToSpeech](https://developer.android.com/reference/android/speech/tts/TextToSpeech) seedha use hota hai taake installed voice ki offline capability check ho sakay. iOS par `@mhpdev/react-native-speech` hai. Speech recognition ke liye `whisper.rn` hai. FR-14 mein TensorFlow.js hai. Design mein supported native runtime ka option bhi hai. ML Kit style adapter ki mojoodgi se actual detection sabit nahi hoti.
- **API aur data** — Proposed `/api/v1/children` aur `/api/v1/sync/events` ki jagah actual [server.js](../backend/src/server.js) mein `/api/profiles`, `/api/sync`, `/api/games`, `/api/interventions`, `/api/reports`, `/api/auth`, `/api/admin` aur health routes hain. Consent write POST hai. Admin word publishing aur word revisions ka code hai. Design mein speech map, model version per session, goal source/period aur revision history bhi hain. Speech map ab baseline ke derived records se banta hai. Goal ka schedule aur last reviewed assessment ID ab save hote hain. Goal revision history adhoori hai.
- **Appendix D** — TBD-01 final speech version, TBD-02 emotion model, TBD-03 scoring calibration, TBD-04 data aur PDF retention, TBD-05 notifications. Code mein stress settings ke comment mein TBD-04 likha hai. Appendix mein ye retention hai.
- **Documentation** — Implementation aur test chapters ko current build ke mutabiq update karein. [Pehle ke test cases](testing/chapter6-test-cases.md) aur [usability checklist](testing/usability-checklist.md) madadgar hain. Mock speech ya screen preview se actual device accuracy aur privacy prove nahi hoti.

## 10. Agla kaam aur uski tasdeeq

**27 December ka follow-up** — Fixed mood data hatane ka code tayyar hai. Phone par camera off, denied permission, missing face, purana data aur revoke ki surat mein koi naya mood score, summary, alert ya stress break na bane. Speech games available hon.

Uske baad ka proposed order hai. Ye planning hai, implementation ka record nahi.

1. **Child data ki hifazat** — Encrypted upgrade, account switch, consent withdrawal aur purani reports ki cleanup phone par verify karein.
2. **Speech aur calibration** — Phase 5 ke Speech check mein consent ke saath dono zabanon ke short sounds, lafz, false accepts, coverage, response delay aur offline sync phone par check karein. [Calibration guide](../frontend/src/modules/m04_speech_ai/AI_TEST_PLAN.md) mein data aur validation ka tareeqa hai.
3. **Guided setup aur baseline** — Local voice assessment aur pehla sound level jud gaye. Section 3 ka rollout aur dono zabanon mein phone verification baqi hain.
4. **Practice aur rewards** — Star map, hints, unlock, stickers aur Trophy Room ka phone par jaiza lein. Sounds ka expert review aur live sync ki tasdeeq baqi hai.
5. **Vision aur breaks** — Approved on-device model, optional camera, quality checks, sustained signal, real calming audio aur silent parent alerts. Stress ko sirf observation ke taur par dikhayein.
6. **Sync, dashboard aur reports** — Do devices ka data milayen. 200 se zyada sessions, offline recovery, Word list, Day 1, consent withdrawal, Urdu PDF, file sharing, print aur expiry ko phone par verify karein.
7. **Admin aur final evidence** — Pehle UC-31 ka database setup aur role permissions verify karein. Phir UC-30 ka game content, mobile sync aur UC-32 ka model rollout aur rollback. SRS ki matrix par browser, Android aur iOS results record karein.

### Demo aur acceptance checklist

| Scenario | Result jo verify karna hai |
| --- | --- |
| TD-01 se TD-06 | Valid 4-year English aur 5-year Urdu profiles save hon. Age 2, age 8, missing language aur khali naam reject hon. |
| TD-07 se TD-12 | Apple, mispronounced ball, سیب, unclear کتاب, silence aur denied microphone ke results alag hon. Audio phone se bahar na jaye. |
| TD-13 se TD-16 | Session aur stars save hon. Airplane mode mein round chale. Net aane par ek hi copy sync ho. |
| TD-17 se TD-18 | Report sahi child aur period ki ho. Sharing channel na ho to doosra option mile. |
| Baseline aur goals | 10+5+5, resume, skip, retry, 30-day recheck aur weak categories. Goals ke liye repeat word, hinted aur partial session, 2 independent rounds, week boundary, review, renew, close, restore aur 200 se zyada sessions check hon. |
| Camera aur consent | Off, denied, no face, old frame aur revoked permission par fake score na bane. Real sustained signal aur single spike alag behave karein. |
| Parent aur recovery | Do profiles, doosra account, wrong PIN, auto-lock, offline reopen, pending sync aur interrupted PDF ko check karein. |

### Code kahan dekhna hai

- **Navigation aur rules** — [AppNavigator](../frontend/src/navigation/AppNavigator.js), [constants](../frontend/src/utils/constants.js), [parent lock](../frontend/src/navigation/useParentAutoLock.js).
- **Profile se game tak** — [M-01](../frontend/src/modules/m01_onboarding), [M-02](../frontend/src/modules/m02_avatar), [M-03](../frontend/src/modules/m03_games).
- **Speech, vision, levels aur break** — [M-04](../frontend/src/modules/m04_speech_ai), [M-05](../frontend/src/modules/m05_vision_ai), [M-06](../frontend/src/modules/m06_difficulty), [M-07](../frontend/src/modules/m07_intervention).
- **Data aur report** — [M-08](../frontend/src/modules/m08_sync), [M-09](../frontend/src/modules/m09_dashboard), [M-10](../frontend/src/modules/m10_reports), [backend routes](../backend/src/routes), [models](../backend/src/models), [PDF generator](../backend/src/services/pdfGenerator.js).
- **Agli update ke liye** — Tareekh, FR/UC/BR, badla hua behavior, file aur check ka result likhein. Local code, phone par verified behavior, GitHub aur live deployment ko alag record karein.
