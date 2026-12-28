# Module 2 · Doctor aur feedback

**27 December 2026** · Local workspace · Refactor aur automated testing

Parent **Child settings → Doctor customisation** mein selected bachay ka Doctor edit karta hai. Preview foran badalta hai. **Save** se pehle Reset bhi sirf preview mein hota hai. Save ke baad usi bachay ki screens nayi settings leti hain. Doosray bachay ki settings alag rehti hain.

## Code kahan hai

| Kaam | Files aur zimmedari |
| --- | --- |
| Parent editor, UC-6 | [AvatarSettingsScreen](../frontend/src/modules/m02_avatar/AvatarSettingsScreen.js) form dikhati hai. [useAvatarEditor](../frontend/src/modules/m02_avatar/useAvatarEditor.js) load, retry, draft, reset aur save sambhalta hai. [DoctorPreview](../frontend/src/modules/m02_avatar/DoctorPreview.js) aur [DoctorWardrobe](../frontend/src/modules/m02_avatar/DoctorWardrobe.js) preview aur outfit controls hain. |
| Local storage, BR-9 aur BR-19 | [avatarStore](../frontend/src/modules/m02_avatar/avatarStore.js) save aur restore ko har profile ke liye baari baari chalata hai. [useAvatar](../frontend/src/modules/m02_avatar/useAvatar.js) khuli screen par naya result dikhata hai. [createKeyedQueue](../frontend/src/utils/createKeyedQueue.js) ka alag instance avatar aur stars ke liye hai. |
| Shared validation aur API | [avatarPolicy](../backend/src/shared/avatarPolicy.js) naam, background aur outfit ke rules rakhta hai. [avatarNames](../backend/src/shared/avatarNames.js) mana kiye huay alfaaz check karta hai. [validateAvatar](../frontend/src/modules/m02_avatar/validateAvatar.js) parent ki zaban mein errors deta hai. [avatarValidator](../backend/src/services/avatarValidator.js) API input check karta hai. [profileRoutes](../backend/src/routes/profileRoutes.js) aur [ChildProfile](../backend/src/models/ChildProfile.js) guardian aur profile ke hisaab se read aur update karte hain. |
| Cloud sync | [profiles](../frontend/src/api/profiles.js), [pendingSync](../frontend/src/modules/m08_sync/pendingSync.js) aur [syncService](../frontend/src/modules/m08_sync/syncService.js) local aur server settings milate hain. Purana record jismein outfit nahi tha, naya Reset aur khaali storage teen alag halatein hain. |
| Doctor aur harkat, FR-4 | [ChildDoctor](../frontend/src/modules/m02_avatar/ChildDoctor.js), [DoctorAvatar](../frontend/src/modules/m02_avatar/DoctorAvatar.js) aur [DoctorCharacter](../frontend/src/modules/m02_avatar/DoctorCharacter.js) appearance dikhate hain. [doctorMotion](../frontend/src/modules/m02_avatar/doctorMotion.js) poses aur [useDoctorMotion](../frontend/src/modules/m02_avatar/useDoctorMotion.js) animation chalata hai. [doctorGreeting](../frontend/src/modules/m02_avatar/doctorGreeting.js) waqt aur naam se greeting banata hai. |
| Camera aur gesture, UC-9 | [cameraSession](../frontend/src/modules/m05_vision_ai/cameraSession.js) consent aur phone permission dekhta hai. [observationStream](../frontend/src/modules/m05_vision_ai/observationStream.js) har reading ki timing aur quality dekhta hai. [attentionController](../frontend/src/modules/m02_avatar/attentionController.js) wave, wapsi aur pause ka faisla karta hai. [attentionSession](../frontend/src/modules/m02_avatar/attentionSession.js) timer aur awaaz sambhalta hai. [useDoctorAttention](../frontend/src/modules/m02_avatar/useDoctorAttention.js) game ko camera se jorta hai. |
| Offline voice, FR-5 | [doctorVoice](../frontend/src/modules/m02_avatar/doctorVoice.js) purani line rokta aur timeout sambhalta hai. [clipPlayer](../frontend/src/modules/m02_avatar/clipPlayer.js) clip chalata hai. [offlineVoice](../frontend/src/modules/m02_avatar/offlineVoice.js) installed voice chunta aur completion dekhta hai. [Android bridge](../frontend/android/app/src/main/java/com/silentscreensyndrome/OfflineSpeechModule.kt) aur [iOS adapter](../frontend/src/modules/m02_avatar/deviceSpeech.js) phone ki voice se jortay hain. |
| Feedback aur stars, FR-6 | [round](../frontend/src/modules/m03_games/round.js) result deta hai. [speechTurn](../frontend/src/modules/m03_games/speechTurn.js) Doctor ki line aur gesture chunta hai. [useGameRewards](../frontend/src/modules/m03_games/useGameRewards.js), [RewardStars](../frontend/src/modules/m03_games/RewardStars.js), [rewardStore](../frontend/src/modules/m03_games/rewardStore.js) aur [ActivityMap](../frontend/src/modules/m03_games/ActivityMap.js) stars dikhate aur save karte hain. |

## Kya saaf kiya

- Khali folder ki purani `.gitkeep` aur `blockedWords.js` ki extra file hatayi. App, API aur tests mein naam ke rules ka aik hi source hai. Blocked words ki checking barqarar hai.
- Backend se unused name limits, backgrounds aur block list ke extra exports hataye. Shared policy mein asal limits aur rules maujood hain.
- Voice ke unused exports, `hasVoice`, duplicate default voice imports aur `useDoctorLine` ka unused return hataya. Voice install ya remove hone ka test ab asal playback request se hota hai.
- [Urdu clips ki list](../frontend/src/modules/m02_avatar/urduClips.js) abhi khaali hai. [Generation script](../frontend/scripts/make-urdu-voice.js) is file ko likhti hai aur player isay parhta hai. Phone par Urdu ke liye filhal installed offline voice chahiye. Voice na mile to text rehta hai.

## Khaas cases

- Double tap, load retry, Save fail hone ke baad retry, aur editor band hone ke baad purani request ka result.
- Save ke dauran read, cache cleanup, active screen par late read, aur local edit ke baad purana cloud restore.
- Mic recording ke waqt khamosh wave, camera off hone ke baad late sample, profile change par purani voice ka cleanup aur app background mein jaane par playback ka rukna.
- Helper Mode test ne [round](../frontend/src/modules/m03_games/round.js) mein FR-17 ka masla dikhaya. Agar pehle se aakhri slot mein aik missed word ho to doosra missed word ab usay replace nahi karta. Screen par maujooda sawal wohi rehta hai.

## Verification

React Native ke Jest preset mein app ki initial state function thi. Test setup mein foreground ko `active` rakha aur background ke alag cases add kiye. Helper Mode ke isolated screens ko child fixture diya. Calming Break test mein breathing circle aur Doctor ki animation ke mocks alag kiye.

| Local Jest run | Refactor se pehle | Refactor ke baad |
| --- | --- | --- |
| Frontend | 1,369 pass, 30 fail | 101 suites, 1,410 pass, 0 fail |
| Backend | 55 pass, 0 fail | 3 suites, 55 pass, 0 fail |

Ye poori app aur backend ke tests ki ginti hai. Dono folders mein `npm.cmd test -- --runInBand --silent --ci` chalaya. Module 2 aur us se judi frontend files aur tests par ESLint mein 0 errors aur 0 warnings aaye.

**Agla check phone par hai.** Airplane mode mein English aur Urdu preview chalayein, phir game mein mic aur camera ki baari dekhein. Head turn detect hone ke baad wave 5 seconds ke andar aur sahi jawab judge hone ke baad reward 1 second ke andar shuru hona chahiye. Camera off karne par late gesture na aaye. App dobara khol kar stars aur Doctor ki settings dekhein. Internet wapas aane par live sync alag verify karein.

Jest mein camera, microphone, native speech aur server ke bahari connections ke test doubles thay. Is run mein native build, phone ki timing, live database, GitHub push ya deployment shamil nahi thay.
