# Module 3 · Phase 4 · Game ke levels

28 December 2026 ko local code mein tabdeeli hui. [Local regression](module-3-regression.md) pass hui. Phone aur live sync ki tasdeeq baqi hai.

## Bachay ko kya karna hai

1. **Child Mode → My games** mein tasveeron, rangon aur awaazon ke alag levels hain. Naya bacha teeno mein Level 1 se shuru karta hai. Baseline ke mushkil lafz pehli practice mein pehle aa sakte hain.
2. Locked badge par dabane se paigham aata hai. Game kholte waqt bhi [app](../frontend/src/modules/m06_difficulty/GameLevelGate.js) saved record se ijazat check karti hai. Is check ke baad hi game ka mic aur camera wala hissa khulta hai.
3. Aam speech round mein 6 prompts hain. Bacha Doctor ko sun kar khud jawab de. Hint, dobara koshish ya parent ki madad par bachay ko pehle ki tarah stars mil sakte hain.
4. **Copy the sound** mein **Sounds and words** aur **Animals and nature** dono ki practice karein. Dono buttons par alag progress hai. Agar sirf doosray mode ke targets baqi hon to summary uska naam batati hai. **Done** daba kar game dobara kholein aur woh mode chunein.
5. **Play again** par isi mode ka naya round phone par save ki hui progress se banta hai. Internet ka intezar nahi hota. Save ya history parhne mein masla ho to paigham aata hai aur pehle wala level chalta hai.
6. **Parent Portal → Progress Dashboard** mein har game ka current level, khulay levels, seekhay huay targets aur sahi jawabon ka silsila dikhte hain. **Practice details** se baqi targets aur aakhri 10 tabdeeliyan dekh sakte hain.

## Level ka faisla

[Shared rule](../backend/src/shared/levelProgress.js) aur [umar ke mutabiq targets](../backend/src/shared/practiceCatalog.js) phone aur backend dono istemal karte hain. FR-9, BR-14, BR-15 aur BR-18 ko saath lagaya hai. SRS mein 3 lagataar sahi jawab aur har lafz ke liye mastery ki shart hai. Neeche diye gaye doosray numerical cutoffs app ke design ke faislay hain. Ye bachay ki bolne ki salahiyat ka clinical jaiza nahi hain.

- Har target ke aakhri 4 aise rounds tak dekhein jin mein uska jawab score ho saka. Kam az kam 2 alag rounds mein khud sahi jawab aur kam az kam 70% accuracy chahiye. 2/2 aur 3/4 par shart poori hoti hai. 2/3 par aik aur sahi jawab chahiye.
- Aik round mein aik target ka sirf pehla wazeh jawab gina jata hai. Ghalti ke baad sahi retry pehli ghalti ko nahi mitati. Ghair wazeh recording skip hoti hai. Khamoshi, madad aur 60 se kam score wala accepted jawab mastery ka credit nahi dete aur lagataar sahi jawabon ka silsila rok dete hain. Sirf awaaz ki energy par milne wale 45 ya 55 points bhi isi mein aate hain.
- 6 prompts ka poora round aur kam az kam 3 alag scoreable targets zaroori hain. Adhoora round, break ke baad chhoti practice, parent ki chuni hui aik awaaz, touch matching aur kisi doosray level ka round level nahi badalte.
- Har target ki shart poori ho aur aakhir mein 3 lagataar sahi jawab hon to agla level khulta hai. Round ke darmiyan sawal ki mushkil nahi badalti. Rangon ke aglay levels mein pehle rang bhi shamil hain. Level 3 par isi shart se completion ka record banta hai.
- Lagataar 2 jaiz rounds mein 70% se kam sahi jawab hon to practice aik level asaan ho jati hai. Pehle se khula level khula rehta hai. Level 1 par parent ko practice aur goals dekhne ka mashwara milta hai.
- Session ki tarteeb aur pehle jawabon se level aur tabdeeliyan dobara nikali jati hain. Sirf round ka total ya bheja gaya level kafi nahi. Doosray bachay ka record aur duplicate session dobara nahi ginte.

## Purane accounts aur release

Pehle achhi baseline se Sounds ka Level 2 khul sakta tha. Ab FR-9 ke mutabiq us ke liye Level 1 ki practice chahiye. Agar purani history mein sirf totals hain ya pehle level ke jawab missing hain to Level 1 dobara dikh sakta hai. Is se stars aur purane sessions delete nahi hote.

1. Maujooda Supabase project ke **SQL Editor** mein [phase-4-levels.sql](../backend/supabase/phase-4-levels.sql) chalayein. Naye database ke liye [schema.sql](../backend/supabase/schema.sql) mein column shamil hai.
2. Is ke baad backend deploy karein aur phir updated frontend use karein. Purana backend naya field reject kar sakta hai.
3. Naye regular rounds mein `content_band` us waqt ki list ko mehfooz rakhta hai. 3 ka matlab umar 3, 4 ka matlab umar 4 aur 5 ka matlab 5 se 7 saal hai. Purane rounds mein column khali ho to maujooda umar ki list lagti hai.
4. Phone 200 sessions ki limit se bahar jane wale synced rounds ke zaroori nateeje alag rakhta hai. Restore mein attempts samait available pages parhe jate hain. Audio, camera frames aur transcript level ke record mein nahi jate.

## Tasdeeq baqi hai

- Naye profile par strong baseline, locked badge aur puranay route se Level 2 kholne ki koshish.
- Teeno games mein offline unlock, Play again, dobara app kholna, do kamzor rounds aur dobara upar jana.
- Android aur iOS par Urdu aur English, khamoshi, microphone ka masla, Helper Mode, storage failure aur profile switch.
- Migration ke baad cloud restore par phone, games API aur dashboard ki aik hi history se levels milana. Purane account aur 200 se zyada rounds wala case bhi dekhein.
- Response time ka asar, settings se parent ka manual override aur har evaluation ka alag durable log M-06 mein baqi hain. FR-8 ke stickers aur Trophy Room ka [Phase 5](module-3-rewards.md) local code mein shamil hai.
