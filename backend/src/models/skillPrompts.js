const { natureItems } = require('../shared/natureSounds');
const { colourIds } = require('../shared/colourCatalog');
const { namingBySkill } = require('../shared/namingCatalog');

module.exports = {
  ...namingBySkill,
  colours: colourIds,
  sounds: ['aa', 'ee', 'oo', 'ma', 'ba', 'pa', 'ba-ba', 'ma-ma', 'pa-pa', 'ta-ta', 'da-da', 'na-na',
    'word_ball', 'word_cat', 'word_dog', 'word_fish', 'word_milk', 'word_sun', ...natureItems.map(({ id }) => id)]
};
