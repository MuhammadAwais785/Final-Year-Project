import { hintText, makeWordItem } from './itemShape';

/**
 * Object Naming content (UC-11). BR-10: every target word has English and
 * Urdu script. Item shape is shared with colour matching (itemShape.js).
 */
export const makeItem = (id, icon, en, ur, level = 1) => ({ ...makeWordItem(id, en, ur, level), icon });

// خ is not acquired by 6;0 (Ambreen & To 2026), so درخت and بطخ also accept the word said with ک.
// ک for خ is our assumption: to confirm with a speech therapist.
export const OBJECT_NAMING = {
  version: 'v1',
  items: [
    makeItem('apple', '🍎', { accepted: ['apple'], clue: 'It is a red fruit that is crunchy.' }, { accepted: ['سیب'], roman: ['seb', 'saib'], clue: 'یہ لال اور مزیدار پھل ہے۔' }),
    makeItem('banana', '🍌', { accepted: ['banana'], clue: 'It is a yellow fruit with a peel.' }, { accepted: ['کیلا'], roman: ['kela', 'kaila', 'kayla'], clue: 'یہ پیلا پھل ہے جس پر چھلکا ہوتا ہے۔' }),
    makeItem('mango', '🥭', { accepted: ['mango'], clue: 'It is a sweet fruit that grows in summer.' }, { accepted: ['آم'], roman: ['aam'], clue: 'یہ گرمیوں کا میٹھا پھل ہے۔' }),
    makeItem('ball', '⚽', { accepted: ['ball'], clue: 'It is round and we kick or throw it.' }, { accepted: ['گیند', 'بال'], roman: ['gaind', 'gend', 'ball'], clue: 'یہ گول ہوتی ہے اور ہم اس سے کھیلتے ہیں۔' }),
    makeItem('cat', '🐱', { accepted: ['cat', 'kitty', 'kitten'], clue: 'It says meow.' }, { accepted: ['بلی', 'بلّی'], roman: ['billi'], clue: 'یہ میاؤں میاؤں کرتی ہے۔' }),
    makeItem('dog', '🐶', { accepted: ['dog', 'doggy', 'puppy'], clue: 'It says woof.' }, { accepted: ['کتا', 'کتّا'], roman: ['kutta'], clue: 'یہ بھوں بھوں کرتا ہے۔' }),
    makeItem('fish', '🐟', { accepted: ['fish'], clue: 'It swims in the water.' }, { accepted: ['مچھلی'], roman: ['machli', 'machhli'], clue: 'یہ پانی میں تیرتی ہے۔' }),
    makeItem('duck', '🦆', { accepted: ['duck'], clue: 'It says quack quack.' }, { accepted: ['بطخ', 'بطک'], roman: ['batakh', 'batak'], clue: 'یہ قیں قیں کرتی ہے۔' }),
    makeItem('bird', '🐦', { accepted: ['bird'], clue: 'It has wings and can fly.' }, { accepted: ['چڑیا', 'پرندہ'], roman: ['chirya', 'chiriya', 'parinda'], clue: 'اس کے پر ہوتے ہیں اور یہ اڑتی ہے۔' }),
    makeItem('car', '🚗', { accepted: ['car'], clue: 'It has four wheels and goes on the road.' }, { accepted: ['گاڑی', 'کار'], roman: ['gari', 'gaari', 'car'], clue: 'اس کے چار پہیے ہوتے ہیں اور یہ سڑک پر چلتی ہے۔' }),
    makeItem('book', '📖', { accepted: ['book'], clue: 'We read stories in it.' }, { accepted: ['کتاب'], roman: ['kitab', 'kitaab'], clue: 'ہم اس میں کہانیاں پڑھتے ہیں۔' }),
    makeItem('milk', '🥛', { accepted: ['milk'], clue: 'It is a white drink that helps us grow.' }, { accepted: ['دودھ'], roman: ['doodh', 'dudh'], clue: 'یہ سفید ہوتا ہے اور ہم اسے پیتے ہیں۔' }),
    makeItem('egg', '🥚', { accepted: ['egg'], clue: 'It comes from a hen.' }, { accepted: ['انڈا'], roman: ['anda'], clue: 'یہ مرغی دیتی ہے۔' }),
    makeItem('sun', '☀️', { accepted: ['sun'], clue: 'It shines bright in the sky.' }, { accepted: ['سورج'], roman: ['suraj', 'sooraj'], clue: 'یہ آسمان میں چمکتا ہے۔' }),
    makeItem('tree', '🌳', { accepted: ['tree'], clue: 'It has a trunk and green leaves.' }, { accepted: ['درخت', 'پیڑ', 'درکت'], roman: ['darakht', 'pair', 'ped'], clue: 'اس کے سبز پتے ہوتے ہیں۔' }),
    makeItem('house', '🏠', { accepted: ['house', 'home'], clue: 'It is where we live.' }, { accepted: ['گھر', 'مکان'], roman: ['ghar', 'gher', 'makan'], clue: 'یہ وہ جگہ ہے جہاں ہم رہتے ہیں۔' }),
  ],
};

export const objectItem = (id) => OBJECT_NAMING.items.find((i) => i.id === id);

export const objectItemIds = (level = 1) =>
  OBJECT_NAMING.items.filter((i) => i.level === level).map((i) => i.id);

export { hintText };
