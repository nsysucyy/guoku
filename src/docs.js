import money from './docs/money.js';
import life from './docs/life.js';
import politics from './docs/politics.js';
import follow from './docs/follow.js';

export const SPEED = {
  red: '最速件', blue: '速件', white: '普通件', yellow: '機密件', green: '質詢',
};
export const DOCS = [...money, ...life, ...politics, ...follow];
