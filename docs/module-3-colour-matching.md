# Module 3 · Colour Matching

**28 December 2026 · Local code**

[Project audit](srs-audit.md) mein FR-7, FR-9, UC-12 aur BR-10 se BR-15 ka status hai.

## Bachay ka flow

**Child Mode → My games → Colours** kholne par Doctor poochta hai ke kaise khelna hai. Bacha do mein se aik activity chunta hai.

- **Say the colour** mein bacha rang ka naam bolta hai. Doctor pehle sawal karta hai. Mic khulne par jawab dein. Agar Urdu profile hai to “ہلکا نیلا” ya “آسمانی” jaisa jawab chal sakta hai. English mein “light blue” ya “sky blue” chalta hai. Dono naam card par nazar aate hain. Hints, Helper Mode, stars aur speech summary ka pehle wala flow hai.
- **Match by touch** mein upar aik gol rang aur neeche 2 se 4 choices hoti hain. Doctor rang ka naam leta hai. Usi rang ki tile chhooein. Pehli ghalat choice ki jagah khaali rehti hai aur baqi tiles apni jagah rehti hain. Do alag misses ke baad sahi tile ka kinara mota ho jata hai. Sahi jawab par 2 stars ya hint ke baad 1 star milta hai. Aik sawal ke stars aik hi baar milte hain.
- **Next colour** se agla rang aata hai. Aam round mein 6 rang hain. **Play again** speech mode mein [updated level](module-3-levels.md) aur touch mode mein usi level par naya round deta hai. **Done → Colours** se mode dobara chun sakte hain. Calming break ke baad milne wala chhota asaan round pehle ki tarah seedha Level 1 ki speech practice hai.

## Levels aur umar

| Level | 3–4 saal | 5–7 saal | Round mein tarjeeh |
| --- | ---: | ---: | --- |
| 1 | 10 rang, 2 choices | 10 rang, 3 choices | Laal, neela, hara, peela aur baqi pehle wale rang |
| 2 | 12 rang, 3 choices | 14 rang, 4 choices | Grey aur turquoise, saath orange, purple, pink aur brown. 5 saal se gold aur maroon bhi |
| 3 | 16 rang, 4 choices | 20 rang, 4 choices | Halka aur gehra neela aur hara. 5 saal se halka gulabi aur gehra jamni bhi |

Choices ki ginti touch ke liye hai. Level par pehle se seekhay rang bhi mil sakte hain. Is se purane 10 rangon ke goals pehle level par bhi poore ho sakte hain. Naye level ke lagbhag 4 sawalon ko tarjeeh milti hai. Baqi mein pehle seekhay rang aur speech mein pichli practice ke mushkil rang aa sakte hain. Aik hi round mein set khatam hone se pehle sawal dobara nahi aata. Rangon ki taqseem aur 5 saal ki had design ke faislay hain. SRS mein har rang ki umar muqarrar nahi.

## Parent kya dekh sakta hai

**Parent Portal → Progress dashboard → Colour practice** mein data milne par do alag hisaab hain.

1. Guzray 7 din mein kin rangon ke naam bolne par dobara koshish ki zaroorat pari. Sirf completed speech rounds mein incorrect jawab ginte hain. Har rang ko har round mein zyada se zyada aik baar ginte hain. Khamoshi aur unclear audio ko is ginti mein shamil nahi karte.
2. Is phone par ab tak pehli tap par kitne rang sahi milay. Misal ke taur par 10 mein se 8 sahi thay. Agar do martaba neelay ki jagah hara chuna to ye jora bhi dikhega. Sirf pehli choice record hoti hai, chahe baad mein round adhoora reh jaye. Har list mein zyada se zyada 3 misaalein dikhati hain.

Touch ki ginti har bachay ke liye alag hai. Sirf rangon ki IDs aur ginti phone par save hoti hai. Profile ki safai ke saath ye record bhi hat jata hai. Touch ki ginti cloud, weekly report aur PDF mein nahi jati.

## SRS ka farq aur maujooda had

FR-7 aur BR-10 speech maangte hain. UC-12 ke alternative flow mein bachay ko bina bolay rang milane ki ijazat hai. Dono ko alag rakhne ke liye round se pehle mode chunta hai. Touch ke stars aur completion ka record [Phase 5](module-3-rewards.md) mein sync hota hai. Har rang ki tap ki tafseel local rehti hai. Speech accuracy, practice minutes, learning goals aur level unlock sirf speech rounds par chalte hain. Sirf tap karne se level nahi badhta. Is faislay par supervisor ki tasdeeq baqi hai.

Touch game mic nahi kholti. Child Mode ke liye pehle se maujood parent consent aur microphone permission ki shart barqarar hai. Camera ka optional control alag hai. App display ki brightness khud nahi badalti. Safed aur halkay rang ke gird boundary hai. Mukhtalif screens par rangon ka farq check karna baqi hai.

## Code aur rollout

- [Shared colours](../backend/src/shared/colourCatalog.js) aur [API](../backend/src/data/gameCatalog.js) mein har rang ka pehla level, minimum age aur manzoor naam hain. Sound Imitation ke baad API ka combined version v4 hai. Level filter mein pehle levels ka content bhi aata hai. Umar ka filter phone lagata hai. [Goal mapping](../backend/src/models/skillPrompts.js) ke liye naya backend deploy hona chahiye. Levels ke liye [Phase 4 ki SQL](module-3-levels.md) pehle chalayein.
- [Mode selection](../frontend/src/modules/m03_games/ColourMatchingScreen.js), [level selection](../frontend/src/modules/m03_games/colourContent.js) aur [jawab ki jaanch](../frontend/src/modules/m03_games/colourAnswer.js) alag hain. Aik jumlay mein do mukhtalif rang milne par jawab unclear rehta hai. Sirf “blue” se “light blue” ka credit nahi milta.
- [Touch game](../frontend/src/modules/m03_games/ColourTouchRound.js), [round ke rules](../frontend/src/modules/m03_games/colourMatchRound.js), [local record](../frontend/src/modules/m03_games/colourMatchStore.js) aur [dashboard](../frontend/src/modules/m09_dashboard/ColourPracticeCard.js) ki zimmedariyan alag hain.

**Tasdeeq** — [Local regression](module-3-regression.md) pass hui. Build nahi chalaya. Phone par Urdu aur English, dark aur light shades, kam roshni, double tap, pause, airplane mode aur dashboard ki tasdeeq baqi hai. GitHub push aur live deployment is kaam mein shamil nahi thay.
