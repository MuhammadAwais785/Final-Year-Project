// UC-12. Level means the first level that includes a colour. Earlier colours
// remain available for review and existing ten-colour learning goals.
const { CHILD_AGE } = require('./childProfilePolicy');

const COLOUR_VERSION = 'v2';

function colour(level, id, swatch, en, ur, minAge = CHILD_AGE.MIN) {
  return { id, level, minAge, swatch, en, ur };
}

const colourItems = [
  colour(1, 'red', '#E53935', { accepted: ['red'], clue: 'It is the colour of a ripe tomato.' },
    { accepted: ['لال', 'سرخ'], roman: ['laal', 'lal', 'surkh'], clue: 'یہ ٹماٹر کا رنگ ہے۔' }),
  colour(1, 'blue', '#1E88E5', { accepted: ['blue'], clue: 'It is the colour of the sky.' },
    { accepted: ['نیلا'], roman: ['neela', 'nila'], clue: 'یہ آسمان کا رنگ ہے۔' }),
  colour(1, 'green', '#43A047', { accepted: ['green'], clue: 'It is the colour of grass and leaves.' },
    { accepted: ['ہرا', 'سبز'], roman: ['hara', 'sabz'], clue: 'یہ گھاس اور پتوں کا رنگ ہے۔' }),
  colour(1, 'yellow', '#FDD835', { accepted: ['yellow'], clue: 'It is the colour of the sun and a banana.' },
    { accepted: ['پیلا'], roman: ['peela', 'pila'], clue: 'یہ سورج اور کیلے کا رنگ ہے۔' }),
  colour(1, 'orange', '#FB8C00', { accepted: ['orange'], clue: 'It is the colour of a carrot.' },
    { accepted: ['نارنجی', 'مالٹا'], roman: ['narangi', 'malta'], clue: 'یہ گاجر کا رنگ ہے۔' }),
  colour(1, 'purple', '#8E24AA', { accepted: ['purple'], clue: 'It is the colour of grapes.' },
    { accepted: ['جامنی'], roman: ['jamni'], clue: 'یہ جامن کا رنگ ہے۔' }),
  colour(1, 'pink', '#F06292', { accepted: ['pink'], clue: 'It is the colour of a rose.' },
    { accepted: ['گلابی'], roman: ['gulabi'], clue: 'یہ گلاب کے پھول کا رنگ ہے۔' }),
  colour(1, 'black', '#212121', { accepted: ['black'], clue: 'It is the colour of the night sky.' },
    { accepted: ['کالا', 'سیاہ'], roman: ['kala', 'kaala', 'siyah'], clue: 'یہ رات کا رنگ ہے۔' }),
  colour(1, 'white', '#FFFFFF', { accepted: ['white'], clue: 'It is the colour of milk and snow.' },
    { accepted: ['سفید'], roman: ['safed', 'sufaid'], clue: 'یہ دودھ اور برف کا رنگ ہے۔' }),
  colour(1, 'brown', '#795548', { accepted: ['brown'], clue: 'It is the colour of chocolate.' },
    { accepted: ['بھورا'], roman: ['bhoora', 'bhura'], clue: 'یہ چاکلیٹ کا رنگ ہے۔' }),

  colour(2, 'grey', '#87909B',
    { accepted: ['grey', 'gray'], clue: 'Think of clouds before it rains.' },
    { accepted: ['سرمئی', 'سلیٹی'], roman: ['surmai', 'surmayi', 'slatey', 'saleti'], clue: 'بارش سے پہلے بادلوں کا رنگ سوچو۔' }),
  colour(2, 'turquoise', '#13C3BB',
    { accepted: ['turquoise', 'aqua'], clue: 'It is a mix of blue and green, like shallow sea water.' },
    { accepted: ['فیروزی'], roman: ['ferozi', 'firozi'], clue: 'اس میں نیلا اور ہرا دونوں ملے ہیں۔' }),
  colour(2, 'gold', '#D6A21C',
    { accepted: ['gold', 'golden'], clue: 'Think of a shiny medal for first place.' },
    { accepted: ['سنہری', 'سنہرا', 'سونے کا رنگ'], roman: ['sunehri', 'sunehra', 'sunheri'], clue: 'پہلی پوزیشن والے تمغے کا رنگ سوچو۔' }, 5),
  colour(2, 'maroon', '#781833',
    { accepted: ['maroon', 'burgundy'], clue: 'Think of the deep red colour of a ripe cherry.' },
    { accepted: ['عنابی', 'میرون', 'گہرا لال', 'گہرا سرخ'], roman: ['unabi', 'anabi', 'maroon', 'gehra laal', 'gehra surkh'], clue: 'پکی ہوئی چیری کا رنگ سوچو۔' }, 5),

  colour(3, 'light_blue', '#90D5FF',
    { accepted: ['light blue', 'sky blue', 'pale blue', 'baby blue'], clue: 'Imagine adding white paint to blue paint.' },
    { accepted: ['ہلکا نیلا', 'آسمانی', 'آسمانی نیلا'], roman: ['halka neela', 'halka nila', 'asmani', 'aasmani'], clue: 'نیلے رنگ میں سفید رنگ ملاؤ۔' }),
  colour(3, 'dark_blue', '#193A83',
    { accepted: ['dark blue', 'navy blue', 'navy', 'deep blue'], clue: 'Think of the sea where the water is very deep.' },
    { accepted: ['گہرا نیلا', 'نیوی بلیو'], roman: ['gehra neela', 'gehra nila', 'gahra neela', 'navy blue'], clue: 'سمندر کی گہرائی میں پانی کا رنگ سوچو۔' }),
  colour(3, 'light_green', '#AFDF83',
    { accepted: ['light green', 'pale green'], clue: 'Think of the first tiny leaves in spring.' },
    { accepted: ['ہلکا ہرا', 'ہلکا سبز'], roman: ['halka hara', 'halka sabz'], clue: 'بہار کی نئی کونپلوں کا رنگ سوچو۔' }),
  colour(3, 'dark_green', '#13533B',
    { accepted: ['dark green', 'deep green', 'forest green'], clue: 'Think of leaves in a shady forest.' },
    { accepted: ['گہرا ہرا', 'گہرا سبز'], roman: ['gehra hara', 'gehra sabz', 'gahra hara', 'gahra sabz'], clue: 'گھنے جنگل میں پتوں کا رنگ سوچو۔' }),
  colour(3, 'light_pink', '#FFC5DD',
    { accepted: ['light pink', 'pale pink', 'baby pink'], clue: 'Imagine a little red paint mixed into lots of white.' },
    { accepted: ['ہلکا گلابی'], roman: ['halka gulabi', 'halka gulaabi'], clue: 'بہت سارے سفید رنگ میں تھوڑا سا لال ملاؤ۔' }, 5),
  colour(3, 'dark_purple', '#47165F',
    { accepted: ['dark purple', 'deep purple'], clue: 'Think of the skin of a ripe aubergine.' },
    { accepted: ['گہرا جامنی'], roman: ['gehra jamni', 'gahra jamni'], clue: 'بینگن کے چھلکے کا رنگ سوچو۔' }, 5),
];

const colourIds = colourItems.map(({ id }) => id);
const coloursAtLevel = (level) => colourItems.filter((item) => item.level <= level);
module.exports = { COLOUR_VERSION, colourItems, colourIds, coloursAtLevel };
