# Module 3 · Object Naming

**28 December 2026 · Local implementation**

Chapter 3 ke FR-7, UC-11, BR-10 aur BR-15 se mutaliq pehla kaam. [Poora SRS audit](srs-audit.md) mein baqi requirements ka status hai.

## Bachay ka flow

1. **Child Mode → What is this?** par game bachay ka current level aur umar dekhti hai. Nayi profile ki Object Naming practice Level 1 se shuru hoti hai.
2. Aam round mein 6 alag tasveerein aati hain. Agar sirf Animals goal active hai to pehli selection mein 4 janwar aur 2 doosray topics ke liye jagah hoti hai. Screening aur pichli practice ke mushkil lafzon ka review isi umar aur level tak mehdood hai. Review se aakhri tasveeron ka intikhab badal sakta hai.
3. Misal ke taur par Level 2 par rabbit ki tasveer ke saath **rabbit** aur **خرگوش** dono nazar aate hain. Profile ki zaban ka naam bara hai. Doctor usi zaban mein sawal karta hai. English mein “rabbit” aur “bunny” dono chalte hain. Urdu ke liye “خرگوش” aur Whisper ki Roman likhawat “khargosh” ya “khar gosh” shamil hai.
4. Bacha mic khulne par naam bolta hai. Pehle wale hints, stars, Helper Mode aur summary ka flow jari hai. **Play again** par [naye level](module-3-levels.md) ke mutabiq round milta hai. **Done** se games ki screen par wapas aate hain.
5. Break ke baad chhotay asaan round mein pehli 16 tasveeron mein se prompts milte hain. Is round mein active goal ki tarjeeh apply nahi hoti.

## Har level ki tasveerein

| Level | 3–4 saal ke liye 16 tasveeron mein se misaalein | 5–7 saal ke liye 3 mazeed tasveerein |
| --- | --- | --- |
| 1 | Cat, apple, ball | Goat, peach, key |
| 2 | Rabbit, grapes, bottle | Zebra, pumpkin, ladder |
| 3 | Elephant, watermelon, umbrella | Rhinoceros, cauliflower, microscope |

Har level mein 6 rozmarra ki cheezen, 5 janwar aur 5 khanay peenay ki tasveerein sab bachon ko milti hain. Umar 5 se har topic mein aik aur tasveer milti hai. Agar umar missing ya ghalat ho to 16 wali list rehti hai. Umar se agla level unlock nahi hota.

BR-15 ke liye ye taqseem app ka design faisla hai. SRS mein har lafz ke liye umar muqarrar nahi hai. Bachon ke liye munasib mushkil, tasveer ki pehchan, Urdu ke maqami alfaaz aur Whisper se pehchan ki tasdeeq abhi baqi hai.

## Code aur data

- [Lafzon ki mushtarka list](../backend/src/shared/namingCatalog.js) mein 57 IDs, topics, levels, kam az kam umar, dono zabanon mein jawab aur ishare hain. Pehli 16 IDs pehle jaisi hain. Object Naming ki list v2 hai. [Game API](../backend/src/data/gameCatalog.js) mein Sound Imitation ki tabdeeli ke baad mushtarka version v4 hai. Level ki request par 19 entries aur har entry ki `minAge` milti hai. Baseline ki v1 list mein pehle wali 10 tasveerein hain.
- [Phone ki list](../frontend/src/modules/m03_games/objectNamingContent.js) bachay ki umar locally dekhti hai. [Game](../frontend/src/modules/m03_games/ObjectNamingScreen.js) aur [round ki screen](../frontend/src/modules/m03_games/SpeechGameScreen.js) eligible lafzon mein se sawal chunte hain. Is selection ke liye internet ki zaroorat nahi.
- [PromptCard](../frontend/src/modules/m03_games/PromptCard.js) dono naam alag text mein dikhata hai. Chhoti screen par doosra naam neeche aa sakta hai. Tasveer ka size aur Doctor ka layout pehle jaisa hai.
- [Phone ke goals](../frontend/src/modules/m01_onboarding/goalRules.js) aur [server ki skill list](../backend/src/models/skillPrompts.js) aik hi mapping istemal karte hain. Weekly words ki had 26 aur har topic ka target pehle jaisa hai. Naye IDs ka hisaab live reports mein lene ke liye backend ka yeh version bhi deploy hona chahiye. Database schema mein koi tabdeeli nahi hai.
- Is marhalay mein game ki tasveerein app ke saath milti hain. Admin se naye lafz publish karna baqi hai. Har lafz ki mastery aur Play again ka kaam [Phase 4](module-3-levels.md) mein hai. FR-7 aur UC-5 mein khamoshi ke rules ka farq [audit](srs-audit.md) mein darj hai. Is update mein attempt limit nahi badli.

## Tasdeeq

Code aur tasveeron ka review hua. Test cases mein dono labels, zaban ke hisaab se jawab, level, umar, goal, tasveer ka source aur API ki list shamil ki gayi. [Local regression](module-3-regression.md) pass hui. Build nahi chalaya. Naye code ko phone par ya live service ke saath verify nahi kiya.

Phone par pehle Urdu aur English profiles mein tasveer, dono naam, lamba lafz aur Next ki jagah dekhein. Phir internet band kar ke nayi tasveer, Doctor ka hint aur jawab ka flow dekhein. Naye backend ke saath sync ke baad dashboard aur weekly report ka count milana baqi hai.

## Artwork record

Built-in ImageGen se 41 nayi illustrations transparent PNG sheets mein banayi gayi hain. [play.png](../frontend/src/assets/child/play.png) painting style ke reference ke liye tha. [StoryPicture](../frontend/src/components/StoryPicture.js) mein har sheet ki rows baayein se daayein isi tarteeb se hain.

### Level 2 aur 3 ki sheets ke liye mushtarka prompt

```text
Generate one square production sprite atlas for a preschool picture-naming mobile game. This is a single transparent PNG with 16 isolated subjects carefully positioned on an invisible exact 4 column by 4 row grid of identically sized square tiles touching edge to edge. The app automatically crops every equal square. Use the supplied sheet only as a painting style and layout reference. All subjects must be NEW. Center each subject precisely at 12.5%, 37.5%, 62.5%, 87.5% of width and height. Keep EACH subject completely inside the middle 78% of its own tile, generous empty margins, including at the outer borders. One instantly recognizable single subject per tile. No visible grid, background, scenery, drop shadows, letters, numbers, emojis, words, labels, frames or logos. Painterly children's picture book style, realistic recognizable shapes with warm soft watercolor and fine colored pencil detailing, vibrant colors, softly rounded forms, clear silhouettes and friendly natural animals. No faces on objects or food. Each subject must be visible in full even ears and tails. In reading order, strictly these subjects from left to right.
```

[Level 2 · naming-2.png](../frontend/src/assets/child/naming-2.png) ke liye prompt ki aakhri lines

```text
Row one: sitting fluffy white rabbit with upright pink ears, cheerful brown monkey with curled tail, little green turtle with shell, standing brown horse.
Row two: green parrot with a curved red beak, single orange carrot with leafy top, bunch of purple grapes, one red tomato with green stem.
Row three: loaf of sliced white bread with golden crust, golden corn cob partially peeled in green husks, clear blue water bottle with screw cap and no label, sharpened yellow wooden pencil with pink eraser tilted diagonally.
Row four: teal round analog wall clock with hands and simple tick marks instead of numbers, simple wooden chair, classic bright diamond-shaped paper kite with a short bow tail, one red lace-up sneaker.
```

[Level 3 · naming-3.png](../frontend/src/assets/child/naming-3.png) ke liye prompt ki aakhri lines

```text
Row one: orange and black monarch butterfly with spread wings, friendly grey elephant with long trunk, full body spotted giraffe with long neck, smiling green crocodile with a long snout.
Row two: black and white penguin with orange feet, triangular wedge of red watermelon with green rind and black seeds, golden pineapple with green crown, one red strawberry with green cap.
Row three: one whole elongated bumpy green cucumber and two round slices of cucumber, a triangular sandwich with white bread lettuce tomato and cheese, open rainbow umbrella with a curved hook handle, blue bicycle with two full wheels.
Row four: pair of slightly open red handled scissors, a single blue toothbrush with white bristles angled diagonally, orange school backpack with front pocket, little yellow helicopter with top rotor and tail rotor.
```

### [Teenon levels ki mazeed tasveerein · naming-extra.png](../frontend/src/assets/child/naming-extra.png)

```text
Generate one square production sprite atlas for a preschool picture-naming mobile game. This is a single transparent PNG with 9 isolated subjects carefully positioned on an invisible exact 3 column by 3 row grid of identically sized square tiles touching edge to edge. The app automatically crops every equal square. Use the supplied sheet only as a watercolor painting style reference, ignore the number of cells in that reference. All subjects must be NEW. Center each subject precisely at 16.67%, 50%, 83.33% of width and height. Keep EACH subject completely inside the middle 78% of its own tile, generous empty margins, including at the outer borders. One instantly recognizable single subject per tile. No visible grid, background, scenery, drop shadows, letters, numbers, emojis, words, labels, frames or logos. Painterly children's picture book style, realistic recognizable shapes with warm soft watercolor and fine colored pencil detailing, vibrant colors, softly rounded forms, clear silhouettes and friendly natural animals. No faces on objects or food. Each subject must be visible in full even ears and tails. In reading order, strictly these subjects from left to right.
Exactly NINE subjects in a precise 3 by 3 arrangement:
First row: standing white goat with little horns and a beard, a single peach fruit with a green leaf and fuzzy pink-orange skin, one golden brass house key.
Second row: a standing zebra, a whole orange pumpkin with a short stem, an upright wooden ladder tilted slightly diagonally.
Third row: a grey rhinoceros with a big horn, head of white cauliflower with green leaves, a blue and silver microscope with eyepiece and slide stage.
```
