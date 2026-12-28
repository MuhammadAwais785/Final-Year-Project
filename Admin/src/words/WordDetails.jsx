import React from 'react'

export default function WordDetails({ word, t }) {
  return <>
    <div className="feature">
      <span>{t[word.category]} · {t.level} {word.level}</span>
      <h2 id="word-heading" lang="en" dir="ltr">
        {word.swatch && <i style={{ background: word.swatch }} />}{word.en.accepted[0]}
      </h2>
      <div lang="ur" dir="rtl">{word.ur.accepted[0]}</div>
    </div>
    <div className="detail">
      <div className="age"><span>{t.age}</span><strong>{t.years(word.minAge)}</strong></div>
      <h3>{t.accepted}</h3>
      <dl>
        {['en', 'ur', 'roman'].map(key => {
          const values = key === 'roman' ? word.ur.roman : word[key].accepted
          const urdu = key === 'ur'
          return <div key={key}>
            <dt>{t[key]}</dt>
            <dd lang={urdu ? 'ur' : 'en'} dir={urdu ? 'rtl' : 'ltr'}>
              {values.join(urdu ? '، ' : ', ') || '—'}
            </dd>
          </div>
        })}
      </dl>
      <h3>{t.hints}</h3>
      <div className="clues">
        <p lang="en" dir="ltr">{word.en.clue}</p>
        <p lang="ur" dir="rtl">{word.ur.clue}</p>
      </div>
    </div>
  </>
}
