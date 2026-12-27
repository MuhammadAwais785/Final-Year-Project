import { CHILD_AGE } from '../../utils/constants';

// Only use a saved, valid age for additional content or extra choices.
export function practiceAge(age) {
  return Number.isInteger(age) && age >= CHILD_AGE.MIN && age <= CHILD_AGE.MAX
    ? age : CHILD_AGE.MIN;
}
