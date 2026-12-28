# Module 6 | Dynamic Difficulty Adjuster

28 December 2026 · FR-17, FR-18, UC-16 aur BR-13 se BR-15, BR-18. Local implementation ka code review hua hai. Naye tests, live database aur phone ki tasdeeq baqi hain.

## Bacha kya dekhega

1. Child Mode mein **My games** khulega. Agar screening, haal ki practice ya active skill goal se kisi game ko tarjeeh milti hai to **Recommended for you** nazar aayega. Bacha baqi games bhi khel sakta hai. Roz ki play limit pehle ki tarah lagti hai.
2. **What is this?**, **Colours** aur **Copy the sound** ka apna level hai. Naya profile Level 1 se shuru hota hai. Baseline se practice ki tarteeb aur shuru ki raftaar mil sakti hai. Level kholne ke liye game ki practice chahiye.
3. Misal ke taur par agar janwaron ke naam mushkil hain aur list mein kafi tasveerein hain, to 6 mein se 4 tasveerein janwaron ki aur 2 doosre topics ki aa sakti hain. Chunao umar, level aur mode ki list tak mehdood hai. List khatam hone se pehle tasveer dobara nahi aati. Ghalat jawab par usi sawal ki retry alag hai.
4. Pehli khamoshi par retry mein Doctor sawal dobara suna sakta hai aur kam az kam 8 second deta hai. Usi sawal par 2 nakam koshishon ke baad maujood hint milti hai. Ghair wazeh recording ko ghalti nahi gina jata.
5. Poora round phone par save hone ke baad **Play again** naya plan leta hai. Internet ka intezar nahi hota. Har game ke pichlay 5 mukammal rounds mein se 2 tak mushkil targets wapas aa sakte hain. Baar baar mushkil hone wale target ko pehle rakha jata hai. Khud sahi jawab dene se us target ki pichli misses ki ginti reset hoti hai.

## Faisla kaise hota hai

- [Level rules](../backend/src/shared/levelProgress.js) phone aur API mein mushtarka hain. FR-17 ke aglay task ko BR-14 ki roshni mein aglay round ka task maana hai. FR-9 aur BR-18 ki [mastery shart](module-3-levels.md) bhi lagti hai.
- Kam az kam 3 alag targets ke qabil-e-faisla jawab aur 6 prompts ka poora round zaroori hai. Har target ke aakhri 4 jaiz jawabon mein kam az kam 2 baar khud sahi jawab aur 70% accuracy chahiye. Har target ki ye shart aur aakhir mein 3 lagataar sahi jawab hon to aik level upar jata hai. Level 3 par mastery ka record banta hai.
- Lagataar 2 jaiz rounds mein 70% se kam sahi jawab hon to aik level asaan hota hai. Khulay levels mehfooz rehte hain. Level 1 par parent ko goal review ka mashwara milta hai. Adhoora round, aik sound ki khaas exercise aur break ki chhoti practice level nahi badaltin.
- [Recent metrics](../backend/src/shared/difficultyPolicy.js) mein har game ke 5 tak haal ke rounds dekhe jate hain. Accuracy mein pehla wazeh, bina madad ka ghalat jawab ya kam az kam 60 score wala sahi jawab gina jata hai. Partial, khamoshi, parent ka faisla aur hinted jawab mastery nahi dete. Hint wale prompts ki ginti alag hai.
- [Learning path](../frontend/src/modules/m06_difficulty/learningPath.js) cheezon, janwaron, khanay, rangon aur awaazon ko alag dekhta hai. Jis skill ki baseline ho uska wazan naye jawabon ke saath kam hota hai. 3 jaiz jawabon ke baad us skill ke liye haal ki practice istemal hoti hai. Missing data par dash aata hai. Kamzor skill, repeated misses aur active goals se tarjeeh barhti hai. Games ki pichli bariyan bhi dekhi jati hain taake doosri skills ki practice jari rahe.

## Doctor ki raftaar

`responseMs` mic ki recording shuru hone se bachay ki awaaz ke pehle musalsal hissa tak ka andaza hai. Is mein Doctor ki line, Whisper ki processing aur network ka waqt shamil nahi hota. Aik target ka aik pehla wazeh, scored aur bina hint ka waqt liya jata hai. Agar 3 readings na hon to available screening ki 3 ya zyada scored timings use ho sakti hain. Dono jagah data kam ho to aam raftaar rehti hai.

| Ausat waqt | Doctor ki raftaar | Sunne ki had |
| --- | --- | --- |
| 3 second tak | 100% | 6 second |
| 3 se zyada aur 6 second tak | 90% | 8 second |
| 6 second se zyada | 80% | 10 second |

Ye timings aur practice ke cutoffs design ke ibtidai faislay hain. Inki phone par jaanch baqi hai. Waqt akela kisi level ko gira ya khol nahi sakta.

## Parent ka control

**Parent Portal → Child settings → Learning & difficulty** ya **Progress Dashboard** ka shortcut kholein. Har game ke stats, mushkil lafz, skill estimates aur round history dekh sakte hain. **Review learning goals** par suggested skill ka nishan aata hai. Goal badalna parent ka faisla hai.

- Khula hua level chunein, **Save practice levels** dabayein aur Parent PIN dein. Ye setting us bachay aur isi phone ki hai. Har dafa game khulne par khulay levels dobara check hote hain.
- Fixed practice se stars, timing aur review updates mil sakti hain. Automatic level, streak aur mastery mehfooz rehti hai. **Automatic** chunn kar PIN ke saath save karne par pehle ki progress se practice jari hoti hai.
- [History](../frontend/src/modules/m06_difficulty/DifficultyDetails.js) mein har dastiyab mukammal speech round ka faisla aur wajah dekh sakte hain. Is mein level na badalne, fixed practice aur kam data ke cases bhi hain. App saved jawabon se faislay dobara nikalti hai. Rules badalne par purani history ki tashreeh badal sakti hai. Purane records mein missing timings ka andaza nahi lagaya jata.

## Sync aur release

Game kholne aur **Play again** ka [aik hi rasta](../frontend/src/modules/m06_difficulty/nextDifficulty.js) hai. [Learning snapshot](../frontend/src/modules/m06_difficulty/learningSnapshot.js) se profile ke goals, screening aur saved progress milte hain. Home screen route mein sawalon ki list nahi bhejti. Round history ki poori list sirf parent ki screen khulne par banti hai.

1. Maujooda Supabase database mein [module-6-difficulty.sql](../backend/supabase/module-6-difficulty.sql) backend deploy se pehle chalayein. Naye database ke liye [schema.sql](../backend/supabase/schema.sql) mein ye columns shamil hain.
2. Updated backend deploy karein, phir naya frontend use karein. Purana backend naye fields reject kar sakta hai. Phone ki queue unsynced rounds ko retry ke liye rakhti hai.
3. [Sync payload](../frontend/src/modules/m08_sync/syncPayload.js) mein optional `responseMs` aur fixed round ka `manualLevel` marker jata hai. Audio, transcript, PIN aur is phone ki level setting is payload mein nahi jate. Doosre phone par history restore se automatic progress banti hai. Pehle se chal rahe phones par live updates ka naya channel shamil nahi hai.
4. Phone 200 full sessions ki had ke baad synced rounds ka mukhtasar record rakhta hai. Session ID aur attempt ki pehchan se duplicate entries dobara nahi gini jatin.

## Tasdeeq baqi hai

- [Difficulty rules](../frontend/__tests__/adaptiveDifficulty.test.js), [phone storage aur PIN](../frontend/__tests__/difficultyFlow.integration.test.js) aur [backend API](../backend/__tests__/api.test.js) ke cases likhe hain. Inhen abhi chalana hai.
- Android aur iOS par Urdu aur English awaaz, slow replay, mic timing, khamoshi, permissions, profile switch, ghalat PIN, offline restart aur sync ke baad level check karein.
- Live database par purani aur nayi history, dobara upload aur doosre phone par restore ke baad dashboard ko games se milayein.
