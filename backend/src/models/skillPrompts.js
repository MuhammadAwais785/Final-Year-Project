const { soundIds } = require('../shared/practiceCatalog');
const { colourIds } = require('../shared/colourCatalog');
const { namingBySkill } = require('../shared/namingCatalog');

module.exports = {
  ...namingBySkill,
  colours: colourIds,
  sounds: soundIds
};
