import React, { useState } from 'react'
import History from '../words/History.jsx'

export default function AccessHistory({ data, t, language, api }) {
  const [content, setContent] = useState(true)
  const date = new Intl.DateTimeFormat(language === 'ur' ? 'ur-PK' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short',
  })
  return <main className="wrap">
    <div className="section-title"><h1>{t.activity}</h1></div>
    <div className="actions">
      <button className="button" aria-pressed={content} onClick={() => setContent(true)}>{t.contentHistory}</button>
      <button className="button" aria-pressed={!content} onClick={() => setContent(false)}>{t.accessHistory}</button>
    </div>
    {content ? <section className="panel history">
      <p>{t.historyHelp}</p><History {...{ api, t, language }} />
    </section> : <>
    <p>{t.activityHelp}</p>
    <div className="panel access-list">
      {data.length === 0 ? <p className="empty">{t.noEvents}</p> : <table>
        <thead><tr><th>{t.event}</th><th>{t.account}</th><th>{t.time}</th></tr></thead>
        <tbody>{data.map(entry => <tr key={entry.id}>
          <td>{t[entry.event]}</td>
          <td><bdi>{entry.actor?.email || t.removed}</bdi></td>
          <td><time dateTime={entry.created_at}>{date.format(new Date(entry.created_at))}</time></td>
        </tr>)}</tbody>
      </table>}
    </div>
    </>}
  </main>
}
