import React from 'react'
import { categories, levels } from './words/catalog.js'
import { Events, Icon, Setup } from './Workspace.jsx'

const colours = ['#057568', '#5988cc', '#db8546', '#9572c8', '#79939b']

function Distribution({ items, values, label, field, title, empty }) {
  const total = items.length
  let end = 0
  const slices = values.map((key, i) => {
    const count = items.filter(item => item.published[field] === key).length
    const start = end
    if (total) end += 100 * count / total
    return { key, count, colour: colours[i], range: colours[i] + ' ' + start + '% ' + end + '%' }
  })
  return <section className="panel distribution">
    <h2>{title}</h2>
    {!total ? <p className="empty">{empty}</p> : <div className="graph">
      {field === 'category' && <div className="ring" aria-hidden="true"
        style={{ background: 'conic-gradient(' + slices.map(s => s.range).join(',') + ')' }}>
        <strong>{total}</strong>
      </div>}
      <ul>{slices.map(({ key, count, colour }) => <li key={key}>
        <span>{field === 'category' && <i style={{ background: colour }} />}{label(key)}</span>
        <strong>{count}</strong>
        {field === 'level' && <div className="track"><div style={{ width: count * 100 / total + '%', background: colour }} /></div>}
      </li>)}</ul>
    </div>}
  </section>
}

export default function Dashboard({ data, language, t, ...props }) {
  const { entries, changes, setup } = data
  const active = entries.filter(entry => entry.active)
  const metrics = {
    total: entries.length, active: active.length,
    inactive: entries.filter(entry => entry.published && !entry.active).length,
    drafts: entries.filter(entry => entry.draft).length,
  }
  return <main className="wrap">
    <div className="section-title"><h1>{t.dashboard}</h1></div>
    <p>{t.overview}</p>
    <Setup {...props} setup={setup} t={t} />
    <section className="welcome">
      <div><small>{t.workspace}</small><h2>{t.title}</h2><p>{t.description}</p></div>
      <a className="button" href="#/words"><Icon name="title" />{t.open}</a>
    </section>
    <div className="metrics">{Object.entries(metrics).map(([label, value]) =>
      <div className={'panel metric ' + label} key={label}><span>{t[label]}</span><strong>{value}</strong></div>)}
    </div>
    <p className="caption">{t.draftNote}</p>
    <div className="charts">
      <Distribution items={active} values={categories} field="category" title={t.categories}
        label={key => t[key]} empty={t.noActive} />
      <Distribution items={active} values={levels} field="level" title={t.difficulty}
        label={key => t.difficulties[key]} empty={t.noActive} />
    </div>
    {props.canManage && !setup && <section className="panel history">
      <div className="actions"><h2>{t.recent}</h2><a href="#/access">{t.allHistory}</a></div>
      <Events events={changes} language={language} t={t} />
    </section>}
  </main>
}
