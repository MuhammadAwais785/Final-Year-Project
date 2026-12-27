# Module 3 · Phase 5 · Stickers, gold stars aur Trophy Room

28 December 2026 · [Local regression](module-3-regression.md) pass hui. Build, migration, deployment aur phone par tasdeeq baqi hai.

## Bachay ka flow

1. **Child Mode → My games** mein koi game kholein. Sahi jawab par aam tor par 2 stars aur hint ke baad sahi jawab par 1 star milta hai. Balloon phatne par 2 stars milte hain.
2. Speech round mein lagataar 3 sawal pehli koshish par khud sahi karne se teesray jawab par 1 bonus star milta hai. Is liye 6 aise sahi jawabon par 14 stars mil sakte hain. Ghalti, retry, hint, parent ki madad aur sirf awaaz ki energy se milne wala match bonus ka silsila rok dete hain. Kamaye huay stars rehte hain.
3. Poora round khelne par summary mein **1 sticker aur 1 gold star** milta hai. Ye koshish poori karne ka inaam hai. Koi jawab sahi na ho tab bhi completion ka inaam milta hai. Adhooray round mein sirf pehle se kamaye huay stars rehte hain.
4. **Play again** par naya round shuru hota hai. Aik hi round ka replay, Done, exit, screen dobara kholna aur sync retry doosra inaam nahi banate.
5. **My games → Trophy room** ya **My games → Star map → Trophy room** kholein. Map par har game ke stickers aur gold stars hain. Trophy room mein har sticker ki ginti aur baqi stickers ke liye game aur level dikhte hain. Back se pichli screen par wapas ja sakte hain.

## Sticker kahan milta hai

| Game | Level 1 | Level 2 | Level 3 |
| --- | --- | --- | --- |
| What is this? | Bunny | Turtle | Elephant |
| Colours mein awaaz se jawab | Butterfly | Kite | Umbrella |
| Copy the sound ke dono modes | Duck | Bird | Parrot |

Match by touch ka Paint box aur Blow the balloon ka Balloon sticker hai. Is tarah 11 alag stickers hain. Har baar usi level ka round poora karne par us sticker ki ginti barhti hai. Parent ki chuni hui sound practice aur break ke baad chhota round bhi poora karne par inaam milta hai. In se level unlock nahi hota.

## Badges aur parent ki history

- Roz 10 answer stars par aik daily badge milta hai. Poore games ki tadaad 1, 5, 10 aur 25 hone par alag badges milte hain.
- **Parent Portal → Progress Dashboard → Rewards & milestones** mein total gold stars, alag stickers ki tadaad, daily badges, aakhri 5 stickers aur tareekh ke saath badges ki history hai. Show more se purane badges dekh sakte hain.
- Har profile ki apni collection hai. Notifications dashboard par hain. Reward ka speech accuracy, learning goal ke score ya level se koi bonus taalluq nahi hai.
- FR-8 completion ka inaam maangta hai. UC-14 aur BR-11 se BR-13 jawab par milne wale stars ke liye hain. Daily target pehle se 10 tha. Bonus, sticker ki taqseem aur badge ki ginti app ke design ke faislay hain. Har learning goal ka alag badge FR-26 ka alag kaam hai.

## Data aur release

- [Shared policy](../backend/src/shared/trophyPolicy.js) saved rounds se collection banati hai. [Speech sessions](../frontend/src/modules/m03_games/sessionStore.js) ki 200 wali limit ke baad purane synced rounds ka chhota record rakha jata hai. Purane completed speech rounds history mein hon to sticker mil sakta hai. Sirf total stars se kisi game ki completion ka andaza nahi lagate.
- [Touch aur Balloon](../frontend/src/modules/m03_games/playRewardStore.js) ke liye profile aur round ID, mode, turns, stars aur end time save hote hain. Purane versions mein in rounds ki completion save nahi hoti thi. Nayi table mein audio, lafz ki transcript, tap ke jawabat ya tasveer nahi jati. Speech ke minutes, goals aur levels mein inhein shamil nahi karte.
- [Sync](../frontend/src/modules/m08_sync/syncService.js) network wapas aane par pending records bhejta hai. [API](../backend/src/models/PlayReward.js) parent ki ownership check ke baad har child aur round ki aik copy rakhti hai. Naye phone par sirf server tak pohanchay huay records restore ho sakte hain.
- History mein din round khatam hone ke waqt aur phone ke time zone se nikalta hai. Aadhi raat ke aar paar chalta round live counter se farq dikha sakta hai.
- Maujooda Supabase project mein pehle [Phase 4](../backend/supabase/phase-4-levels.sql) ka column hona chahiye. Phir SQL Editor mein [phase-5-rewards.sql](../backend/supabase/phase-5-rewards.sql) chalayein. Naye database ke liye [schema.sql](../backend/supabase/schema.sql) mein table bhi shamil hai. Is ke baad updated backend deploy karein aur phir frontend use karein.

## Tasdeeq baqi hai

Android aur iOS par Urdu aur English mein kam az kam aik completed aur aik partial round, retry, Play again, offline restart, profile switch, Reduce Motion, storage failure aur daily rollover check karein. Migration aur deploy ke baad repeated sync aur doosray phone par restore se game, dashboard aur server ki ginti milayein.
