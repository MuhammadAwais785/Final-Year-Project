import React from 'react';
import { formatAccuracy } from '../../../../backend/src/shared/speechScoring';
import { promptName } from './ClarityDetails';
import { Pages } from './InsightControls';
import { INSIGHTS } from './insightText';
import { Detail } from './ProgressSections';

export default function PracticeTargets({ items, language }) {
  const t = INSIGHTS[language];
  return <Pages items={items} language={language} render={(item) => {
    const lang = ['en', 'ur'].includes(item.language) ? item.language : 'unknown';
    const word = promptName(item.id, lang === 'unknown' ? language : lang);
    return <Detail key={lang + '/' + item.id} language={language}
      label={[word, item.first && t.first, t.languages[lang]].filter(Boolean).join(' · ')}
      value={formatAccuracy(item, t.practice)} />;
  }} />;
}
