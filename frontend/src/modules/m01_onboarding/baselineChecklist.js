/**
 * Baseline screening checklist (FR-2): everyday objects the parent asks the child to name.
 * The version is saved with every baseline so results stay comparable when the list changes.
 * BaselinePicture maps IDs to the bundled artwork. Icons are available as fallbacks.
 */
export const BASELINE_CHECKLIST = {
  version: 'v1',
  tasks: [
    { id: 'apple', icon: '\u{1F34E}', word: { en: 'apple', ur: 'سیب' } },
    { id: 'ball', icon: '⚽', word: { en: 'ball', ur: 'گیند' } },
    { id: 'cat', icon: '\u{1F431}', word: { en: 'cat', ur: 'بلی' } },
    { id: 'dog', icon: '\u{1F436}', word: { en: 'dog', ur: 'کتا' } },
    { id: 'fish', icon: '\u{1F41F}', word: { en: 'fish', ur: 'مچھلی' } },
    { id: 'car', icon: '\u{1F697}', word: { en: 'car', ur: 'گاڑی' } },
    { id: 'book', icon: '\u{1F4D6}', word: { en: 'book', ur: 'کتاب' } },
    { id: 'milk', icon: '\u{1F95B}', word: { en: 'milk', ur: 'دودھ' } },
    { id: 'sun', icon: '☀️', word: { en: 'sun', ur: 'سورج' } },
    { id: 'house', icon: '\u{1F3E0}', word: { en: 'house', ur: 'گھر' } },
  ],
};

// Shared by the result breakdown and the suggested focus skill.
export const AREA_OF_TASK = {
  cat: 'naming_animals', dog: 'naming_animals', fish: 'naming_animals',
  apple: 'naming_food', milk: 'naming_food',
  ball: 'naming_objects', car: 'naming_objects', book: 'naming_objects', sun: 'naming_objects', house: 'naming_objects',
};
export const NAMING_AREAS = ['naming_objects', 'naming_animals', 'naming_food'];
