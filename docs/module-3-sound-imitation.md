# Module 3 · Copy the sound

**28 December 2026 · Local code**

[Project audit](srs-audit.md) mein FR-7, UC-5, UC-13 aur BR-10 se BR-16 ka status hai. Naye flow ke tests, mobile build aur live sync abhi baqi hain.

## Bacha kya karega

**Child Mode → My games → Copy the sound** mein pehle game ka tareeqa chunein. Mode chunte waqt mic band rehta hai.

- **Sounds and words** mein pehle wali 18 mashqain milti hain. Level 1 par aa aur ma, Level 2 par ba-ba aur Level 3 par ball jaise lafz hain. Pa aur pa-pa ki practice 4 saal se hai.
- **Animals and nature** mein billi, kutta, batakh, chiriya, baarish aur samandar ki lehrain hain. Har level par 6 targets hain. Pehle tasveer ke saath chhoti clip chalti hai. Phir Doctor bachay ki zaban mein misaal bolta hai. Card par English aur Urdu dono hoti hain.

| Level | Bacha kya dohraye | English | Urdu |
| --- | --- | --- | --- |
| 1 | Aik awaaz | meow | میاؤں |
| 2 | Wohi awaaz do baar | meow meow | میاؤں میاؤں |
| 3 | Naam aur phir awaaz | cat meow | بلی میاؤں |

**Listen first** ke dauran pehle sunein. **Listening…** par Doctor ka bola hua jawab dohrayein. **Play slowly** clip aur misaal ko aam raftar ke 75% par chalata hai. Clip ke liye pitch correction on hai aur phone ki voice ki pitch setting wohi rehti hai. Replay se miss nahi lagti. App chhorne par recording rukti hai. Wapas aa kar mic ya replay dabayein. Agar clip load na ho to Doctor misaal bolne ki koshish karta hai. Agar phone mein offline voice na ho to card par lafz phir bhi dikhte hain.

Do misses ke baad pehla ishara aata hai. Agle isharay mein awaaz shuru karne ka tareeqa aur phir poori misaal milti hai. Sahi jawab par 2 stars aur hint ke baad 1 star milta hai. Paanch koshishon ki had par pehle wala UC-5 flow rehta hai. Summary mein har target ka behtareen score aur pehle miss ke baad pehchanay gaye jawab ka paigham hai. Ye isi round ki behtari hai.

## Parent kya dekhega

**Parent Portal → Progress dashboard → Sound practice** mein pichlay 7 din ke mukammal rounds ka hisaab hai. Har awaaz har round mein aik baar gini jati hai. Agar aik round mein pehle miss ho aur baad mein app pehchan le to woh round match hai. 2 / 3 ka matlab hai ke teen rounds mein is awaaz ka jawab score hua aur do mein app ne pehchana. Khamoshi, unclear audio, adhooray rounds aur sirf parent se manzoor kiye gaye jawab is ginti se bahar hain.

Agar aakhri 3 score walay rounds mein kisi awaaz ka match na ho to uska naam upar aata hai. Parent ko saath sunne aur agar fikr ho to speech aur language ke maahir se baat karne ka mashwara milta hai. App ka result pehchan ki ghalti se bhi badal sakta hai. Is se medical tashkhees nahi hoti.

1. Umar aur maujooda ya us se neeche ke level mein aati awaaz ke liye **Practise** dabayein. **Clear selection** se intikhab hata sakte hain.
2. Usi bachay ke **Copy the sound** mein ab us naam ki aik extra choice hai. Usay chunein. Pehle dheemi misaal, phir sirf target, phir aam raftar par poori misaal milti hai. Jawab teeno baar wohi hota hai.
3. Is round ke stars aur practice save hotay hain. Is se level nahi badalta. **Play again** par modes ki list wapas aati hai. Ye intikhab aik round ke liye app ki memory mein hai. Game shuru hote hi intikhab istemal ho jata hai. Profile, umar, zaban ya account badalne aur app ka process band hone par bhi hat jata hai.

7 din, 3 rounds, 75% ki raftar aur focus ki teen baariyan app ke design faislay hain. SRS exact numbers tay nahi karta. Normal rounds dono modes mein aik hi sound level istemal karte hain. Animals and nature ki practice se baseline ki pehli phoneme practice khatam nahi hoti.

## Code aur hadain

- [Shared content](../backend/src/shared/natureSounds.js), [game](../frontend/src/modules/m03_games/SoundImitationScreen.js) aur [offline audio](../frontend/src/assets/sounds/nature/) mein 6 original Sound effects hain. Har file 24 kHz mono WAV hai. Ye janwar ya qudrat ki misaal hai. Bolne ki misaal Doctor deta hai. Bachay ki recording generation ke liye nahi li gayi.
- [Doctor playback](../frontend/src/modules/m02_avatar/doctorVoice.js) aur [mic control](../frontend/src/modules/m03_games/promptCapture.js) pehle chalti awaaz khatam karte hain. [Nature scoring](../frontend/src/modules/m03_games/natureAnswer.js) mein Whisper ko pehle se jawab nahi bataya jata. App profile ki zaban ka local model aur manzoor spellings istemal karti hai. Do hissay sahi tarteeb mein chahiye. Sirf awaaz ki bulandi par nature ka match nahi milta. Asal animal clip aur bachay ki recording ki acoustic similarity nahi naapte. Classic chhoti sounds ke purane model aur energy fallback ke rules apni jagah hain.
- [Dashboard](../frontend/src/modules/m09_dashboard/soundPractice.js) pehle se save kiye gaye results se hisaab banata hai. Audio ya transcript save nahi hota. Purane session mein zaban alag se record nahi hai. Zaban badalne par usi target ki dono zabanon ki koshishain ikatthi dikh sakti hain.
- [Session IDs](../backend/src/shared/soundSessions.js) mein aik awaaz ki practice ke liye `sound-focus-` prefix hai. Is se phone aur API sync ke baad bhi aise round ko level ke faislay se alag rakhte hain. Dono modes ke levels ke liye [Phase 4 ki SQL](module-3-levels.md) pehle chalayein. [API v4](../backend/src/data/gameCatalog.js) aur [goals](../backend/src/models/skillPrompts.js) ke liye updated backend pehle deploy karein. Baseline v1 hai.
- Chhay clips export ke baad suni gayi hain. Code aur changes padhe gaye hain. Automated cases likhe hain. Tests aur build nahi chalaye. Real phone par English aur Urdu ki pehchan, offline playback, audio khatam hone se pehle mic band rehna, slow replay, interruptions, profile badalna aur cloud restore check karna baqi hai. Reference audio ka speech specialist review, phoneme accuracy ki research aur admin ke zariye nayi clips dena bhi baqi hain.
